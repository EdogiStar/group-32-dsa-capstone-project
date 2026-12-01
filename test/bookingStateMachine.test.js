import test from 'node:test';
import assert from 'node:assert/strict';
import { assertTransition, canTransition } from '../src/domain/bookingStateMachine.js';

const allowed = [['pending', 'paid'], ['pending', 'cancelled'], ['paid', 'checked_in'], ['paid', 'refunded'], ['paid', 'cancelled']];
for (const [from, to] of allowed) {
  test(`allows ${from} to ${to}`, () => {
    assert.equal(canTransition(from, to), true);
    assert.doesNotThrow(() => assertTransition(from, to));
  });
}

const illegal = [
  ['pending', 'refunded'], ['pending', 'checked_in'], ['paid', 'pending'],
  ['cancelled', 'pending'], ['cancelled', 'paid'], ['cancelled', 'refunded'],
  ['refunded', 'pending'], ['refunded', 'paid'], ['refunded', 'cancelled'],
  ['checked_in', 'pending'], ['checked_in', 'paid'], ['checked_in', 'refunded'],
];
for (const [from, to] of illegal) {
  test(`rejects ${from} to ${to}`, () => {
    assert.equal(canTransition(from, to), false);
    assert.throws(() => assertTransition(from, to), { code: 'INVALID_TRANSITION' });
  });
}
