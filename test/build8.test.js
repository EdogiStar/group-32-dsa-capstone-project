import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { calculateRefund } from '../src/domain/refundPolicy.js';
import { createMockPaymentGateway } from '../src/lib/mockPaymentGateway.js';
import { createMemoryRepository } from '../src/repositories/memory.js';
import { createBookingService } from '../src/services/bookingService.js';
import { createSeatService } from '../src/services/seatService.js';
import { createWaitlistService } from '../src/services/waitlistService.js';
import { createMaintenanceJob } from '../src/jobs/maintenance.js';
import { createSqliteRepository } from '../src/repositories/sqlite.js';
import { closeDatabase } from '../src/db/connection.js';

const DAY = 24 * 60 * 60 * 1000;
const INITIAL_TIME = Date.parse('2027-01-01T10:00:00.000Z');

function controlledClock(start = INITIAL_TIME) {
  let time = start;
  return {
    clock: { now: () => new Date(time) },
    advance(milliseconds) { time += milliseconds; },
  };
}

function createFixture({ startOffset = 10 * DAY, capacity = 1, holdTimeMs = 10 * 60 * 1000, offerTimeMs = 60 * 1000 } = {}) {
  const repository = createMemoryRepository();
  const time = controlledClock();
  const refunds = [];
  const paymentGateway = {
    async charge({ amountCents }) { return { success: true, amountCents }; },
    async refund(refund) { refunds.push(refund); return { success: true, amountCents: refund.amountCents }; },
  };
  const waitlist = createWaitlistService(repository, { clock: time.clock, offerTimeMs });
  const seats = createSeatService(repository, waitlist.offerFreedSeats);
  const bookings = createBookingService(repository, paymentGateway, { clock: time.clock, seatService: seats, holdTimeMs });
  const maintenance = createMaintenanceJob({ bookingService: bookings, waitlistService: waitlist, clock: time.clock, holdTimeMs });

  const ready = (async () => {
    await repository.createUser({ id: 'attendee-a', email: 'a@example.test', role: 'attendee', passwordHash: 'hash' });
    await repository.createUser({ id: 'attendee-b', email: 'b@example.test', role: 'attendee', passwordHash: 'hash' });
    await repository.createUser({ id: 'attendee-c', email: 'c@example.test', role: 'attendee', passwordHash: 'hash' });
    await repository.createEvent({
      id: 'event-1',
      title: 'Build 8 Event',
      city: 'Lagos',
      venue: 'Test Hall',
      startsAt: new Date(INITIAL_TIME + startOffset).toISOString(),
      status: 'published',
    });
    await repository.createTier({
      id: 'tier-1',
      eventId: 'event-1',
      name: 'General',
      priceCents: 1001,
      capacity,
      sold: 0,
    });
  })();

  return { repository, clock: time.clock, advance: time.advance, waitlist, seats, bookings, maintenance, refunds, ready };
}

test('refund policy respects all boundaries and floors whole cents', () => {
  const now = new Date(INITIAL_TIME);
  const refund = (timeUntilStart) => calculateRefund({
    amountCents: 1001,
    startsAt: new Date(INITIAL_TIME + timeUntilStart),
    now,
  });

  assert.equal(refund(7 * DAY), 1001);
  assert.equal(refund(6 * DAY + 23 * 60 * 60 * 1000), 500);
  assert.equal(refund(2 * DAY), 500);
  assert.equal(refund(1 * DAY + 23 * 60 * 60 * 1000), 0);
  assert.throws(() => refund(0), { code: 'EVENT_STARTED' });
});

test('paid cancellation refunds and releases seats once, even when requested twice', async () => {
  const fixture = createFixture();
  await fixture.ready;
  const booking = await fixture.bookings.book('attendee-a', { tierId: 'tier-1', quantity: 1 });
  await fixture.bookings.pay('attendee-a', booking.reference);

  const cancelled = await fixture.bookings.cancel('attendee-a', booking.reference);
  assert.equal(cancelled.status, 'cancelled');
  assert.equal(cancelled.refundAmountCents, 1001);
  assert.equal(fixture.refunds.length, 1);
  assert.equal((await fixture.repository.getTier('tier-1')).sold, 0);

  await assert.rejects(fixture.bookings.cancel('attendee-a', booking.reference), { code: 'INVALID_TRANSITION' });
  assert.equal(fixture.refunds.length, 1);
  assert.equal((await fixture.repository.getTier('tier-1')).sold, 0);
});

