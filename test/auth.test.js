import test from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { buildServer } from '../src/server.js';
import { createMemoryRepository } from '../src/repositories/memory.js';
import { signToken } from '../src/lib/token.js';
import { createSqliteRepository } from '../src/repositories/sqlite.js';
import { closeDatabase } from '../src/db/connection.js';

process.env.AUTH_TOKEN_SECRET = 'test-secret-that-is-long-enough-for-hs256';

async function startServer(t) {
  const server = buildServer({ repository: createMemoryRepository() });
  await new Promise((resolve) => server.listen(0, resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  return server.address().port;
}

async function call(port, method, url, body, token) {
  return new Promise((resolve, reject) => {
    const headers = {};
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (token) headers.authorization = `Bearer ${token}`;
    const req = request({ hostname: '127.0.0.1', port, method, path: url, headers }, (response) => {
      let text = '';
      response.setEncoding('utf8');
      response.on('data', (chunk) => { text += chunk; });
      response.on('end', () => resolve({ status: response.statusCode, body: text ? JSON.parse(text) : null }));
    });
    req.on('error', reject);
    req.end(body === undefined ? undefined : JSON.stringify(body));
  });
}

async function signup(port, email, role = 'attendee') {
  const response = await call(port, 'POST', '/api/auth/signup', { email, password: 'secure-password', role });
  assert.equal(response.status, 201);
  return response.body;
}

test('signup hashes credentials, login returns a token, and duplicate email is rejected', async (t) => {
  const port = await startServer(t);
  const signedUp = await signup(port, 'ada@example.test');
  assert.equal(signedUp.user.email, 'ada@example.test');
  assert.equal(signedUp.user.role, 'attendee');
  assert.equal(typeof signedUp.token, 'string');
  assert.equal(JSON.stringify(signedUp).includes('secure-password'), false);

  const login = await call(port, 'POST', '/api/auth/login', { email: 'ada@example.test', password: 'secure-password' });
  assert.equal(login.status, 200);
  assert.equal(login.body.user.id, signedUp.user.id);

  const duplicate = await call(port, 'POST', '/api/auth/signup', { email: 'ADA@example.test', password: 'different-password' });
  assert.equal(duplicate.body.error.code, 'EMAIL_TAKEN');
});

test('SQLite persists password hashes and supports login after reopening', async (t) => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'ticketing-auth-'));
  let repository = createSqliteRepository(path.join(directory, 'auth.db'));
  let server = buildServer({ repository });
  t.after(async () => {
    if (server.listening) await new Promise((resolve) => server.close(resolve));
    if (repository.database) await closeDatabase(repository.database);
    await rm(directory, { recursive: true, force: true });
  });
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;
  const signedUp = await signup(port, 'persistent@example.test', 'organizer');
  await new Promise((resolve) => server.close(resolve));
  const storedUser = await repository.getUserByEmail('persistent@example.test');
  assert.match(storedUser.passwordHash, /^scrypt\$/);
  assert.equal(storedUser.passwordHash.includes('secure-password'), false);
  await closeDatabase(repository.database);

  repository = createSqliteRepository(path.join(directory, 'auth.db'));
  server = buildServer({ repository });
  await new Promise((resolve) => server.listen(0, resolve));
  const login = await call(server.address().port, 'POST', '/api/auth/login', {
    email: 'persistent@example.test',
    password: 'secure-password',
  });
  assert.equal(login.status, 200);
  assert.equal(login.body.user.id, signedUp.user.id);
});

test('wrong password and unknown email return identical invalid-credentials errors', async (t) => {
  const port = await startServer(t);
  await signup(port, 'ada@example.test');
  const wrongPassword = await call(port, 'POST', '/api/auth/login', { email: 'ada@example.test', password: 'wrong-password' });
  const unknownEmail = await call(port, 'POST', '/api/auth/login', { email: 'nobody@example.test', password: 'wrong-password' });
  assert.equal(wrongPassword.status, 401);
  assert.deepEqual(wrongPassword.body.error, unknownEmail.body.error);
  assert.equal(wrongPassword.body.error.code, 'INVALID_CREDENTIALS');
});

test('bad and expired bearer tokens are unauthenticated', async (t) => {
  const port = await startServer(t);
  const bad = await call(port, 'GET', '/api/auth/me', undefined, 'not-a-token');
  assert.equal(bad.status, 401);
  assert.equal(bad.body.error.code, 'UNAUTHENTICATED');

  const [, payload, signature] = signToken({ id: 'expired-user', role: 'attendee' }).split('.');
  const unsupportedHeader = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
  const unsupportedAlgorithm = await call(port, 'GET', '/api/auth/me', undefined, `${unsupportedHeader}.${payload}.${signature}`);
  assert.equal(unsupportedAlgorithm.status, 401);
  assert.equal(unsupportedAlgorithm.body.error.code, 'UNAUTHENTICATED');

  const expiredToken = signToken({ id: 'expired-user', role: 'attendee' }, { now: Date.now() - 5000, expiresIn: 1 });
  const expired = await call(port, 'GET', '/api/auth/me', undefined, expiredToken);
  assert.equal(expired.status, 401);
  assert.equal(expired.body.error.code, 'UNAUTHENTICATED');
});

test('role restrictions and booking ownership are enforced server-side', async (t) => {
  const port = await startServer(t);
  const attendee = await signup(port, 'attendee-a@example.test');
  const otherAttendee = await signup(port, 'attendee-b@example.test');
  const organizer = await signup(port, 'organizer-a@example.test', 'organizer');
  const otherOrganizer = await signup(port, 'organizer-b@example.test', 'organizer');

  const forbiddenEvent = await call(port, 'POST', '/api/events', {
    title: 'Not allowed', city: 'Lagos', startsAt: '2027-01-01T10:00:00Z',
  }, attendee.token);
  assert.equal(forbiddenEvent.status, 403);
  assert.equal(forbiddenEvent.body.error.code, 'FORBIDDEN');

  const createdEvent = await call(port, 'POST', '/api/events', {
    title: 'Private ownership', city: 'Lagos', startsAt: '2027-01-01T10:00:00Z',
  }, organizer.token);
  const forbiddenTier = await call(port, 'POST', `/api/events/${createdEvent.body.id}/tiers`, {
    name: 'General', priceCents: 500, capacity: 5,
  }, otherOrganizer.token);
  assert.equal(forbiddenTier.status, 403);

  const tier = await call(port, 'POST', `/api/events/${createdEvent.body.id}/tiers`, {
    name: 'General', priceCents: 500, capacity: 5,
  }, organizer.token);
  await call(port, 'POST', `/api/events/${createdEvent.body.id}/publish`, undefined, organizer.token);
  const booking = await call(port, 'POST', '/api/bookings', { tierId: tier.body.id, quantity: 1 }, attendee.token);

  const readOther = await call(port, 'GET', `/api/bookings/${booking.body.reference}`, undefined, otherAttendee.token);
  const cancelOther = await call(port, 'POST', `/api/bookings/${booking.body.reference}/cancel`, undefined, otherAttendee.token);
  const otherList = await call(port, 'GET', '/api/bookings', undefined, otherAttendee.token);
  assert.equal(readOther.status, 404);
  assert.equal(readOther.body.error.code, 'NOT_FOUND');
  assert.equal(cancelOther.status, 404);
  assert.deepEqual(otherList.body, []);
});
