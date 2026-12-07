import { useState } from 'react'
import { formatDate, formatPrice, formatTime } from '../utils/format'
import { createBooking, joinWaitlist } from '../services/api'
export function EventDetail({ event, onBack, onCheckout, session, onSignIn }) {
  const [tier, setTier] = useState(event.tiers.find((item) => item.seatsLeft) || event.tiers[0]); 
  const [quantity, setQuantity] = useState(1); 
  const [waitlistState, setWaitlistState] = useState({});
  const total = tier.priceCents * quantity; 
  const soldOut = tier.seatsLeft === 0
  async function reserve() { 
    if (!soldOut) { 
      if (!session) {
        onSignIn?.()
        return
      }
      try { 
        const saved = await createBooking({ tierId: tier.id, quantity }); 
        onCheckout({ ...saved, event, tier, quantity, totalCents: saved.amountCents ?? total }) 
      } catch (error) { 
        window.alert(error.message) } 
      } 
  }
  async function join() {
    if (!session) { onSignIn?.(); return }
    setWaitlistState({ loading: true })
    try { await joinWaitlist(tier.id, quantity); setWaitlistState({ success: true }) }
    catch (error) { setWaitlistState({ error: error.message }) }
  }
  return <section className="container detail-page"><button className="back-link" onClick={onBack}>← Back to events</button><div className="detail-hero"><div className={`detail-art ${event.accent}`}><span>{event.category}</span><strong>{event.title.split(' ').slice(0, 2).join(' ')}<br /><em>{event.title.split(' ').slice(2).join(' ')}</em></strong></div><div className="detail-copy"><p className="eyebrow">{event.category} · {event.city}</p><h1>{event.title}</h1><div className="event-facts"><span>◷ <b>{formatDate(event.startsAt)}</b><small>{formatTime(event.startsAt)}</small></span><span>⌖ <b>{event.venue}</b><small>{event.city}</small></span></div><p className="description">{event.description}</p></div></div><div className="booking-panel"><div><p className="eyebrow">Choose your ticket</p><h2>Make it yours</h2></div><div className="tier-list">{event.tiers.map((item) => <button key={item.id} className={`tier-option ${tier.id === item.id ? 'selected' : ''}`} disabled={!item.seatsLeft} onClick={() => { setTier(item); setWaitlistState({}) }}><span className="radio" /><span><b>{item.name}</b><small>{item.seatsLeft ? `${item.seatsLeft} spots left` : 'Sold out'}</small></span><strong>{formatPrice(item.priceCents)}</strong></button>)}</div><div className="booking-action"><label>Quantity<select value={quantity} disabled={soldOut} onChange={(e) => setQuantity(Number(e.target.value))}>{Array.from({ length: Math.min(10, tier.seatsLeft) || 1 }, (_, index) => <option key={index + 1}>{index + 1}</option>)}</select></label><div><small>Total</small><strong>{formatPrice(total)}</strong></div><button disabled={soldOut} onClick={reserve}>{soldOut ? 'Sold out' : 'Continue to Booking'} <span>→</span></button>{soldOut && <div className="waitlist-action"><button className="secondary-button" disabled={waitlistState.loading || waitlistState.success} onClick={join}>{waitlistState.success ? 'Joined waitlist' : waitlistState.loading ? 'Joining…' : 'Join waitlist'}</button>{waitlistState.error && <p className="form-error" role="alert">{waitlistState.error}</p>}{waitlistState.success && <p className="success-text">We’ll offer you a seat if one becomes available.</p>}</div>}</div></div></section>
}
