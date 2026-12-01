import test from 'node:test';
import assert from 'node:assert/strict';
import { DomainError } from '../src/domain/errors.js';
import { createStore, createEvent, addTier, publishEvent, listEventSummaries, bookTickets } from '../src/domain/inventory.js';
import { mergeSort } from '../src/domain/sorting.js';
import { filterEvents, sortEvents, searchEvents } from '../src/domain/eventSearch.js';

const errorCode = (fn, code) => assert.throws(fn, (error) => error instanceof DomainError && error.code === code);
function event(store, input = {}) {
  return createEvent(store, { title: input.title ?? 'Event', city: input.city ?? 'Lagos', venue: input.venue ?? 'Hall', startsAt: input.startsAt ?? '2026-12-05T17:00:00Z' });
}

test('S02 creates a draft with a new id and hides it publicly', () => {
  const store = createStore(); const created = event(store);
  assert.ok(created.id); assert.equal(created.status, 'draft'); assert.deepEqual(listEventSummaries(store), []);
  assert.equal(listEventSummaries(store, { publishedOnly: false }).length, 1);
});

test('S02 rejects missing title/city or an invalid date without saving', () => {
  for (const input of [{ city: 'Lagos', venue: 'Hall', startsAt: '2026-12-05' }, { title: 'Event', venue: 'Hall', startsAt: '2026-12-05' }, { title: 'Event', city: 'Lagos', venue: 'Hall', startsAt: 'not-a-date' }]) {
    const store = createStore(); errorCode(() => createEvent(store, input), 'VALIDATION'); assert.equal(store.events.size, 0);
  }
});

test('S03 adds a tier with zero sold and all capacity left', () => {
  const store = createStore(); const created = event(store); const tier = addTier(store, created.id, { name: 'General', priceCents: 500000, capacity: 100 });
  assert.equal(tier.sold, 0); assert.equal(tier.capacity - tier.sold, 100);
});

test('S03 rejects invalid money/capacity and unknown event ids', () => {
  const store = createStore(); const created = event(store);
  for (const input of [{ name: 'x', priceCents: 1.5, capacity: 1 }, { name: 'x', priceCents: 1, capacity: 0 }]) errorCode(() => addTier(store, created.id, input), 'VALIDATION');
  errorCode(() => addTier(store, 'missing', { name: 'x', priceCents: 1, capacity: 1 }), 'NOT_FOUND');
});

test('S04 refuses to publish without tiers, publishes with tiers, and keeps drafts private', () => {
  const store = createStore(); const created = event(store); errorCode(() => publishEvent(store, created.id), 'INVALID_STATE');
  addTier(store, created.id, { name: 'General', priceCents: 100, capacity: 2 }); publishEvent(store, created.id);
  assert.equal(listEventSummaries(store).length, 1); assert.equal(listEventSummaries(store)[0].status, 'published');
});

const summaries = [
  { id: '1', title: 'Lagos Tech Meetup', city: 'Lagos', venue: 'Innovation Hub', startsAt: '2026-12-05T17:00:00Z', cheapestPriceCents: 500, seatsLeft: 2 },
  { id: '2', title: 'Abuja Jazz Night', city: 'Abuja', venue: 'Blue Hall', startsAt: '2026-12-05T12:00:00Z', cheapestPriceCents: 300, seatsLeft: 0 },
  { id: '3', title: 'Free Talk', city: 'Lagos', venue: 'Library', startsAt: '2026-12-06T10:00:00Z', cheapestPriceCents: null, seatsLeft: 4 },
];

test('S05 searches title/venue and matches city ignoring case', () => {
  assert.deepEqual(filterEvents(summaries, { q: 'JAZZ' }).map((x) => x.id), ['2']);
  assert.deepEqual(filterEvents(summaries, { city: 'lagos' }).map((x) => x.id), ['1', '3']);
});

test('S05 filters cheapest price, availability, and includes the whole date-only to day', () => {
  assert.deepEqual(filterEvents(summaries, { maxPriceCents: 400 }).map((x) => x.id), ['2']);
  assert.deepEqual(filterEvents(summaries, { onlyAvailable: true }).map((x) => x.id), ['1', '3']);
  assert.deepEqual(filterEvents(summaries, { to: '2026-12-05' }).map((x) => x.id), ['1', '2']);
});

test('S05 sorts by date, price and availability with title/id tie breaks', () => {
  assert.deepEqual(sortEvents(summaries, 'date').map((x) => x.id), ['2', '1', '3']);
  assert.deepEqual(sortEvents(summaries, 'price').map((x) => x.id), ['2', '1', '3']);
  assert.deepEqual(sortEvents(summaries, 'availability').map((x) => x.id), ['3', '1', '2']);
});

test('S05 rejects bad dates, non-whole prices and unknown sort options', () => {
  errorCode(() => filterEvents(summaries, { from: 'bad-date' }), 'VALIDATION');
  errorCode(() => filterEvents(summaries, { maxPriceCents: 1.2 }), 'VALIDATION');
  errorCode(() => sortEvents(summaries, 'name'), 'VALIDATION');
});

test('S05 search/filter/sort leave the original list unchanged', () => {
  const original = structuredClone(summaries); const input = structuredClone(summaries);
  searchEvents(input, { city: 'lagos' }, 'price'); assert.deepEqual(input, original);
});

test('mergeSort is stable, returns a new array, and handles an empty list', () => {
  const input = [{ key: 1, id: 'a' }, { key: 1, id: 'b' }, { key: 0, id: 'c' }]; const result = mergeSort(input, (a, b) => a.key - b.key);
  assert.deepEqual(result.map((x) => x.id), ['c', 'a', 'b']); assert.notStrictEqual(result, input); assert.deepEqual(input.map((x) => x.id), ['a', 'b', 'c']);
  assert.deepEqual(mergeSort([], () => 0), []);
});

test('S06 books seats at whole-cent price and rejects overselling', () => {
  const store = createStore(); const created = event(store); const tier = addTier(store, created.id, { name: 'General', priceCents: 500, capacity: 3 });
  const booking = bookTickets(store, { eventId: created.id, tierId: tier.id, customerName: 'Ada', quantity: 2 });
  assert.equal(booking.status, 'pending'); assert.equal(booking.totalCents, 1000); assert.equal(tier.capacity - tier.sold, 1);
  errorCode(() => bookTickets(store, { eventId: created.id, tierId: tier.id, customerName: 'Bayo', quantity: 2 }), 'SOLD_OUT'); assert.equal(tier.sold, 2);
});

test('S06 rejects zero, negative, fractional and over-ten quantities', () => {
  const store = createStore(); const created = event(store); const tier = addTier(store, created.id, { name: 'General', priceCents: 100, capacity: 20 });
  for (const quantity of [0, -1, 1.5, 11]) errorCode(() => bookTickets(store, { eventId: created.id, tierId: tier.id, customerName: 'Ada', quantity }), 'VALIDATION');
});
