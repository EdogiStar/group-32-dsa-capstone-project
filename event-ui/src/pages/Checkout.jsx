import { useState } from 'react'
import { formatDate, formatPrice } from '../utils/format'
import { pay } from '../services/api'
export function Checkout({ booking, onBack, onDone }) {
  const [paid, setPaid] = useState(false); const [card, setCard] = useState(''); const [error, setError] = useState('')
  
  async function submit(event) { event.preventDefault(); 
    if (card.replace(/\D/g, '').length < 11) { 
      setError('Enter a valid mock card number.'); 
      return } setError(''); 
      try { 
        await pay(booking.reference, card); 
        setPaid(true) 
      } catch (err) { 
        setError(err.message) 
      } 
    }
  if (paid) return <section className="container confirmation"><div className="success-mark">✓</div><p className="eyebrow">You’re all set</p><h1>Your plans just got<br /><em>more exciting.</em></h1><p>Your booking for <b>{booking.event.title}</b> is confirmed. We’ve saved the details below.</p><div className="ticket"><span className="ticket-label">Booking reference</span><strong>{booking.reference}</strong><hr /><span>{formatDate(booking.event.startsAt)} · {booking.event.venue}</span><span>{booking.quantity} × {booking.tier.name} · {formatPrice(booking.totalCents)}</span></div><button className="primary-button" onClick={onDone}>Discover more events <span>→</span></button></section>
  return <section className="container checkout-page"><button className="back-link" onClick={onBack}>← Back to event</button><div className="checkout-layout"><div><p className="eyebrow">Secure checkout</p><h1>Almost there.</h1><p className="muted">Complete your booking for {booking.event.title}.</p><form className="payment-card" onSubmit={submit}><label>Mock card number<input inputMode="numeric" placeholder="4111 1111 1111 1111" value={card} onChange={(e) => setCard(e.target.value)} /></label><div className="form-row"></div>{error && <p className="form-error">{error}</p>}<button className="primary-button">Book {formatPrice(booking.totalCents)} <span>→</span></button><small className="secure-note">⌁ This is a safe mock payment.</small></form></div><aside className="order-summary"><p className="eyebrow">Your booking</p><h2>{booking.event.title}</h2><p>{formatDate(booking.event.startsAt)} · {booking.event.venue}</p><hr /><div><span>{booking.quantity} × {booking.tier.name}</span><strong>{formatPrice(booking.totalCents)}</strong></div><div className="summary-total"><span>Total</span><strong>{formatPrice(booking.totalCents)}</strong></div></aside></div></section>
}
