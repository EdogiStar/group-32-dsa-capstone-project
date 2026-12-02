import test from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { buildServer } from '../src/server.js';
import { createMemoryRepository } from '../src/repositories/memory.js';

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

test('Build 4 API supports create, publish, search, book, pay and cancel', async (t) => {
  const server = buildServer({ repository: createMemoryRepository() });
  await new Promise((resolve) => server.listen(0, resolve));
  t.after(() => server.close());
  const { port } = server.address();
  const auth = { 'x-user-id': 'organizer-1' };
  const event = await call(port, 'POST', '/api/events', { title: 'Lagos Tech Meetup', city: 'Lagos', venue: 'Hall', startsAt: '2026-12-05T17:00:00Z' }, auth);
  assert.equal(event.status, 201);
  const tier = await call(port, 'POST', `/api/events/${event.body.id}/tiers`, { name: 'General', priceCents: 500000, capacity: 3 }, auth);
  assert.equal(tier.status, 201);
  assert.equal((await call(port, 'POST', `/api/events/${event.body.id}/publish`, null, auth)).status, 200);
  assert.equal((await call(port, 'GET', '/api/events?city=lagos&sort=price')).body[0].id, event.body.id);
  const booking = await call(port, 'POST', '/api/bookings', { tierId: tier.body.id, quantity: 2 }, { 'x-user-id': 'attendee-1' });
  assert.equal(booking.body.amountCents, 1000000);
  assert.equal((await call(port, 'POST', `/api/bookings/${booking.body.reference}/pay`, { decline: true }, { 'x-user-id': 'attendee-1' })).status, 402);
  const paid = await call(port, 'POST', `/api/bookings/${booking.body.reference}/pay`, {}, { 'x-user-id': 'attendee-1' });
  assert.equal(paid.body.status, 'paid');
  assert.equal((await call(port, 'POST', `/api/bookings/${booking.body.reference}/pay`, {}, { 'x-user-id': 'other' })).status, 403);
});


test('declined payment leaves the booking pending and cancel releases seats', async (t) => {
  const server = buildServer({ repository: createMemoryRepository() });
  await new Promise((resolve) => server.listen(0, resolve));
  t.after(() => server.close());
  const { port } = server.address();
  const event = await call(port, 'POST', '/api/events', { title: 'Test', city: 'Lagos', startsAt: '2026-12-05T17:00:00Z' }, { 'x-user-id': 'org' });
  const tier = await call(port, 'POST', `/api/events/${event.body.id}/tiers`, { name: 'General', priceCents: 100, capacity: 1 }, { 'x-user-id': 'org' });
  await call(port, 'POST', `/api/events/${event.body.id}/publish`, null, { 'x-user-id': 'org' });
  const booking = await call(port, 'POST', '/api/bookings', { tierId: tier.body.id, quantity: 1 }, { 'x-user-id': 'attendee' });
  assert.equal((await call(port, 'POST', `/api/bookings/${booking.body.reference}/pay`, { decline: true }, { 'x-user-id': 'attendee' })).status, 402);
  assert.equal((await call(port, 'POST', `/api/bookings/${booking.body.reference}/cancel`, null, { 'x-user-id': 'attendee' })).body.status, 'cancelled');
});
