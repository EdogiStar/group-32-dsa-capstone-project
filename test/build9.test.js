import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createTicketToken, verifyTicketToken } from '../src/lib/ticketToken.js';
import { createCheckinService } from '../src/services/checkinService.js';
import { createMemoryRepository } from '../src/repositories/memory.js';
import { createSqliteRepository } from '../src/repositories/sqlite.js';
import { closeDatabase } from '../src/db/connection.js';
import { requireRole } from '../src/http/guards.js';
import { buildServer } from '../src/server.js';
import { signToken } from '../src/lib/token.js';
import { request } from 'node:http';
import { createRateLimiter } from '../src/lib/rateLimit.js';

process.env.AUTH_TOKEN_SECRET ??= 'build-nine-auth-test-secret-123456789';
process.env.TICKET_TOKEN_SECRET = 'build-nine-ticket-signing-secret-123456789';

async function memoryFixture(status = 'paid') {
  const repository = createMemoryRepository();
  await repository.createUser({ id: 'staff-1', email: 'staff@example.test', role: 'staff', passwordHash: 'x' });
  await repository.createUser({ id: 'attendee-1', email: 'attendee@example.test', role: 'attendee', passwordHash: 'x' });
  await repository.createEvent({ id: 'event-1', ownerId: 'organizer-1', title: 'Test Event', city: 'Lagos', venue: 'Hall', startsAt: '2027-01-01T10:00:00Z', status: 'published' });
  await repository.createTier({ id: 'tier-1', eventId: 'event-1', name: 'General', priceCents: 1000, capacity: 5, sold: 1 });
  await repository.createBooking({
    id: 'booking-id-1', reference: 'booking-reference-1', userId: 'attendee-1',
    tierId: 'tier-1', quantity: 1, amountCents: 1000, status,
    createdAt: '2026-12-01T10:00:00.000Z',
  });
  await repository.assignStaffToEvent('staff-1', 'event-1');
  const service = createCheckinService(repository, { clock: () => new Date('2026-12-06T10:00:00.000Z') });
  return { repository, service, token: createTicketToken('booking-reference-1') };
}

test('signed ticket token verifies and edited token is rejected', () => {
  const token = createTicketToken('booking-123', { now: 1000 });
  assert.deepEqual(verifyTicketToken(token), { bookingReference: 'booking-123', issuedAt: 1000 });
  const forged = `${token.slice(0, -1)}x`;
  assert.equal(verifyTicketToken(forged), null);
});

test('forged ticket code is rejected', async () => {
  const fixture = await memoryFixture();
  await assert.rejects(
    fixture.service.checkIn({ token: `${fixture.token}x`, eventId: 'event-1', staffId: 'staff-1' }),
    { code: 'INVALID_TICKET' },
  );
});

test('a valid paid ticket is admitted once and a repeated scan reports the first check-in time', async () => {
  const fixture = await memoryFixture();
  const result = await fixture.service.checkIn({ token: fixture.token, eventId: 'event-1', staffId: 'staff-1' });
  assert.equal(result.admitted, true);
  assert.equal(result.checkedInAt, '2026-12-06T10:00:00.000Z');
  await assert.rejects(
    fixture.service.checkIn({ token: fixture.token, eventId: 'event-1', staffId: 'staff-1' }),
    { code: 'DUPLICATE_SCAN' },
  );
});

test('cancelled booking ticket is rejected', async () => {
  const fixture = await memoryFixture('cancelled');
  await assert.rejects(
    fixture.service.checkIn({ token: fixture.token, eventId: 'event-1', staffId: 'staff-1' }),
    { code: 'BOOKING_NOT_ELIGIBLE' },
  );
});

test('attendee role cannot use staff-only authorization', () => {
  assert.throws(
    () => requireRole({ user: { id: 'attendee-1', role: 'attendee' } }, 'staff'),
    { code: 'FORBIDDEN' },
  );
});

