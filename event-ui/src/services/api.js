import { getSession } from './session'

const API_BASE_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')

async function request(path, { method = 'GET', body } = {}) {
  const headers = {}
  const session = getSession()
  if (session?.token) headers.Authorization = `Bearer ${session.token}`
  if (body !== undefined) headers['content-type'] = 'application/json'
  const response = await fetch(`${API_BASE_URL}${path}`, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
  const result = response.status === 204 ? null : await response.json().catch(() => null)
  if (!response.ok) {
    const error = new Error(result?.error?.message || 'Request failed')
    error.code = result?.error?.code
    error.status = response.status
    throw error
  }
  return result
}

export const listEvents = (criteria = {}) => {
  const params = new URLSearchParams()
  if (criteria.q) params.set('q', criteria.q)
  if (criteria.city) params.set('city', criteria.city)
  if (criteria.maxPriceCents != null) params.set('maxPriceCents', criteria.maxPriceCents)
  params.set('sortBy', criteria.sortBy || 'date')
  return request(`/api/events?${params}`)
}
export const getEvent = (id) => request(`/api/events/${encodeURIComponent(id)}`)
export const createBooking = (input) => request('/api/bookings', { method: 'POST', body: input })
export const pay = (reference, cardNumber) => request(`/api/bookings/${encodeURIComponent(reference)}/pay`, { method: 'POST', body: { cardNumber } })
export const getMyBookings = () => request('/api/bookings')
export const cancelBooking = (reference) => request(`/api/bookings/${encodeURIComponent(reference)}/cancel`, { method: 'POST' })
export const getRefundPreview = (reference) => request(`/api/bookings/${encodeURIComponent(reference)}/refund-preview`)
export const joinWaitlist = (tierId, quantity = 1) => request('/api/waitlist', { method: 'POST', body: { tierId, quantity } })
export const getWaitlistOffers = () => request('/api/waitlist/offers')
export const acceptWaitlistOffer = (entryId) => request(`/api/waitlist/${encodeURIComponent(entryId)}/accept`, { method: 'POST' })
export const login = (input) => request('/api/auth/login', { method: 'POST', body: input })
export const signup = (input) => request('/api/auth/signup', { method: 'POST', body: input })
export const getMe = () => request('/api/auth/me')
export const listMyEvents = () => request('/api/organizer/events')
export const getOrganizerBookings = () => request('/api/organizer/bookings')
export const listStaffUsers = () => request('/api/users?role=staff')
export const assignStaffToEvent = (eventId, staffId) => request(`/api/events/${encodeURIComponent(eventId)}/staff/${encodeURIComponent(staffId)}`, { method: 'POST' })
export const createEvent = (input) => request('/api/events', { method: 'POST', body: input })
export const createTier = (eventId, input) => request(`/api/events/${encodeURIComponent(eventId)}/tiers`, { method: 'POST', body: input })
export const publishEvent = (eventId) => request(`/api/events/${encodeURIComponent(eventId)}/publish`, { method: 'POST' })
export const listStaffEvents = () => request('/api/staff/events')
export const checkInTicket = (token, eventId) => request('/api/checkin', { method: 'POST', body: { token, eventId } })
