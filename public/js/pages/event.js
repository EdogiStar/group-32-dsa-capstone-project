import { getEvent, createBooking, pay, joinWaitlist } from '../api.js';
import { el, formatDate, formatPrice } from '../ui.js';
import { getTierViewModel, isValidQuantity } from './eventRules.js';

export { getTierViewModel, isValidQuantity } from './eventRules.js';

const root = document.querySelector('#event'), id = new URLSearchParams(location.search).get('id');
let event;

root.setAttribute('aria-live', 'polite');
root.textContent = 'Loading event…';
try {
  event = await getEvent(id);
  renderEvent();
} catch (error) {
  root.replaceChildren(el('p', { className: 'error', role: 'alert', textContent: error.message }));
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
      disabled: false,
      onClick: () => view.soldOut ? beginWaitlist(tier, quantity, button) : beginCheckout(tier, quantity)
      }, 
      view.soldOut ? 'Join waitlist' : view.buttonLabel
    ); 
    quantity.disabled = false;
    quantity.max = view.soldOut ? '10' : String(view.maxQuantity);
    tiers.append(el('article', { className: `tier ${view.soldOut ? 'sold-out' : ''}`, 'data-tier-id': tier.id }, [el('h3', { textContent: tier.name }), el('p', { className: 'price', textContent: formatPrice(tier.priceCents) }), el('p', { className: 'tier-availability', textContent: view.availabilityLabel }), label, quantity, button]));
  }
  root.replaceChildren(el('section', { className: 'event-intro' }, [el('p', { className: 'eyebrow', textContent: event.city }), el('h1', { textContent: event.title }), el('p', { textContent: `${event.venue} · ${formatDate(event.startsAt)}` }), ...(event.description ? [el('p', { textContent: event.description })] : [])]), el('section', {}, [el('h2', { textContent: 'Choose your tickets' }), tiers]), el('section', { id: 'checkout', className: 'checkout', hidden: true }));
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

async function beginWaitlist(tier, quantityInput, button) {
  const quantity = Number(quantityInput.value);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10) {
    showError(new Error('Choose a whole number of tickets from 1 to 10.'));
    return;
  }
  button.disabled = true;
  try {
    await joinWaitlist({ tierId: tier.id, quantity });
    button.textContent = 'Joined waitlist';
    showMessage('You have joined the waitlist for this ticket tier.');
  } catch (error) {
    button.disabled = false;
    showError(error);
  }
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

function showCheckout(booking) {
  const checkout = document.querySelector('#checkout');
  checkout.hidden = false;
  const card = el('input', { id: 'card', type: 'text', inputmode: 'numeric', autocomplete: 'cc-number', placeholder: '4111 1111 1111 1111', required: true, 'aria-describedby': 'payment-error' });
  const button = el('button', { type: 'submit' }, 'Pay now');
  const form = el('form', { className: 'payment-form' }, [el('h2', { textContent: 'Checkout' }), el('p', { textContent: `Amount: ${formatPrice(booking.amountCents)} · Reference ${booking.reference}` }), el('label', { for: 'card', textContent: 'Mock card number' }), card, button, el('p', { id: 'payment-error', className: 'error', role: 'alert' })]);
  checkout.replaceChildren(form);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const error = document.querySelector('#payment-error');
    error.textContent = '';
    button.disabled = true;
    button.textContent = 'Processing…';
    try {
      await pay(booking.reference, card.value);
      form.replaceChildren(el('h2', { textContent: 'Booking confirmed' }), el('p', { textContent: `Your booking ${booking.reference} is confirmed.` }), el('a', { className: 'button', href: '/tickets.html' }, 'View my tickets'));
    } catch (err) {
      error.textContent = err.message;
      button.disabled = false;
      button.textContent = 'Pay now';
    }
  });
  checkout.scrollIntoView({ behavior: 'smooth' });
}

function showError(error) {
  const checkout = document.querySelector('#checkout');
  checkout.hidden = false;
  const message = el('p', { className: 'error', role: 'alert', textContent: error.message });
  checkout.replaceChildren(message);
  if (error.status === 401) checkout.append(el('a', { className: 'button', href: '/login.html' }, 'Sign in to book'));
}

function showMessage(message) {
  const checkout = document.querySelector('#checkout');
  checkout.hidden = false;
  checkout.replaceChildren(el('p', { role: 'status', textContent: message }));
}
