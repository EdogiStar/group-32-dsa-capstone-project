import { performance } from 'node:perf_hooks';
import { newReference } from '../src/domain/ids.js';

const BOOKINGS = 100_000;
const LOOKUPS = 500;
const bookings = Array.from({ length: BOOKINGS }, (_, index) => ({ reference: `BOOKING-${index}` }));
const lookupReferences = Array.from({ length: LOOKUPS }, (_, index) => bookings[(index * 197) % BOOKINGS].reference);
const bookingMap = new Map(bookings.map((booking) => [booking.reference, booking]));

const time = (callback) => {
  const start = performance.now();
  for (const reference of lookupReferences) callback(reference);
  return performance.now() - start;
};

console.log(`Array.find: ${time((reference) => bookings.find((booking) => booking.reference === reference)).toFixed(3)} ms`);
console.log(`Map.get:    ${time((reference) => bookingMap.get(reference)).toFixed(3)} ms`);
