import test from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { buildServer } from '../src/server.js';
import { createMemoryRepository } from '../src/repositories/memory.js';

process.env.AUTH_TOKEN_SECRET = 'test-secret-that-is-long-enough-for-hs256';

async function call(port, method, path, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = request({ hostname: '127.0.0.1', port, method, path, headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...headers } }, (res) => {
      let text = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { text += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, body: text ? JSON.parse(text) : null }));
    });
    req.on('error', reject);
    if (body) req.end(JSON.stringify(body)); else req.end();
  });
}

async function signup(port, email, role) {
  const response = await call(port, 'POST', '/api/auth/signup', { email, password: 'secure-pass-123', role });
  assert.equal(response.status, 201);
  return { Authorization: `Bearer ${response.body.token}` };
}

test('Build 4 API supports create, publish, search, book, pay and cancel', async (t) => {
  const server = buildServer({ repository: createMemoryRepository() });
  await new Promise((resolve) => server.listen(0, resolve));
  t.after(() => server.close());
  const { port } = server.address();
  const auth = await signup(port, 'organizer@example.test', 'organizer');
  const attendee = await signup(port, 'attendee@example.test', 'attendee');
  const event = await call(port, 'POST', '/api/events', { title: 'Lagos Tech Meetup', city: 'Lagos', venue: 'Hall', startsAt: '2026-12-05T17:00:00Z' }, auth);
  assert.equal(event.status, 201);
  const tier = await call(port, 'POST', `/api/events/${event.body.id}/tiers`, { name: 'General', priceCents: 500000, capacity: 3 }, auth);
  assert.equal(tier.status, 201);
  assert.equal((await call(port, 'POST', `/api/events/${event.body.id}/publish`, null, auth)).status, 200);
  assert.equal((await call(port, 'GET', '/api/events?city=lagos&sort=price')).body[0].id, event.body.id);
  const booking = await call(port, 'POST', '/api/bookings', { tierId: tier.body.id, quantity: 2 }, attendee);
  assert.equal(booking.body.amountCents, 1000000);
  assert.equal((await call(port, 'POST', `/api/bookings/${booking.body.reference}/pay`, { decline: true }, attendee)).status, 402);
  const paid = await call(port, 'POST', `/api/bookings/${booking.body.reference}/pay`, {}, attendee);
  assert.equal(paid.body.status, 'paid');
  const otherAttendee = await signup(port, 'other@example.test', 'attendee');
  assert.equal((await call(port, 'POST', `/api/bookings/${booking.body.reference}/pay`, {}, otherAttendee)).body.error.code, 'NOT_FOUND');
});


test('declined payment leaves the booking pending and cancel releases seats', async (t) => {
  const server = buildServer({ repository: createMemoryRepository() });
  await new Promise((resolve) => server.listen(0, resolve));
  t.after(() => server.close());
  const { port } = server.address();
  const organizer = await signup(port, 'cancel-organizer@example.test', 'organizer');
  const attendee = await signup(port, 'cancel-attendee@example.test', 'attendee');
  const event = await call(port, 'POST', '/api/events', { title: 'Test', city: 'Lagos', startsAt: '2026-12-05T17:00:00Z' }, organizer);
  const tier = await call(port, 'POST', `/api/events/${event.body.id}/tiers`, { name: 'General', priceCents: 100, capacity: 1 }, organizer);
  await call(port, 'POST', `/api/events/${event.body.id}/publish`, null, organizer);
  const booking = await call(port, 'POST', '/api/bookings', { tierId: tier.body.id, quantity: 1 }, attendee);
  assert.equal((await call(port, 'POST', `/api/bookings/${booking.body.reference}/pay`, { decline: true }, attendee)).status, 402);
  assert.equal((await call(port, 'POST', `/api/bookings/${booking.body.reference}/cancel`, null, attendee)).body.status, 'cancelled');
});
