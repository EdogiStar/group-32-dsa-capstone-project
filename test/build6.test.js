import test from 'node:test';
import assert from 'node:assert/strict';
import { getTierViewModel, isValidQuantity } from '../public/js/pages/eventRules.js';
import { createBooking, isValidCardNumber, pay } from '../public/js/api.js';

test('Build 6 marks a sold-out tier unavailable for booking', () => {
  assert.deepEqual(getTierViewModel({ seatsLeft: 0 }), {
    soldOut: true,
    disabled: true,
    maxQuantity: 0,
    availabilityLabel: 'Sold out',
    buttonLabel: 'Sold out',
  });
});

test('Build 6 enforces quantity limits of 1 to 10 and seats left', () => {
  assert.equal(isValidQuantity(1, 3), true);
  assert.equal(isValidQuantity(3, 3), true);
  assert.equal(isValidQuantity(4, 3), false);
  assert.equal(isValidQuantity(11, 20), false);
  assert.equal(isValidQuantity(1.5, 3), false);
  assert.equal(isValidQuantity(0, 3), false);
  assert.equal(isValidQuantity(1, 0), false);
});

test('mock card validation accepts random 11-16 digit numbers only', () => {
  assert.equal(isValidCardNumber('12345678901'), true);
  assert.equal(isValidCardNumber('1234567890123456'), true);
  assert.equal(isValidCardNumber('1234567890'), false);
  assert.equal(isValidCardNumber('12345678901234567'), false);
  assert.equal(isValidCardNumber('1234567890a'), false);
  assert.equal(isValidCardNumber(''), false);
});

test('booking and payment use the authenticated API and real response fields', async (t) => {
  const originalFetch = globalThis.fetch;
  const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  let latestRequest;
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: () => JSON.stringify({ token: 'test-token' }) },
  });
  globalThis.fetch = async (url, options) => {
    latestRequest = { url, options };
    const body = options.method === 'POST' && url.endsWith('/bookings')
      ? { reference: 'BK-1', status: 'pending', amountCents: 500000 }
      : { reference: 'BK-1', status: 'paid', amountCents: 500000 };
    return { ok: true, status: 200, json: async () => body };
  };
  t.after(() => {
    globalThis.fetch = originalFetch;
    if (originalStorage) Object.defineProperty(globalThis, 'localStorage', originalStorage);
    else delete globalThis.localStorage;
  });

  const booking = await createBooking({ tierId: 'tier-general', quantity: 1 });
  assert.equal(booking.status, 'pending');
  assert.equal(booking.amountCents, 500000);
  assert.equal('totalCents' in booking, false);
  assert.equal(latestRequest.url, '/api/bookings');
  assert.equal(latestRequest.options.headers.Authorization, 'Bearer test-token');

  const paid = await pay(booking.reference, '12345678901');
  assert.equal(paid.status, 'paid');
  assert.equal(paid.amountCents, 500000);
  assert.equal(latestRequest.url, '/api/bookings/BK-1/pay');
  assert.deepEqual(JSON.parse(latestRequest.options.body), { cardNumber: '12345678901' });
});
