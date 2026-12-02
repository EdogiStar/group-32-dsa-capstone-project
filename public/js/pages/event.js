import { getEvent, createBooking, pay } from '../api.js';
import { el, formatDate, formatPrice } from '../ui.js';
import { getTierViewModel, isValidQuantity } from './eventRules.js';

export { getTierViewModel, isValidQuantity } from './eventRules.js';

const root = document.querySelector('#event'), id = new URLSearchParams(location.search).get('id');
let event;

try { 
  event = await getEvent(id); 
  renderEvent(); 
} catch (error) { 
  root.replaceChildren(el('h1', { textContent: error.message })); 
}

function renderEvent() {
  const tiers = el('div', { className: 'tiers' });
  for (const tier of event.tiers) { 
    const view = getTierViewModel(tier);
    const quantity = el('input', { 
      id: `quantity-${tier.id}`, 
      type: 'number', 
      min: '1', 
      max: String(view.maxQuantity),
      value: '1', disabled: view.disabled }
    ); 
  
    const label = el('label', { 
      for: quantity.id, 
      textContent: 'Quantity' 
    }); 
    
    const button = el('button', { 
      type: 'button', 
      disabled: view.disabled,
      onClick: () => beginCheckout(tier, quantity) 
      }, 
      view.buttonLabel
    ); 
    tiers.append(el('article', { className: `tier ${view.soldOut ? 'sold-out' : ''}`, 'data-tier-id': tier.id }, [el('h3', { textContent: tier.name }), el('p', { className: 'price', textContent: formatPrice(tier.priceCents) }), el('p', { className: 'tier-availability', textContent: view.availabilityLabel }), label, quantity, button]));
  }
  root.replaceChildren(el('section', { className: 'event-intro' }, [el('p', { className: 'eyebrow', textContent: event.city }), el('h1', { textContent: event.title }), el('p', { textContent: `${event.venue} · ${formatDate(event.startsAt)}` }), el('p', { textContent: event.description })]), el('section', {}, [el('h2', { textContent: 'Choose your tickets' }), tiers]), el('section', { id: 'checkout', className: 'checkout', hidden: true }));
}

function beginCheckout(tier, quantityInput) {
  const quantity = Number(quantityInput.value);
  const maximum = Math.min(10, tier.seatsLeft);
  if (!isValidQuantity(quantity, tier.seatsLeft)) {
    showError(new Error(`Choose a whole number of seats from 1 to ${maximum}.`));
    return;
  }
  createBooking({ tierId: tier.id, quantity }).then(booking => {
    tier.seatsLeft -= quantity;
    updateTierAvailability(tier);
    showCheckout(booking, tier);
  }).catch(showError);
}

function updateTierAvailability(tier) {
  const card = document.querySelector(`[data-tier-id="${tier.id}"]`);
  if (!card) return;
  const availability = card.querySelector('.tier-availability');
  const quantity = card.querySelector('input[type="number"]');
  const button = card.querySelector('button');
  const soldOut = tier.seatsLeft === 0;
  availability.textContent = soldOut ? 'Sold out' : `${tier.seatsLeft} seats left`;
  quantity.max = String(Math.min(10, tier.seatsLeft));
  quantity.disabled = soldOut;
  button.disabled = soldOut;
  card.classList.toggle('sold-out', soldOut);
}

function showCheckout(booking, tier) { 
  const checkout = document.querySelector('#checkout'); 
  checkout.hidden = false; 
  const card = el('input', { id: 'card', type: 'text', inputmode: 'numeric', autocomplete: 'cc-number', placeholder: '4111 1111 1111 1111', required: true, 'aria-describedby': 'payment-error' }); 
  const form = el('form', { className: 'payment-form' }, [el('h2', { textContent: 'Checkout' }), el('p', { textContent: `Held: ${formatPrice(booking.totalCents)} · Reference ${booking.reference}` }), el('p', { id: 'countdown', className: 'countdown', role: 'timer' }), el('label', { for: 'card', textContent: 'Mock card number' }), card, el('button', { type: 'submit' }, 'Pay now'), el('p', { id: 'payment-error', className: 'error', role: 'alert' })]); 
  checkout.replaceChildren(form); 
  let expires = new Date(booking.holdExpiresAt).getTime(); 
  const timer = setInterval(() => { const remaining = Math.max(0, expires - Date.now()); 
    document.querySelector('#countdown').textContent = `Seats held for ${Math.floor(remaining / 60000)}:${String(Math.floor(remaining / 1000) % 60).padStart(2, '0')}`; 
    if (!remaining) clearInterval(timer); 
  }, 250); 
  
  form.addEventListener('submit', async e => { e.preventDefault(); 
    const error = document.querySelector('#payment-error'); 
    error.textContent = ''; 
    try { 
      await pay(booking.reference, card.value); 
      form.replaceChildren(el('h2', { textContent: 'Booking confirmed' }), el('p', { textContent: `Your booking ${booking.reference} is confirmed.` })); 
      clearInterval(timer); 
    } catch (err) { 
      error.textContent = err.message; 
    } 
  }); 
  checkout.scrollIntoView({ behavior: 'smooth' }); 
}

function showError(error) { 
  const checkout = document.querySelector('#checkout'); 
  checkout.hidden = false; 
  checkout.replaceChildren(el('p', { className: 'error', role: 'alert', textContent: error.message })); 
}
