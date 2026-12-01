import { DomainError } from './errors.js';
import { newId, newReference } from './ids.js';
import { Queue } from './waitlistQueue.js';

const fail = (message) => { throw new DomainError('VALIDATION', message); };

function assertStore(store) {
  if (!store || !(store.events instanceof Map) || !(store.tiers instanceof Map) ||
      !(store.bookingsByReference instanceof Map) || !(store.waitlists instanceof Map)) {
    fail('A store created by createStore is required');
  }
}

function text(value, field) {
  if (typeof value !== 'string' || value.trim() === '') fail(`${field} must be a non-empty string`);
  return value.trim();
}

function positiveInteger(value, field, maximum = Number.MAX_SAFE_INTEGER) {
  if (!Number.isSafeInteger(value) || value < 1 || value > maximum) fail(`${field} must be a positive integer`);
  return value;
}

function cents(value, field = 'priceCents') {
  if (!Number.isSafeInteger(value) || value < 0) fail(`${field} must be a whole number of cents`);
  return value;
}

function getEvent(store, eventId) {
  const event = store.events.get(eventId);
  if (!event) throw new DomainError('NOT_FOUND', `Event ${eventId} was not found`);
  return event;
}

function getTier(store, tierId) {
  const tier = store.tiers.get(tierId);
  if (!tier) throw new DomainError('NOT_FOUND', `Tier ${tierId} was not found`);
  return tier;
}

function argsObject(value, field) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail(`${field} must be an object`);
  return value;
}

export function createStore() {
  return {
    events: new Map(),
    tiers: new Map(),
    bookingsByReference: new Map(),
    waitlists: new Map(),
  };
}

export function createEvent(store, details) {
  assertStore(store);
  const input = argsObject(details, 'event');
  const event = {
    id: newId(),
    name: text(input.name, 'name'),
    date: text(input.date, 'date'),
    tiers: new Map(),
  };
  store.events.set(event.id, event);
  return event;
}

export function addTier(store, eventId, details) {
  assertStore(store);
  const event = getEvent(store, text(eventId, 'eventId'));
  const input = argsObject(details, 'tier');
  const tier = {
    id: newId(),
    eventId: event.id,
    name: text(input.name, 'name'),
    priceCents: cents(input.priceCents),
    capacity: positiveInteger(input.capacity, 'capacity'),
    sold: 0,
  };
  store.tiers.set(tier.id, tier);
  event.tiers.set(tier.id, tier);
  return tier;
}

export function bookTickets(store, details) {
  assertStore(store);
  const input = argsObject(details, 'booking');
  const event = getEvent(store, text(input.eventId, 'eventId'));
  const tier = getTier(store, text(input.tierId, 'tierId'));
  if (tier.eventId !== event.id) throw new DomainError('VALIDATION', 'Tier does not belong to event');
  const quantity = positiveInteger(input.quantity, 'quantity', 10);
  const customerName = text(input.customerName, 'customerName');
  if (tier.capacity - tier.sold < quantity) {
    throw new DomainError('SOLD_OUT', `Only ${tier.capacity - tier.sold} seats remain`);
  }

  tier.sold += quantity;
  const booking = {
    id: newId(), reference: newReference(), eventId: event.id, tierId: tier.id,
    customerName, quantity, totalCents: quantity * tier.priceCents, status: 'active',
  };
  store.bookingsByReference.set(booking.reference, booking);
  return booking;
}

export function cancelBooking(store, reference) {
  assertStore(store);
  const booking = store.bookingsByReference.get(text(reference, 'reference'));
  if (!booking) throw new DomainError('NOT_FOUND', 'Booking was not found');
  if (booking.status === 'cancelled') throw new DomainError('ALREADY_CANCELLED', 'Booking was already cancelled');
  if (booking.status !== 'active') throw new DomainError('INVALID_STATE', 'Only an active booking can be cancelled');
  const tier = getTier(store, booking.tierId);
  tier.sold -= booking.quantity;
  booking.status = 'cancelled';
  return booking;
}

export function findBookingByReference(store, reference) {
  assertStore(store);
  return store.bookingsByReference.get(text(reference, 'reference'));
}

export function joinWaitlist(store, details) {
  assertStore(store);
  const input = argsObject(details, 'waitlist entry');
  const event = getEvent(store, text(input.eventId, 'eventId'));
  const tier = getTier(store, text(input.tierId, 'tierId'));
  if (tier.eventId !== event.id) throw new DomainError('VALIDATION', 'Tier does not belong to event');
  const quantity = positiveInteger(input.quantity, 'quantity', 10);
  const customerName = text(input.customerName, 'customerName');
  const key = tier.id;
  let queue = store.waitlists.get(key);
  if (!queue) { queue = new Queue(); store.waitlists.set(key, queue); }
  const entry = { id: newId(), eventId: event.id, tierId: tier.id, customerName, quantity };
  queue.enqueue(entry);
  return entry;
}
