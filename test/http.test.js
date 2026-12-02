import test from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { buildServer } from '../src/server.js';
import { createMemoryRepository } from '../src/repositories/memory.js';

test('GET /health responds over real HTTP', async (t) => {
  const server = buildServer({ repository: createMemoryRepository() });
  await new Promise((resolve) => server.listen(0, resolve));
  t.after(() => server.close());
  const { port } = server.address();
  const result = await new Promise((resolve, reject) => {
    const req = request({ hostname: '127.0.0.1', port, path: '/health' }, (response) => {
      let body = '';
      response.setEncoding('utf8');
      response.on('data', (chunk) => { body += chunk; });
      response.on('end', () => resolve({ statusCode: response.statusCode, body }));
    });
    req.on('error', reject);
    req.end();
  });
  assert.equal(result.statusCode, 200);
  assert.deepEqual(JSON.parse(result.body), { status: 'ok' });
});
