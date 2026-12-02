import { randomUUID } from 'node:crypto';
import { assertTransition } from '../domain/bookingStateMachine.js';
import { DomainError } from '../domain/errors.js';

export function createBookingService(repository, paymentGateway) {
  return {
    async book(userId, input) {
      if (!userId) throw new DomainError('UNAUTHORIZED', 'x-user-id is required');
      const tier = await repository.getTier(input?.tierId);
      if (!tier) throw new DomainError('NOT_FOUND', 'Ticket tier not found');
      const event = await repository.getEvent(tier.eventId);
      if (!event || event.status !== 'published') throw new DomainError('INVALID_STATE', 'Tickets are not available for this event');
      if (!Number.isInteger(input?.quantity) || input.quantity < 1 || input.quantity > 10) throw new DomainError('VALIDATION', 'quantity must be a whole number from 1 to 10');
      if (tier.sold + input.quantity > tier.capacity) throw new DomainError('SOLD_OUT', 'Not enough seats available');
      await repository.updateTier(tier.id, { sold: tier.sold + input.quantity });
      return repository.createBooking({ reference: randomUUID(), userId, tierId: tier.id, quantity: input.quantity, amountCents: tier.priceCents * input.quantity, status: 'pending' });
    },
    async pay(userId, reference, input = {}) {
      const booking = await repository.getBooking(reference);
      if (!booking) throw new DomainError('NOT_FOUND', 'Booking not found');
      if (booking.userId !== userId) throw new DomainError('FORBIDDEN', 'Only the booking owner can pay');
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
      if (booking.userId !== userId) throw new DomainError('FORBIDDEN', 'Only the booking owner can cancel');
      assertTransition(booking.status, 'cancelled');
      const tier = await repository.getTier(booking.tierId);
      await repository.updateTier(tier.id, { sold: tier.sold - booking.quantity });
      return repository.updateBooking(reference, { status: 'cancelled', cancelledAt: new Date().toISOString() });
    },
  };
}

function isValidCardNumber(value) {
  const cardNumber = String(value ?? '').replace(/[\s-]/g, '');
  if (!/^\d{13,19}$/.test(cardNumber)) return false;
  let sum = 0;
  let doubleDigit = false;
  for (let index = cardNumber.length - 1; index >= 0; index -= 1) {
    let digit = Number(cardNumber[index]);
    if (doubleDigit) digit = digit * 2 > 9 ? digit * 2 - 9 : digit * 2;
    sum += digit;
    doubleDigit = !doubleDigit;
  }
  return sum % 10 === 0;
}
