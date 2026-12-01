import { DomainError } from './errors.js';
import { newId, newReference } from './ids.js';
import { Queue } from './waitlistQueue.js';

const fail = (message) => { throw new DomainError('VALIDATION', message); };
const text = (value, field) => { if (typeof value !== 'string' || !value.trim()) fail(`${field} must be a non-empty string`); return value.trim(); };
const positiveInteger = (value, field, maximum = Number.MAX_SAFE_INTEGER) => { if (!Number.isSafeInteger(value) || value < 1 || value > maximum) fail(`${field} must be a positive integer`); return value; };
const cents = (value) => { if (!Number.isSafeInteger(value) || value < 0) fail('priceCents must be a whole number of cents'); return value; };
const getEvent = (store, id) => { const event = store.events.get(id); if (!event) throw new DomainError('NOT_FOUND', `Event ${id} was not found`); return event; };
const getTier = (store, id) => { const tier = store.tiers.get(id); if (!tier) throw new DomainError('NOT_FOUND', `Tier ${id} was not found`); return tier; };
const object = (value, field) => { if (!value || typeof value !== 'object' || Array.isArray(value)) fail(`${field} must be an object`); return value; };
function validDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (match) {
    const date = new Date(`${value}T00:00:00.000Z`);
    return date.getUTCFullYear() === Number(match[1]) && date.getUTCMonth() + 1 === Number(match[2]) && date.getUTCDate() === Number(match[3]);
  }
  return !Number.isNaN(new Date(value).getTime());
}

export function createStore() { return { events: new Map(), tiers: new Map(), bookingsByReference: new Map(), waitlists: new Map() }; }

export function createEvent(store, details) {
  const input = object(details, 'event');
  const title = text(input.title ?? input.name, 'title');
  const city = input.title === undefined ? (typeof input.city === 'string' ? input.city.trim() : '') : text(input.city, 'city');
  const venue = typeof input.venue === 'string' ? input.venue.trim() : '';
  const startsAt = text(input.startsAt ?? input.date, 'startsAt');
  if (!validDate(startsAt)) fail('startsAt must be a valid date');
  const event = { id: newId(), title, city, venue, startsAt, name: title, date: startsAt, status: 'draft', tiers: new Map() };
  store.events.set(event.id, event); return event;
}

export function addTier(store, eventId, details) {
  const event = getEvent(store, text(eventId, 'eventId')); const input = object(details, 'tier');
  const tier = { id: newId(), eventId: event.id, name: text(input.name, 'name'), priceCents: cents(input.priceCents), capacity: positiveInteger(input.capacity, 'capacity'), sold: 0 };
  store.tiers.set(tier.id, tier); event.tiers.set(tier.id, tier); return tier;
}

export function publishEvent(store, eventId) {
  const event = getEvent(store, text(eventId, 'eventId'));
  if (event.tiers.size === 0) throw new DomainError('INVALID_STATE', 'An event needs a ticket tier before publishing');
  event.status = 'published'; return event;
}

export function listEventSummaries(store, { publishedOnly = true } = {}) {
  return [...store.events.values()].filter((event) => !publishedOnly || event.status === 'published').map((event) => {
    const tiers = [...event.tiers.values()].map((tier) => ({ ...tier }));
    return { id: event.id, title: event.title, city: event.city, venue: event.venue, startsAt: event.startsAt, status: event.status, tiers, cheapestPriceCents: tiers.length ? Math.min(...tiers.map((tier) => tier.priceCents)) : null, seatsLeft: tiers.reduce((sum, tier) => sum + tier.capacity - tier.sold, 0) };
  });
}

export function bookTickets(store, details) {
  const input = object(details, 'booking'); const event = getEvent(store, text(input.eventId, 'eventId')); const tier = getTier(store, text(input.tierId, 'tierId'));
  if (tier.eventId !== event.id) throw new DomainError('VALIDATION', 'Tier does not belong to event');
  const quantity = positiveInteger(input.quantity, 'quantity', 10); const customerName = text(input.customerName, 'customerName');
  if (tier.capacity - tier.sold < quantity) throw new DomainError('SOLD_OUT', `Only ${tier.capacity - tier.sold} seats remain`);
  tier.sold += quantity; const booking = { id: newId(), reference: newReference(), eventId: event.id, tierId: tier.id, customerName, quantity, totalCents: quantity * tier.priceCents, status: 'pending' };
  store.bookingsByReference.set(booking.reference, booking); return booking;
}

export function cancelBooking(store, reference) {
  const booking = store.bookingsByReference.get(text(reference, 'reference')); if (!booking) throw new DomainError('NOT_FOUND', 'Booking was not found');
  if (booking.status === 'cancelled') throw new DomainError('ALREADY_CANCELLED', 'Booking was already cancelled');
  if (booking.status !== 'pending' && booking.status !== 'active') throw new DomainError('INVALID_STATE', 'Only a pending booking can be cancelled');
  getTier(store, booking.tierId).sold -= booking.quantity; booking.status = 'cancelled'; return booking;
}
export function findBookingByReference(store, reference) { return store.bookingsByReference.get(text(reference, 'reference')); }
export function joinWaitlist(store, details) { const input = object(details, 'waitlist entry'); const event = getEvent(store, text(input.eventId, 'eventId')); const tier = getTier(store, text(input.tierId, 'tierId')); if (tier.eventId !== event.id) throw new DomainError('VALIDATION', 'Tier does not belong to event'); const entry = { id: newId(), eventId: event.id, tierId: tier.id, customerName: text(input.customerName, 'customerName'), quantity: positiveInteger(input.quantity, 'quantity', 10) }; let queue = store.waitlists.get(tier.id); if (!queue) { queue = new Queue(); store.waitlists.set(tier.id, queue); } queue.enqueue(entry); return entry; }
