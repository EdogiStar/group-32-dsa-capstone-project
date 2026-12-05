import { randomUUID } from 'node:crypto';
import { assertTransition } from '../domain/bookingStateMachine.js';
import { DomainError } from '../domain/errors.js';
import { calculateRefund } from '../domain/refundPolicy.js';
import { createClock } from '../lib/clock.js';
import { createSeatService } from './seatService.js';

const DEFAULT_HOLD_TIME_MS = 10 * 60 * 1000;

function nowDate(clock) {
  const value = clock.now();
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) throw new TypeError('Clock returned an invalid date');
  return date;
}

export function createBookingService(repository, paymentGateway, {
  clock = createClock(),
  seatService = createSeatService(repository),
  holdTimeMs = DEFAULT_HOLD_TIME_MS,
} = {}) {
  if (!clock || typeof clock.now !== 'function') throw new TypeError('clock.now must be a function');
  if (!seatService || typeof seatService.release !== 'function') throw new TypeError('seatService.release must be a function');
  if (!Number.isSafeInteger(holdTimeMs) || holdTimeMs < 1) throw new TypeError('holdTimeMs must be a positive integer');

  return {
    async book(userId, input) {
      if (!userId) throw new DomainError('UNAUTHENTICATED', 'A valid bearer token is required');
      const tier = await repository.getTier(input?.tierId);
      if (!tier) throw new DomainError('NOT_FOUND', 'Ticket tier not found');
      const event = await repository.getEvent(tier.eventId);
      if (!event || event.status !== 'published') throw new DomainError('INVALID_STATE', 'Tickets are not available for this event');
      if (!Number.isInteger(input?.quantity) || input.quantity < 1 || input.quantity > 10) throw new DomainError('VALIDATION', 'quantity must be a whole number from 1 to 10');
      if (!(await repository.reserveSeats(tier.id, input.quantity))) throw new DomainError('SOLD_OUT', 'Not enough seats available');
      return repository.createBooking({
        reference: randomUUID(),
        userId,
        tierId: tier.id,
        quantity: input.quantity,
        amountCents: tier.priceCents * input.quantity,
        status: 'pending',
        createdAt: nowDate(clock).toISOString(),
      });
    },
    async pay(userId, reference, input = {}) {
      const booking = await repository.getBooking(reference);
      if (!booking) throw new DomainError('NOT_FOUND', 'Booking not found');
      if (booking.userId !== userId) throw new DomainError('NOT_FOUND', 'Booking not found');
      if (booking.expiredAt) throw new DomainError('BOOKING_EXPIRED', 'The booking hold has expired');
      assertTransition(booking.status, 'paid');
      if (input.cardNumber !== undefined && !isValidCardNumber(input.cardNumber)) {
        throw new DomainError('VALIDATION', 'Enter a valid card number');
      }
      const result = await paymentGateway.charge({ cardNumber: input.cardNumber, shouldDecline: input.decline === true, amountCents: booking.amountCents });
      if (!result.success) throw new DomainError('PAYMENT_DECLINED', 'Payment was declined');
      const paidAt = nowDate(clock).toISOString();
      const changed = await repository.compareAndSetBookingStatus(reference, 'pending', 'paid', { paidAt });
      if (!changed) throw new DomainError('INVALID_TRANSITION', 'Booking status has changed');
      return repository.getBooking(reference);
    },
    async cancel(userId, reference) {
      const booking = await repository.getBooking(reference);
      if (!booking) throw new DomainError('NOT_FOUND', 'Booking not found');
      if (booking.userId !== userId) throw new DomainError('NOT_FOUND', 'Booking not found');
      assertTransition(booking.status, 'cancelled');
      const now = nowDate(clock);
      let refundAmountCents = 0;
      if (booking.status === 'paid') {
        const tier = await repository.getTier(booking.tierId);
        const event = await repository.getEvent(tier.eventId);
        refundAmountCents = calculateRefund({ amountCents: booking.amountCents, startsAt: event.startsAt, now });
      }
      const changed = await repository.compareAndSetBookingStatus(
        reference,
        booking.status,
        'cancelled',
        { cancelledAt: now.toISOString(), refundAmountCents },
      );
      if (!changed) throw new DomainError('INVALID_TRANSITION', 'Booking status has changed');
      if (booking.status === 'paid') {
        const refund = await paymentGateway.refund({ amountCents: refundAmountCents, reference });
        if (!refund.success) throw new DomainError('REFUND_FAILED', 'The refund could not be completed');
      }
      await seatService.release(booking.tierId, booking.quantity);
      const cancelled = await repository.getBooking(reference);
      return { ...cancelled, refundAmountCents };
    },
    async getBooking(userId, reference) {
      const booking = await repository.getBooking(reference);
      if (!booking || booking.userId !== userId) throw new DomainError('NOT_FOUND', 'Booking not found');
      return booking;
    },
    async listBookings(userId) {
      return repository.listBookings(userId);
    },
    async refundPreview(userId, reference) {
      const booking = await this.getBooking(userId, reference);
      if (booking.status !== 'paid') return { refundAmountCents: 0 };
      const tier = await repository.getTier(booking.tierId);
      const event = await repository.getEvent(tier.eventId);
      return {
        refundAmountCents: calculateRefund({
          amountCents: booking.amountCents,
          startsAt: event.startsAt,
          now: nowDate(clock),
        }),
      };
    },
    async expirePending(cutoff, now) {
      const expiredBookings = await repository.listExpiredPending(cutoff);
      let expiredCount = 0;
      for (const booking of expiredBookings) {
        const changed = await repository.compareAndSetBookingStatus(
          booking.reference,
          'pending',
          'cancelled',
          { cancelledAt: now, expiredAt: now },
        );
        if (!changed) continue;
        await seatService.release(booking.tierId, booking.quantity);
        expiredCount += 1;
      }
      return expiredCount;
    },
    holdTimeMs,
  };
}

function isValidCardNumber(value) {
  const cardNumber = String(value ?? '').replace(/[\s-]/g, '');
  return /^\d{11,16}$/.test(cardNumber);
}
