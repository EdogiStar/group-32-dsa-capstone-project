import { events } from './mockData.js';
const copy = value => structuredClone(value);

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
  return { reference, status: 'pending', tierId, quantity, totalCents: tier.priceCents * quantity, holdExpiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString() }; 
}

export async function pay(reference, cardNumber) { 
  if (!reference) throw new Error('Booking reference is required.'); 
  const normalized = String(cardNumber ?? '').replace(/[\s-]/g, '');
  if (!normalized) throw new Error('Card number is required.');
  if (!/^\d{13,19}$/.test(normalized) || !isValidCardNumber(normalized)) throw new Error('Enter a valid card number.');
  if (normalized === '4000000000000002') throw new Error('Payment declined. Check the card details and try again.'); 
  return { reference, status: 'confirmed', paidAt: new Date().toISOString() }; 
}

export function isValidCardNumber(cardNumber) {
  let sum = 0;
  let doubleDigit = false;
  for (let index = cardNumber.length - 1; index >= 0; index -= 1) {
    let digit = Number(cardNumber[index]);
    if (doubleDigit) digit = digit * 2 > 9 ? digit * 2 - 9 : digit * 2;
    sum += digit;
    doubleDigit = !doubleDigit;
  }
  return sum % 10 === 0;
}
