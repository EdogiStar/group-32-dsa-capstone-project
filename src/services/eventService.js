import { DomainError } from '../domain/errors.js';
import { searchEvents } from '../domain/eventSearch.js';

function requireText(value, field) {
  if (typeof value !== 'string' || !value.trim()) throw new DomainError('VALIDATION', `${field} is required`);
  return value.trim();
}

function validDate(value) {
  if (typeof value !== 'string' || Number.isNaN(new Date(value).getTime())) {
    throw new DomainError('VALIDATION', 'startsAt must be a valid date');
  }
  return value;
}

export function createEventService(repository) {
  return {
    async createEvent(input, ownerId) {
      const event = await repository.createEvent({
        ownerId,
        title: requireText(input?.title, 'title'),
        city: requireText(input?.city, 'city'),
        venue: input?.venue?.trim() ?? '',
        startsAt: validDate(input?.startsAt),
        status: 'draft',
      });
      const { ownerId: _ownerId, ...publicEvent } = event;
      return publicEvent;
    },
    async addTier(eventId, input, ownerId) {
      const event = await repository.getEvent(eventId);
      if (!event) throw new DomainError('NOT_FOUND', 'Event not found');
      if (event.ownerId !== ownerId) throw new DomainError('FORBIDDEN', 'You can only change your own events');
      if (!Number.isInteger(input?.priceCents) || input.priceCents < 0
        || !Number.isInteger(input?.capacity) || input.capacity < 1) {
        throw new DomainError('VALIDATION', 'priceCents must be whole cents and capacity must be at least 1');
      }
      return repository.createTier({ eventId, name: requireText(input.name, 'name'), priceCents: input.priceCents, capacity: input.capacity, sold: 0 });
    },
    async publish(eventId, ownerId) {
      const event = await repository.getEvent(eventId);
      if (!event) throw new DomainError('NOT_FOUND', 'Event not found');
      if (event.ownerId !== ownerId) throw new DomainError('FORBIDDEN', 'You can only change your own events');
      if (!(await repository.listTiers(eventId)).length) throw new DomainError('INVALID_STATE', 'An event needs a ticket tier before publishing');
      return repository.updateEvent(eventId, { status: 'published' });
    },
    async listOrganizerEvents(ownerId) {
      return Promise.all((await repository.listEventsByOwner(ownerId)).map(async (event) => {
        const { ownerId: _ownerId, ...visibleEvent } = event;
        return { ...visibleEvent, tiers: await repository.listTiers(event.id) };
      }));
    },
    async getEvent(eventId) {
      const event = await repository.getEvent(eventId);
      if (!event || event.status !== 'published') throw new DomainError('NOT_FOUND', 'Event not found');
      const { ownerId: _ownerId, ...visibleEvent } = event;
      const tiers = await repository.listTiers(event.id);
      return {
        ...visibleEvent,
        tiers: tiers.map((tier) => ({ ...tier, seatsLeft: tier.capacity - tier.sold })),
        cheapestPriceCents: tiers.length ? Math.min(...tiers.map((tier) => tier.priceCents)) : null,
        seatsLeft: tiers.reduce((sum, tier) => sum + tier.capacity - tier.sold, 0),
      };
    },
    async search(criteria = {}, sortBy = 'date') {
      const events = (await repository.listEvents()).filter((event) => event.status === 'published');
      const summaries = await Promise.all(events.map(async (event) => {
        const tiers = await repository.listTiers(event.id);
        const { ownerId: _ownerId, ...visibleEvent } = event;
        return { ...visibleEvent, tiers: tiers.map((tier) => ({ ...tier, seatsLeft: tier.capacity - tier.sold })), cheapestPriceCents: tiers.length ? Math.min(...tiers.map((tier) => tier.priceCents)) : null, seatsLeft: tiers.reduce((sum, tier) => sum + tier.capacity - tier.sold, 0) };
      }));
      return searchEvents(summaries, criteria, sortBy);
    },
  };
}
