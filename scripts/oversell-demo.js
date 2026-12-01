import path from 'node:path';
import { createSqliteRepository } from '../src/repositories/sqlite.js';
import { createBookingService } from '../src/services/bookingService.js';
import { createMockPaymentGateway } from '../src/lib/mockPaymentGateway.js';
import { closeDatabase } from '../src/db/connection.js';

const databasePath = process.env.DATABASE_PATH ?? path.resolve('data/ticketing.db');
const repository = await createSqliteRepository(databasePath);
const bookings = createBookingService(repository, createMockPaymentGateway());

const event = await repository.createEvent({
  title: 'Oversell Demo',
  city: 'Demo City',
  venue: 'Demo Hall',
  startsAt: '2026-12-20T18:00:00Z',
  status: 'published',
});
const tier = await repository.createTier({
  eventId: event.id,
  name: 'Last Seat',
  priceCents: 1000,
  capacity: 1,
  sold: 0,
});

const results = await Promise.all( // Run 50 booking requests in parallel
  Array.from({ length: 50 }, (_, index) => // Create 50 booking requests
    bookings.book(`oversell-attendee-${index + 1}`, { tierId: tier.id, quantity: 1 }) // Attempt to book 1 seat for each attendee
      .then(() => ({ success: true })) // If booking is successful, return success
      .catch((error) => ({ success: false, code: error.code })) // If booking fails, return failure with error code
  )
);

const successes = results.filter((result) => result.success).length;
const soldTier = await repository.getTier(tier.id);
console.log(`Successful bookings: ${successes}`);
console.log(`Seats sold: ${soldTier.sold}`);

await closeDatabase(repository.database);
