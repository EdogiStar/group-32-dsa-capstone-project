import { getSession } from './session.js';

async function request(path, { method = 'GET', body } = {}) {
  const headers = {};
  const session = getSession();
  if (session?.token) headers.Authorization = `Bearer ${session.token}`;
  if (body !== undefined) headers['content-type'] = 'application/json';
  const response = await fetch(path, {
    method,
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }), 
  });



  const result = response.status === 204 ? null : await response.json();
  if (!response.ok) {
    const error = new Error(result?.error?.message ?? 'Request failed');
    error.code = result?.error?.code;
    error.status = response.status;
    throw error;
  }
  return result;
}

export async function listEvents({ q = '', city = '', maxPriceCents, sort = 'date' } = {}) {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (city) params.set('city', city);
  if (maxPriceCents != null) params.set('maxPriceCents', String(maxPriceCents));
  params.set('sortBy', sort === 'title' ? 'date' : sort);
  const events = await request(`/api/events?${params}`);
  return sort === 'title' ? events.sort((a, b) => a.title.localeCompare(b.title)) : events;
}

export async function getEvent(id) {
  return request(`/api/events/${encodeURIComponent(id)}`);
}

export async function createBooking(input) {
  return request('/api/bookings', { method: 'POST', body: input });
}

export async function pay(reference, cardNumber) {
  return request(`/api/bookings/${encodeURIComponent(reference)}/pay`, {
    method: 'POST',
    body: { cardNumber },
  });
}

export async function signup(input) {
  return request('/api/auth/signup', { method: 'POST', body: input });
}

export async function login(input) {
  return request('/api/auth/login', { method: 'POST', body: input });
}

export async function getMyBookings() {
  return request('/api/bookings');
}

export async function cancelBooking(reference) {
  return request(`/api/bookings/${encodeURIComponent(reference)}/cancel`, { method: 'POST' });
}

export async function getRefundPreview(reference) {
  return request(`/api/bookings/${encodeURIComponent(reference)}/refund-preview`);
}

export async function joinWaitlist(input) {
  return request('/api/waitlist', { method: 'POST', body: input });
}

export async function getWaitlistOffers() {
  return request('/api/waitlist/offers');
}

export async function acceptWaitlistOffer(id) {
  return request(`/api/waitlist/${encodeURIComponent(id)}/accept`, { method: 'POST' });
}

export async function listMyEvents() {
  return request('/api/organizer/events');
}

export async function createEvent(input) {
  return request('/api/events', { method: 'POST', body: input });
}

export async function createTier(eventId, input) {
  return request(`/api/events/${encodeURIComponent(eventId)}/tiers`, { method: 'POST', body: input });
}

export async function publishEvent(eventId) {
  return request(`/api/events/${encodeURIComponent(eventId)}/publish`, { method: 'POST' });
}

export function isValidCardNumber(cardNumber) {
  return /^\d{11,16}$/.test(String(cardNumber ?? '').replace(/[\s-]/g, ''));
}

export async function listStaffEvents() {
  return request('/api/staff/events');
}

export async function checkInTicket(token, eventId) {
  return request('/api/checkin', { method: 'POST', body: { token, eventId } });
}
