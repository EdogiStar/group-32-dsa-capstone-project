import { randomUUID } from 'node:crypto';
import { DomainError } from '../domain/errors.js';

const DEFAULT_OFFER_TIME_MS = 10 * 60 * 1000;

function nowDate(clock) {
  const value = clock.now();
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) throw new TypeError('Clock returned an invalid date');
  return date;
}

export function createWaitlistService(repository, {
  clock,
  offerTimeMs = DEFAULT_OFFER_TIME_MS,
} = {}) {
  if (!clock || typeof clock.now !== 'function') throw new TypeError('clock.now must be a function');
  if (!Number.isSafeInteger(offerTimeMs) || offerTimeMs < 1) throw new TypeError('offerTimeMs must be a positive integer');

  async function expireOffersForTier(tierId, now) {
    const offers = await repository.listExpiredWaitlistOffers(now.toISOString());
    for (const offer of offers.filter((entry) => entry.tierId === tierId)) {
      const expired = await repository.compareAndSetWaitlistStatus(offer.id, 'offered', 'expired');
      if (expired && !(await repository.releaseSeats(offer.tierId, offer.quantity))) {
        throw new DomainError('INVALID_STATE', 'Expired waitlist seats could not be released');
      }
    }
  }

  async function expireOffers(now = nowDate(clock)) {
    const offers = await repository.listExpiredWaitlistOffers(now.toISOString());
    const tiers = new Set();
    for (const offer of offers) {
      const expired = await repository.compareAndSetWaitlistStatus(offer.id, 'offered', 'expired');
      if (expired) {
        if (!(await repository.releaseSeats(offer.tierId, offer.quantity))) {
          throw new DomainError('INVALID_STATE', 'Expired waitlist seats could not be released');
        }
        tiers.add(offer.tierId);
      }
    }
    for (const tierId of tiers) await offerFreedSeats(tierId, now);
  }

  async function offerFreedSeats(tierId, now = nowDate(clock)) {
    await expireOffersForTier(tierId, now);
    const offeredAt = now.toISOString();
    const offerExpiresAt = new Date(now.getTime() + offerTimeMs).toISOString();
    return repository.offerNextWaitlistEntry(tierId, offeredAt, offerExpiresAt);
  }

  return {
    async join(userId, { tierId, quantity = 1 } = {}) {
      if (!userId) throw new DomainError('UNAUTHENTICATED', 'A valid bearer token is required');
      if (typeof tierId !== 'string' || !tierId) throw new DomainError('VALIDATION', 'tierId is required');
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10) {
        throw new DomainError('VALIDATION', 'quantity must be a whole number from 1 to 10');
      }
      const tier = await repository.getTier(tierId);
      if (!tier) throw new DomainError('NOT_FOUND', 'Ticket tier not found');
      const event = await repository.getEvent(tier.eventId);
      if (!event || event.status !== 'published') {
        throw new DomainError('INVALID_STATE', 'Tickets are not available for this event');
      }
      if (tier.capacity > tier.sold) throw new DomainError('NOT_SOLD_OUT', 'This ticket tier still has seats available');
      const entry = await repository.createWaitlistEntry({
        id: randomUUID(),
        userId,
        tierId,
        quantity,
        createdAt: nowDate(clock).toISOString(),
      });
      if (!entry) throw new DomainError('ALREADY_ON_WAITLIST', 'You are already on this waitlist');
      return entry;
    },
    async offersForUser(userId) {
      await expireOffers();
      return repository.listWaitlistOffers(userId);
    },
    async accept(userId, entryId) {
      const entry = await repository.getWaitlistEntry(entryId);
      if (!entry || entry.userId !== userId) throw new DomainError('NOT_FOUND', 'Waitlist offer not found');
      if (entry.status !== 'offered') {
        if (entry.status === 'expired') throw new DomainError('OFFER_EXPIRED', 'This waitlist offer has expired');
        throw new DomainError('INVALID_STATE', 'This waitlist entry has no active offer');
      }

      const now = nowDate(clock);
      if (new Date(entry.offerExpiresAt).getTime() <= now.getTime()) {
        await expireOffersForTier(entry.tierId, now);
        await offerFreedSeats(entry.tierId, now);
        throw new DomainError('OFFER_EXPIRED', 'This waitlist offer has expired');
      }

      const tier = await repository.getTier(entry.tierId);
      const booking = {
        id: randomUUID(),
        reference: randomUUID(),
        userId,
        tierId: tier.id,
        quantity: entry.quantity,
        amountCents: tier.priceCents * entry.quantity,
        status: 'pending',
        createdAt: now.toISOString(),
      };
      const accepted = await repository.acceptWaitlistOffer(entry.id, userId, booking, now.toISOString());
      if (!accepted) {
        const latest = await repository.getWaitlistEntry(entry.id);
        if (latest?.status === 'offered' && new Date(latest.offerExpiresAt).getTime() <= now.getTime()) {
          await expireOffersForTier(entry.tierId, now);
          await offerFreedSeats(entry.tierId, now);
          throw new DomainError('OFFER_EXPIRED', 'This waitlist offer has expired');
        }
        throw new DomainError('INVALID_STATE', 'This waitlist offer is no longer available');
      }
      await offerFreedSeats(tier.id, now);
      return booking;
    },
    async offerFreedSeats(tierId) {
      return offerFreedSeats(tierId);
    },
    async expireOffers() {
      return expireOffers();
    },
  };
}
