import { useEffect, useMemo, useState } from 'react'
import { Header } from './components/Header'
import { EventCard } from './components/EventCard'
import { EmptyState } from './components/EmptyState'
import { EventDetail } from './pages/EventDetail'
import { Checkout } from './pages/Checkout'
import { Auth } from './pages/Auth'
import { Tickets } from './pages/Tickets'
import { Organizer } from './pages/Organizer'
import { Checkin } from './pages/Checkin'
import { listEvents, getEvent } from './services/api'
import { clearSession, getSession } from './services/session'
import heroImage from './assets/hero.png'
import './build8.css'
import './build9.css'

function App() {
  const [page, setPage] = useState({ name: 'browse' }); const [query, setQuery] = useState(''); const [city, setCity] = useState('All locations'); const [sort, setSort] = useState('date'); const [booking, setBooking] = useState(null); const [session, setSession] = useState(getSession()); const [events, setEvents] = useState([]); const [loading, setLoading] = useState(true); const [error, setError] = useState('')
  const cities = useMemo(() => ['All locations', ...new Set(events.map((event) => event.city))], [events])
  useEffect(() => { listEvents({ q: query, city: city === 'All locations' ? '' : city, sortBy: sort }).then(setEvents).catch((err) => setError(err.message)).finally(() => setLoading(false)) }, [query, city, sort])
  function go(name) { setPage({ name }) }
  function openEvent(event) { setLoading(true); getEvent(event.id).then((selected) => setPage({ name: 'detail', event: selected })).catch((err) => setError(err.message)).finally(() => setLoading(false)) }
  function signOut() { clearSession(); setSession(null); go('browse') }
  return <><Header session={session} onHome={() => go('browse')} onAuth={() => go('auth')} onTickets={() => go('tickets')} onOrganizer={() => go('organizer')} onCheckin={() => go('checkin')} onSignOut={signOut} /><main>
    {page.name === 'browse' && <section className="container discover"><div className="hero-compact"><div className="hero-copy"><p className="eyebrow">Your next great experience</p><h1>Find something<br /><em>worth remembering.</em></h1><p className="hero-subtitle">Discover live events, thoughtful gatherings and unforgettable nights happening near you.</p></div><div className="hero-image" aria-hidden="true"><img src={heroImage} alt="" /><span className="hero-image-label">Make room for moments</span></div></div><div className="section-heading"><div><p className="eyebrow">Explore the calendar</p><h2>What’s happening</h2></div><span className="result-count">{events.length} events</span></div><div className="filters"><label className="search-field"><span>⌕</span><input aria-label="Search events" placeholder="Search events, venues..." value={query} onChange={(event) => setQuery(event.target.value)} /></label><label><span className="sr-only">Location</span><select value={city} onChange={(event) => setCity(event.target.value)}>{cities.map((item) => <option key={item}>{item}</option>)}</select></label><label><span className="sr-only">Sort events</span><select value={sort} onChange={(event) => setSort(event.target.value)}><option value="date">Soonest</option><option value="price">Price: low to high</option><option value="availability">Most availability</option></select></label></div>{loading ? <p className="muted" role="status">Loading events…</p> : error ? <p className="form-error" role="alert">{error}</p> : events.length ? <div className="event-grid">{events.map((event) => <EventCard key={event.id} event={{ ...event, fromCents: event.cheapestPriceCents ?? event.fromCents ?? 0, accent: event.accent || 'coral' }} onOpen={openEvent} />)}</div> : <EmptyState onReset={() => { setQuery(''); setCity('All locations') }} />}</section>}
    {page.name === 'detail' && <EventDetail event={page.event} session={session} onSignIn={() => go('auth')} onBack={() => go('browse')} onCheckout={(newBooking) => { setBooking(newBooking); setPage({ name: 'checkout' }) }} />}
    {page.name === 'checkout' && <Checkout booking={booking} onBack={() => setPage({ name: 'detail', event: booking.event })} onDone={() => go('tickets')} />}
    {page.name === 'auth' && <Auth onSuccess={(user) => { setSession(getSession()); go(user.role === 'organizer' ? 'organizer' : user.role === 'staff' ? 'checkin' : 'tickets') }} />}
    {page.name === 'tickets' && (session?.user?.role === 'attendee' ? <Tickets /> : <Auth onSuccess={(user) => { setSession(getSession()); go(user.role === 'organizer' ? 'organizer' : user.role === 'staff' ? 'checkin' : 'tickets') }} />)}
    {page.name === 'checkin' && (session?.user?.role === 'staff' ? <Checkin /> : <Auth onSuccess={(user) => { setSession(getSession()); go(user.role === 'organizer' ? 'organizer' : user.role === 'staff' ? 'checkin' : 'tickets') }} />)}
    {page.name === 'organizer' && (session?.user?.role === 'organizer' ? <Organizer /> : <Auth onSuccess={(user) => { setSession(getSession()); go(user.role === 'organizer' ? 'organizer' : 'tickets') }} />)}
  </main>
  <footer>
    <div className="container footer-inner">
      <span className="logo">ticketly<span>.</span></span><span>Group 32 DSA Capstone Project.</span><span>© 2026 Ticketly</span></div></footer></>
}
export default App
