import test from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryRepository } from '../src/repositories/memory.js';

test('organizer booking data is scoped to owned events and includes attendee details', async () => {
  const repository = createMemoryRepository();
  await repository.createUser({ id: 'organizer-1', email: 'owner@example.test', role: 'organizer' });
  await repository.createUser({ id: 'organizer-2', email: 'other@example.test', role: 'organizer' });
  await repository.createUser({ id: 'attendee-1', email: 'buyer@example.test', role: 'attendee' });
  await repository.createEvent({ id: 'event-1', ownerId: 'organizer-1', title: 'Owned event', city: 'Lagos', venue: 'Hall', startsAt: '2027-01-01T10:00:00Z', status: 'published' });
  await repository.createEvent({ id: 'event-2', ownerId: 'organizer-2', title: 'Other event', city: 'Lagos', venue: 'Hall', startsAt: '2027-01-01T10:00:00Z', status: 'published' });
  await repository.createTier({ id: 'tier-1', eventId: 'event-1', name: 'VIP', priceCents: 2500, capacity: 5, sold: 1 });
  await repository.createTier({ id: 'tier-2', eventId: 'event-2', name: 'General', priceCents: 1000, capacity: 5, sold: 1 });
  await repository.createBooking({ id: 'booking-1', reference: 'owned-ref', userId: 'attendee-1', tierId: 'tier-1', quantity: 1, amountCents: 2500, status: 'paid' });
  await repository.createBooking({ id: 'booking-2', reference: 'other-ref', userId: 'attendee-1', tierId: 'tier-2', quantity: 1, amountCents: 1000, status: 'paid' });

  const bookings = await repository.listBookingsForOwner('organizer-1');
  assert.deepEqual(bookings.map(({ reference }) => reference), ['owned-ref']);
  assert.equal(bookings[0].attendeeEmail, 'buyer@example.test');
  assert.equal(bookings[0].eventId, 'event-1');
  assert.equal(bookings[0].tierName, 'VIP');
  assert.equal('userId' in bookings[0], false);
});

test('staff directory returns only public staff accounts', async () => {
  const repository = createMemoryRepository();
  await repository.createUser({ id: 'staff-1', email: 'z-staff@example.test', role: 'staff', passwordHash: 'secret' });
  await repository.createUser({ id: 'staff-2', email: 'a-staff@example.test', role: 'staff', passwordHash: 'secret' });
  await repository.createUser({ id: 'attendee-1', email: 'attendee@example.test', role: 'attendee', passwordHash: 'secret' });

  const staff = await repository.listUsersByRole('staff');
  assert.deepEqual(staff, [
    { id: 'staff-2', email: 'a-staff@example.test', role: 'staff' },
    { id: 'staff-1', email: 'z-staff@example.test', role: 'staff' },
  ]);
  assert.equal('passwordHash' in staff[0], false);
});
