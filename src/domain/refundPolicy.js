import { DomainError } from './errors.js';

const DAY_MS = 24 * 60 * 60 * 1000;

export function calculateRefund({ amountCents, startsAt, now }) {
  if (!Number.isSafeInteger(amountCents) || amountCents < 0) {
    throw new DomainError('VALIDATION', 'amountCents must be a non-negative whole number');
  }
  const startTime = new Date(startsAt).getTime();
  const currentTime = new Date(now).getTime();
  if (!Number.isFinite(startTime) || !Number.isFinite(currentTime)) {
    throw new DomainError('VALIDATION', 'startsAt and now must be valid dates');
  }
  const timeUntilStart = startTime - currentTime;
  if (timeUntilStart <= 0) throw new DomainError('EVENT_STARTED', 'The event has already started');
  if (timeUntilStart >= 7 * DAY_MS) return Math.floor(amountCents);
  if (timeUntilStart >= 2 * DAY_MS) return Math.floor(amountCents * 0.5);
  return 0;
}