test('waitlist preserves FIFO order, holds the seat, expires offers and advances to the next person', async () => {
  const fixture = createFixture();
  await fixture.ready;
  const originalBooking = await fixture.bookings.book('attendee-c', { tierId: 'tier-1', quantity: 1 });
  await fixture.bookings.pay('attendee-c', originalBooking.reference);

  const first = await fixture.waitlist.join('attendee-a', { tierId: 'tier-1' });
  const second = await fixture.waitlist.join('attendee-b', { tierId: 'tier-1' });
  await assert.rejects(fixture.waitlist.join('attendee-a', { tierId: 'tier-1' }), { code: 'ALREADY_ON_WAITLIST' });
  assert.equal((await fixture.repository.getTier('tier-1')).sold, 1);

  await fixture.bookings.cancel('attendee-c', originalBooking.reference);
  assert.equal((await fixture.repository.getWaitlistEntry(first.id)).status, 'offered');
  assert.equal((await fixture.repository.getWaitlistEntry(second.id)).status, 'waiting');
  assert.equal((await fixture.repository.getTier('tier-1')).sold, 1);

  fixture.advance(60 * 1000);
  await assert.rejects(fixture.waitlist.accept('attendee-a', first.id), { code: 'OFFER_EXPIRED' });
  assert.equal((await fixture.repository.getWaitlistEntry(first.id)).status, 'expired');
  assert.equal((await fixture.repository.getWaitlistEntry(second.id)).status, 'offered');
  assert.equal((await fixture.repository.getTier('tier-1')).sold, 1);

  const accepted = await fixture.waitlist.accept('attendee-b', second.id);
  assert.equal(accepted.userId, 'attendee-b');
  assert.equal(accepted.status, 'pending');
  assert.equal((await fixture.repository.getWaitlistEntry(second.id)).status, 'accepted');
  assert.equal((await fixture.repository.getTier('tier-1')).sold, 1);
});

test('waitlist only accepts sold-out tiers', async () => {
  const fixture = createFixture({ capacity: 2 });
  await fixture.ready;
  await assert.rejects(fixture.waitlist.join('attendee-a', { tierId: 'tier-1' }), { code: 'NOT_SOLD_OUT' });
});

test('SQLite persists a waitlist offer and accepts it without changing its held inventory', async (t) => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'ticketing-build8-'));
  const repository = createSqliteRepository(path.join(directory, 'waitlist.db'));
  t.after(async () => {
    await closeDatabase(repository.database);
    await rm(directory, { recursive: true, force: true });
  });
  let currentTime = INITIAL_TIME;
  const clock = { now: () => new Date(currentTime) };
  await repository.createUser({
    id: 'sqlite-attendee',
    email: 'sqlite@example.test',
    role: 'attendee',
    passwordHash: 'hash',
  });
  await repository.createUser({
    id: 'sqlite-next-attendee',
    email: 'sqlite-next@example.test',
    role: 'attendee',
    passwordHash: 'hash',
  });
  const event = await repository.createEvent({
    title: 'SQLite Waitlist',
    city: 'Lagos',
    venue: 'Test Hall',
    startsAt: '2027-01-15T10:00:00.000Z',
    status: 'published',
  });
  const tier = await repository.createTier({
    eventId: event.id,
    name: 'General',
    priceCents: 500,
    capacity: 1,
    sold: 1,
  });
  const waitlist = createWaitlistService(repository, { clock, offerTimeMs: 60 * 1000 });
  const entry = await waitlist.join('sqlite-attendee', { tierId: tier.id });
  const nextEntry = await waitlist.join('sqlite-next-attendee', { tierId: tier.id });
  assert.equal(await repository.releaseSeats(tier.id, 1), true);
  const offer = await waitlist.offerFreedSeats(tier.id);
  assert.equal(offer.id, entry.id);
  assert.equal((await repository.getTier(tier.id)).sold, 1);

  currentTime += 60 * 1000;
  const nextOffer = (await waitlist.offersForUser('sqlite-next-attendee'))[0];
  assert.equal(nextOffer.id, nextEntry.id);
  assert.equal((await repository.getWaitlistEntry(entry.id)).status, 'expired');
  assert.equal((await repository.getTier(tier.id)).sold, 1);

  const booking = await waitlist.accept('sqlite-next-attendee', nextEntry.id);
  assert.equal((await repository.getBooking(booking.reference)).status, 'pending');
  assert.equal((await repository.getWaitlistEntry(nextEntry.id)).status, 'accepted');
  assert.equal((await repository.getTier(tier.id)).sold, 1);
});

test('maintenance expires old unpaid holds, releases inventory, and does not change paid bookings', async () => {
  const fixture = createFixture({ capacity: 2, holdTimeMs: 1000 });
  await fixture.ready;
  const pending = await fixture.bookings.book('attendee-a', { tierId: 'tier-1', quantity: 1 });
  const paid = await fixture.bookings.book('attendee-b', { tierId: 'tier-1', quantity: 1 });
  await fixture.bookings.pay('attendee-b', paid.reference);

  fixture.advance(1001);
  const result = await fixture.maintenance.run();
  assert.equal(result.expiredBookings, 1);
  assert.equal((await fixture.repository.getBooking(pending.reference)).status, 'cancelled');
  assert.ok((await fixture.repository.getBooking(pending.reference)).expiredAt);
  assert.equal((await fixture.repository.getBooking(paid.reference)).status, 'paid');
  assert.equal((await fixture.repository.getTier('tier-1')).sold, 1);
  await assert.rejects(fixture.bookings.pay('attendee-a', pending.reference), { code: 'BOOKING_EXPIRED' });
});
