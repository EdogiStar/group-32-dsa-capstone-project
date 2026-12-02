import { events } from './mockData.js';
const copy = value => structuredClone(value);
const bookings = new Map();

export async function listEvents({ q = '', city = '', maxPriceCents, sort = 'date' } = {}) {
  const needle = q.trim().toLowerCase();
  const result = events.filter(event => (!needle || `${event.title} ${event.venue}`.toLowerCase().includes(needle)) && (!city || event.city === city) && (maxPriceCents == null || event.tiers.some(tier => tier.priceCents <= maxPriceCents)));
  result.sort((a, b) => sort === 'title' ? a.title.localeCompare(b.title) : sort === 'price' ? Math.min(...a.tiers.map(t => t.priceCents)) - Math.min(...b.tiers.map(t => t.priceCents)) : new Date(a.startsAt) - new Date(b.startsAt));
  return copy(result);
}

export async function getEvent(id) { 
  const event = events.find(item => item.id === id); 
  if (!event) throw new Error('Event not found'); 
  return copy(event); 
}

export async function createBooking({ tierId, quantity }) { 
  const event = events.find(item => item.tiers.some(tier => tier.id === tierId)); 
  const tier = event?.tiers.find(item => item.id === tierId); 
  if (!tier) throw new Error('Ticket tier not found.');
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10) throw new Error('Quantity must be a whole number from 1 to 10.');
  if (quantity > tier.seatsLeft) throw new Error(`Only ${tier.seatsLeft} seat${tier.seatsLeft === 1 ? '' : 's'} remain.`);
  tier.seatsLeft -= quantity;
  const reference = `MOCK-${Date.now().toString(36).toUpperCase()}`; 
  const booking = { reference, status: 'pending', tierId, quantity, amountCents: tier.priceCents * quantity, holdExpiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString() };
  bookings.set(reference, booking);
  return copy(booking);
}

export async function pay(reference, cardNumber) { 
  if (!reference) throw new Error('Booking reference is required.'); 
  const normalized = String(cardNumber ?? '').replace(/[\s-]/g, '');
  if (!normalized) throw new Error('Card number is required.');
  if (!/^\d{11,16}$/.test(normalized)) throw new Error('Enter a valid card number.');
  if (normalized === '4000000000000002') throw new Error('Payment declined. Check the card details and try again.'); 
  const booking = bookings.get(reference);
  if (!booking) throw new Error('Booking not found.');
  const paidBooking = { ...booking, status: 'paid', paidAt: new Date().toISOString() };
  bookings.set(reference, paidBooking);
  return copy(paidBooking);
}

export function isValidCardNumber(cardNumber) {
  return /^\d{11,16}$/.test(String(cardNumber ?? '').replace(/[\s-]/g, ''));
}
