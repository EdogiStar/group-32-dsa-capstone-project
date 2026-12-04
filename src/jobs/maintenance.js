import { createClock } from '../lib/clock.js';

const DEFAULT_HOLD_TIME_MS = 10 * 60 * 1000;

export function createMaintenanceJob({
  bookingService,
  waitlistService,
  clock = createClock(),
  holdTimeMs = bookingService?.holdTimeMs ?? DEFAULT_HOLD_TIME_MS,
}) {
  if (!bookingService || typeof bookingService.expirePending !== 'function') {
    throw new TypeError('bookingService.expirePending must be a function');
  }
  if (!waitlistService || typeof waitlistService.expireOffers !== 'function') {
    throw new TypeError('waitlistService.expireOffers must be a function');
  }
  if (!clock || typeof clock.now !== 'function') throw new TypeError('clock.now must be a function');
  if (!Number.isSafeInteger(holdTimeMs) || holdTimeMs < 1) throw new TypeError('holdTimeMs must be a positive integer');

  return {
    async run() {
      const current = clock.now();
      const now = current instanceof Date ? current : new Date(current);
      if (!Number.isFinite(now.getTime())) throw new TypeError('Clock returned an invalid date');
      const expiredBookings = await bookingService.expirePending(
        new Date(now.getTime() - holdTimeMs).toISOString(),
        now.toISOString(),
      );
      await waitlistService.expireOffers();
      return { expiredBookings };
    },
  };
}
