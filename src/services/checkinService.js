import { DomainError } from '../domain/errors.js';
import { verifyTicketToken } from '../lib/ticketToken.js';

export function createCheckinService(repository, { clock = () => new Date() } = {}) {
  return {
    async checkIn({ token, eventId, staffId }) {
      const payload = verifyTicketToken(token);
      if (!payload) {
        throw new DomainError('INVALID_TICKET', 'The ticket code is invalid or has been altered');
      }
      if (typeof eventId !== 'string' || !eventId) {
        throw new DomainError('VALIDATION', 'An event must be selected');
      }

      const assigned = await repository.isStaffAssignedToEvent(staffId, eventId);
      if (!assigned) {
        throw new DomainError('FORBIDDEN', 'You are not assigned to this event');
      }

      const booking = await repository.getBooking(payload.bookingReference);
      if (!booking) throw new DomainError('INVALID_TICKET', 'The booking for this ticket was not found');

      if (booking.status !== 'paid') {
        throw new DomainError('BOOKING_NOT_ELIGIBLE', 'Only paid, active bookings can be checked in');
      }

      const tier = await repository.getTier(booking.tierId);
      if (!tier || tier.eventId !== eventId) {
        throw new DomainError('WRONG_EVENT', 'This ticket is not valid for the selected event');
      }

      const checkedInAt = clock().toISOString();
      const admitted = await repository.checkInBooking(
        booking.reference,
        eventId,
        checkedInAt,
      );

      if (admitted) {
        return {
          admitted: true,
          bookingReference: booking.reference,
          checkedInAt,
          message: 'Ticket accepted. Attendee checked in.',
        };
      }

      const latest = await repository.getBooking(booking.reference);
      if (latest?.checkedInAt) {
        throw new DomainError(
          'DUPLICATE_SCAN',
          `This ticket was already checked in at ${latest.checkedInAt}`,
        );
      }
      throw new DomainError('BOOKING_NOT_ELIGIBLE', 'This booking is no longer eligible for check-in');
    },
  };
}