test('two simultaneous SQLite scans admit exactly one staff check-in', async (t) => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'ticketing-build9-'));
  const repository = createSqliteRepository(path.join(directory, 'checkin.db'));
  t.after(async () => {
    await closeDatabase(repository.database);
    await rm(directory, { recursive: true, force: true });
  });

  await repository.createUser({ id: 'staff-sql', email: 'staff-sql@example.test', role: 'staff', passwordHash: 'x' });
  await repository.createUser({ id: 'attendee-sql', email: 'attendee-sql@example.test', role: 'attendee', passwordHash: 'x' });
  await repository.createEvent({ id: 'event-sql', title: 'SQLite Event', city: 'Lagos', venue: 'Hall', startsAt: '2027-01-01T10:00:00Z', status: 'published' });
  await repository.createTier({ id: 'tier-sql', eventId: 'event-sql', name: 'General', priceCents: 1000, capacity: 2, sold: 1 });
  await repository.createBooking({
    id: 'booking-sql', reference: 'booking-sql-reference', userId: 'attendee-sql',
    tierId: 'tier-sql', quantity: 1, amountCents: 1000, status: 'paid',
    createdAt: '2026-12-01T10:00:00.000Z',
  });
  await repository.assignStaffToEvent('staff-sql', 'event-sql');

  const service = createCheckinService(repository);
  const token = createTicketToken('booking-sql-reference');
  const attempts = await Promise.allSettled([
    service.checkIn({ token, eventId: 'event-sql', staffId: 'staff-sql' }),
    service.checkIn({ token, eventId: 'event-sql', staffId: 'staff-sql' }),
  ]);

  assert.equal(attempts.filter((item) => item.status === 'fulfilled').length, 1);
  assert.equal(attempts.filter((item) => item.status === 'rejected' && item.reason.code === 'DUPLICATE_SCAN').length, 1);
  const saved = await repository.getBooking('booking-sql-reference');
  assert.equal(typeof saved.checkedInAt, 'string');
});


test('HTTP check-in route rejects attendee role and sends security headers', async (t) => {
  const repository = createMemoryRepository();
  await repository.createUser({ id: 'staff-http', email: 'staff-http@example.test', role: 'staff', passwordHash: 'x' });
  await repository.createUser({ id: 'attendee-http', email: 'attendee-http@example.test', role: 'attendee', passwordHash: 'x' });
  await repository.createEvent({ id: 'event-http', title: 'HTTP Event', city: 'Lagos', venue: 'Hall', startsAt: '2027-01-01T10:00:00Z', status: 'published' });
  await repository.createTier({ id: 'tier-http', eventId: 'event-http', name: 'General', priceCents: 1000, capacity: 2, sold: 1 });
  await repository.createBooking({
    id: 'booking-http', reference: 'booking-http-reference', userId: 'attendee-http',
    tierId: 'tier-http', quantity: 1, amountCents: 1000, status: 'paid',
    createdAt: '2026-12-01T10:00:00.000Z',
  });
  await repository.assignStaffToEvent('staff-http', 'event-http');

  const server = buildServer({ repository });
  await new Promise((resolve) => server.listen(0, resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const port = server.address().port;
  const ticket = createTicketToken('booking-http-reference');
  const attendeeToken = signToken({ id: 'attendee-http', role: 'attendee' });
  const staffToken = signToken({ id: 'staff-http', role: 'staff' });

  const call = (token, body) => new Promise((resolve, reject) => {
    const req = request({
      hostname: '127.0.0.1', port, path: '/api/checkin', method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    }, (res) => {
      let raw = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { raw += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(raw), headers: res.headers }));
    });
    req.on('error', reject);
    req.end(JSON.stringify(body));
  });

  const forbidden = await call(attendeeToken, { token: ticket, eventId: 'event-http' });
  assert.equal(forbidden.status, 403);
  assert.equal(forbidden.body.error.code, 'FORBIDDEN');

  const accepted = await call(staffToken, { token: ticket, eventId: 'event-http' });
  assert.equal(accepted.status, 200);
  assert.equal(accepted.body.admitted, true);
  assert.equal(accepted.headers['x-content-type-options'], 'nosniff');
  assert.equal(accepted.headers['referrer-policy'], 'strict-origin-when-cross-origin');
  assert.match(accepted.headers['content-security-policy'], /script-src 'self'/);
});


test('ticket for another event is rejected', async () => {
  const fixture = await memoryFixture();
  await fixture.repository.createEvent({
    id: 'event-2', title: 'Other Event', city: 'Lagos', venue: 'Other Hall',
    startsAt: '2027-01-02T10:00:00Z', status: 'published',
  });
  await fixture.repository.assignStaffToEvent('staff-1', 'event-2');
  await assert.rejects(
    fixture.service.checkIn({ token: fixture.token, eventId: 'event-2', staffId: 'staff-1' }),
    { code: 'WRONG_EVENT' },
  );
});

test('rate limiter blocks excess attempts and resets after its time window', () => {
  let now = 1000;
  const allow = createRateLimiter({ limit: 2, windowMs: 500, now: () => now });
  assert.equal(allow('127.0.0.1'), true);
  assert.equal(allow('127.0.0.1'), true);
  assert.equal(allow('127.0.0.1'), false);
  now += 500;
  assert.equal(allow('127.0.0.1'), true);
});
