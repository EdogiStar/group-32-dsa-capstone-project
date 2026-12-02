import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createSqliteRepository } from '../src/repositories/sqlite.js';
import { closeDatabase } from '../src/db/connection.js';
import { createBookingService } from '../src/services/bookingService.js';
import { createMockPaymentGateway } from '../src/lib/mockPaymentGateway.js';

test('50 simultaneous bookings for the last seat produce one success and 49 SOLD_OUT errors', async (t) => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'ticketing-oversell-'));
  const repository = createSqliteRepository(path.join(directory, 'test.db'));
  t.after(async () => {
    await closeDatabase(repository.database);
    await rm(directory, { recursive: true, force: true });
  });

  const event = await repository.createEvent({
    title: 'Concurrency Test',
    city: 'Lagos',
    venue: 'Test Hall',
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
  const bookings = createBookingService(repository, createMockPaymentGateway());

  const results = await Promise.all(
    Array.from({ length: 50 }, (_, index) =>
      bookings.book(`attendee-${index}`, { tierId: tier.id, quantity: 1 })
        .then(() => ({ success: true }))
        .catch((error) => ({ success: false, code: error.code }))
    )
  );

  assert.equal(results.filter((result) => result.success).length, 1);
  assert.equal(results.filter((result) => result.code === 'SOLD_OUT').length, 49);
  assert.equal((await repository.getTier(tier.id)).sold, 1);
});
