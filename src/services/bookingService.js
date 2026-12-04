import { randomUUID } from 'node:crypto';
import { assertTransition } from '../domain/bookingStateMachine.js';
import { DomainError } from '../domain/errors.js';

export function createBookingService(repository, paymentGateway) {
  return {
    async book(userId, input) {
      if (!userId) throw new DomainError('UNAUTHENTICATED', 'A valid bearer token is required');
      const tier = await repository.getTier(input?.tierId);
      if (!tier) throw new DomainError('NOT_FOUND', 'Ticket tier not found');
      const event = await repository.getEvent(tier.eventId);
      if (!event || event.status !== 'published') throw new DomainError('INVALID_STATE', 'Tickets are not available for this event');
      if (!Number.isInteger(input?.quantity) || input.quantity < 1 || input.quantity > 10) throw new DomainError('VALIDATION', 'quantity must be a whole number from 1 to 10');
      if (!(await repository.reserveSeats(tier.id, input.quantity))) throw new DomainError('SOLD_OUT', 'Not enough seats available');
      return repository.createBooking({ reference: randomUUID(), userId, tierId: tier.id, quantity: input.quantity, amountCents: tier.priceCents * input.quantity, status: 'pending' });
    },
    async pay(userId, reference, input = {}) {
      const booking = await repository.getBooking(reference);
      if (!booking) throw new DomainError('NOT_FOUND', 'Booking not found');
      if (booking.userId !== userId) throw new DomainError('NOT_FOUND', 'Booking not found');
      assertTransition(booking.status, 'paid');
      if (input.cardNumber !== undefined && !isValidCardNumber(input.cardNumber)) {
        throw new DomainError('VALIDATION', 'Enter a valid card number');
      }
      const result = await paymentGateway.charge({ cardNumber: input.cardNumber, shouldDecline: input.decline === true, amountCents: booking.amountCents });
      if (!result.success) throw new DomainError('PAYMENT_DECLINED', 'Payment was declined');
      return repository.updateBooking(reference, { status: 'paid', paidAt: new Date().toISOString() });
    },
    async cancel(userId, reference) {
      const booking = await repository.getBooking(reference);
      if (!booking) throw new DomainError('NOT_FOUND', 'Booking not found');
      if (booking.userId !== userId) throw new DomainError('NOT_FOUND', 'Booking not found');
      assertTransition(booking.status, 'cancelled');
      const tier = await repository.getTier(booking.tierId);
      await repository.updateTier(tier.id, { sold: tier.sold - booking.quantity });
      return repository.updateBooking(reference, { status: 'cancelled', cancelledAt: new Date().toISOString() });
    },
    async getBooking(userId, reference) {
      const booking = await repository.getBooking(reference);
      if (!booking || booking.userId !== userId) throw new DomainError('NOT_FOUND', 'Booking not found');
      return booking;
    },
    async listBookings(userId) {
      return repository.listBookings(userId);
    },
  };
}

function isValidCardNumber(value) {
  const cardNumber = String(value ?? '').replace(/[\s-]/g, '');
  return /^\d{11,16}$/.test(cardNumber);
}
