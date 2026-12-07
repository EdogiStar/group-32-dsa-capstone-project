import { useEffect, useState } from 'react'
import { assignStaffToEvent, createEvent, createTier, getOrganizerBookings, listMyEvents, listStaffUsers, publishEvent } from '../services/api'
import { formatPrice } from '../utils/format'

function bookingEventId(booking) { return booking.eventId || booking.event?.id }

export function Organizer() {
  const [items, setItems] = useState(null)
  const [bookings, setBookings] = useState([])
  const [staff, setStaff] = useState([])
  const [form, setForm] = useState({ title: '', city: '', venue: '', startsAt: '' })
  const [tier, setTier] = useState({})
  const [assignedStaff, setAssignedStaff] = useState({})
  const [error, setError] = useState('')
  const [ticketError, setTicketError] = useState('')

  async function load() {
    const events = await listMyEvents()
    setItems(events)
    try { setBookings(await getOrganizerBookings()) } catch (requestError) { setTicketError(requestError.message) }
  }

  useEffect(() => {
    let active = true
    listMyEvents().then((events) => active && setItems(events)).catch((requestError) => active && setError(requestError.message))
    getOrganizerBookings().then((attendeeBookings) => active && setBookings(attendeeBookings)).catch((requestError) => active && setTicketError(requestError.message))
    listStaffUsers().then((staffUsers) => active && setStaff(staffUsers)).catch((requestError) => active && setError(requestError.message))
    return () => { active = false }
  }, [])

  async function submit(event) {
    event.preventDefault()
    try {
      await createEvent({ ...form, startsAt: new Date(form.startsAt).toISOString() })
      setForm({ title: '', city: '', venue: '', startsAt: '' })
      await load()
    } catch (requestError) { setError(requestError.message) }
  }

  async function publish(id) {
    try { await publishEvent(id); await load() } catch (requestError) { setError(requestError.message) }
  }

  async function addTier(eventId) {
    try {
      await createTier(eventId, { name: tier[eventId]?.name || 'General', priceCents: Number(tier[eventId]?.priceCents), capacity: Number(tier[eventId]?.capacity) })
      setTier({ ...tier, [eventId]: {} })
      await load()
    } catch (requestError) { setError(requestError.message) }
  }

  async function addStaff(eventId) {
    const staffId = assignedStaff[eventId]
    if (!staffId) return
    try {
      await assignStaffToEvent(eventId, staffId)
      setAssignedStaff({ ...assignedStaff, [eventId]: '' })
      setError('')
    } catch (requestError) { setError(requestError.message) }
  }

  const ticketsFor = (eventId) => bookings.filter((booking) => bookingEventId(booking) === eventId)

  return <section className="container content-page">
    <p className="eyebrow">Organizer tools</p><h1>Your events.</h1>
    <form className="organizer-form" onSubmit={submit}><input required placeholder="Event title" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} /><input required placeholder="City" value={form.city} onChange={(event) => setForm({ ...form, city: event.target.value })} /><input required placeholder="Venue" value={form.venue} onChange={(event) => setForm({ ...form, venue: event.target.value })} /><input required type="datetime-local" value={form.startsAt} onChange={(event) => setForm({ ...form, startsAt: event.target.value })} /><button className="primary-button">Create draft</button></form>
    {error && <p className="form-error" role="alert">{error}</p>}
    <p className="muted">{items === null ? 'Loading your events…' : `${items.length} event${items.length === 1 ? '' : 's'}`}</p>
    <div className="ticket-grid">{items?.map((item) => <article className="ticket-card organizer-event" key={item.id}>
      <p className="eyebrow">{item.status}</p><h2>{item.title}</h2><p>{item.city} · {item.venue}</p>
      <div className="tier-form"><input placeholder="Tier name" value={tier[item.id]?.name || ''} onChange={(event) => setTier({ ...tier, [item.id]: { ...tier[item.id], name: event.target.value } })} /><input required type="number" min="1" placeholder="Price (kobo)" value={tier[item.id]?.priceCents || ''} onChange={(event) => setTier({ ...tier, [item.id]: { ...tier[item.id], priceCents: event.target.value } })} /><input required type="number" min="1" placeholder="Capacity" value={tier[item.id]?.capacity || ''} onChange={(event) => setTier({ ...tier, [item.id]: { ...tier[item.id], capacity: event.target.value } })} /><button onClick={() => addTier(item.id)}>Add tier</button></div>
      {item.status !== 'published' && <button onClick={() => publish(item.id)}>Publish event</button>}
      <div className="staff-assignment"><h3>Staff assignment</h3><div><select aria-label={`Staff for ${item.title}`} value={assignedStaff[item.id] || ''} onChange={(event) => setAssignedStaff({ ...assignedStaff, [item.id]: event.target.value })}><option value="">Choose staff member</option>{staff.map((person) => <option key={person.id} value={person.id}>{person.email}</option>)}</select><button onClick={() => addStaff(item.id)} disabled={!assignedStaff[item.id]}>Add staff</button></div></div>
      <div className="organizer-tickets"><h3>Attendee tickets <span>{ticketsFor(item.id).length}</span></h3>{ticketsFor(item.id).length ? ticketsFor(item.id).map((booking) => <div className="attendee-ticket" key={booking.reference}><strong>{booking.attendeeEmail || booking.email || booking.attendee?.email || 'Attendee'}</strong><span>{booking.tierName || booking.tier?.name || 'Ticket'} · {booking.quantity} ticket{booking.quantity === 1 ? '' : 's'}</span><span>{formatPrice(booking.amountCents)} · {booking.status}</span><small>Reference {booking.reference}{booking.checkedInAt ? ` · Checked in ${booking.checkedInAt}` : ''}</small></div>) : <p className="muted">No attendee tickets yet.</p>}</div>
    </article>)}</div>
    {ticketError && <p className="form-error" role="alert">{ticketError}</p>}
  </section>
}
