import test from 'node:test';
import assert from 'node:assert/strict';
import { Router } from '../src/http/router.js';

test('matches method, path, and params', () => {
  const router = new Router();
  const handler = () => {};
  router.get('/events/:eventId', handler);
  assert.deepEqual(router.match('GET', '/events/abc'), { handler, params: { eventId: 'abc' } });
  assert.equal(router.match('POST', '/events/abc'), null);
});
