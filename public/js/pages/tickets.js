import { renderQRCode } from '../qr.js';
import { acceptWaitlistOffer, cancelBooking, getMyBookings, getRefundPreview, getWaitlistOffers } from '../api.js';
import { clearSession, requireSession } from '../session.js';
import { el, formatPrice } from '../ui.js';

const root = document.querySelector('#tickets');
const offersRoot = document.querySelector('#offers');
const status = document.querySelector('#status');
const error = document.querySelector('#error');
let offerTimers = [];

if (requireSession('attendee')) loadTickets();

async function loadTickets() {
  status.textContent = 'Loading your bookings…';
  error.textContent = '';
  offerTimers.forEach(clearInterval);
  offerTimers = [];
  try {
    const [bookings, offers] = await Promise.all([getMyBookings(), getWaitlistOffers()]);
    root.replaceChildren(...bookings.map(renderBooking));
    offersRoot.replaceChildren(...offers.map(renderOffer));
    status.textContent = bookings.length ? `${bookings.length} booking${bookings.length === 1 ? '' : 's'}` : 'You have no bookings yet.';
  } catch (requestError) {
    if (requestError.status === 401) {
      clearSession();
      location.href = '/login.html';
      return;
    }
    status.textContent = '';
    error.textContent = requestError.message;
  }
}

function renderBooking(booking) {
  const card = el('article', { className: 'card' }, [
    el('h2', { textContent: booking.eventTitle ?? 'Event' }),
    el('p', { textContent: `${booking.tierName ?? 'Ticket'} · ${booking.quantity} ticket${booking.quantity === 1 ? '' : 's'}` }),
    el('p', { textContent: `Reference ${booking.reference}` }),
    el('p', { className: 'price', textContent: formatPrice(booking.amountCents) }),
    el('p', { textContent: `Status: ${booking.status}` }),
  ]);
  if (booking.status === 'paid' && booking.ticketToken) {
    const qr = el('div', { className: 'ticket-qr' });
    renderQRCode(qr, booking.ticketToken);
    const code = el('details', {}, [
      el('summary', { textContent: 'Show ticket code (manual check-in)' }),
      el('code', { textContent: booking.ticketToken }),
    ]);
    card.append(qr, code);
  }
  if (booking.status === 'pending' || booking.status === 'paid') {
    const button = el('button', { type: 'button', onClick: async () => {
      button.disabled = true;
      error.textContent = '';
      try {
        const { refundAmountCents } = await getRefundPreview(booking.reference);
        const preview = el('p', { textContent: `Refund amount: ${formatPrice(refundAmountCents)}. Confirm cancellation?` });
        const confirm = el('button', { type: 'button', onClick: async () => {
          confirm.disabled = true;
          try {
            await cancelBooking(booking.reference);
            await loadTickets();
          } catch (requestError) {
            confirm.disabled = false;
            error.textContent = requestError.message;
          }
        } }, 'Confirm cancellation');
        const keep = el('button', { type: 'button', onClick: () => {
          button.disabled = false;
          controls.replaceChildren(button);
        } }, 'Keep booking');
        controls.replaceChildren(preview, confirm, keep);
      } catch (requestError) {
        button.disabled = false;
        error.textContent = requestError.message;
      }
    } }, 'Cancel booking');
    const controls = el('div', { className: 'payment-form' }, [button]);
    card.append(controls);
  }
  return card;
}

function renderOffer(offer) {
  const countdown = el('p', { className: 'countdown', role: 'timer' });
  const button = el('button', { type: 'button', onClick: async () => {
    button.disabled = true;
    error.textContent = '';
    try {
      await acceptWaitlistOffer(offer.id);
      await loadTickets();
    } catch (requestError) {
      button.disabled = false;
      error.textContent = requestError.message;
      await loadTickets();
    }
  } }, 'Accept offer');
  const card = el('article', { className: 'card' }, [
    el('h3', { textContent: offer.eventTitle ?? 'Waitlist offer' }),
    el('p', { textContent: `${offer.tierName ?? 'Ticket'} · ${offer.quantity} ticket${offer.quantity === 1 ? '' : 's'}` }),
    countdown,
    button,
  ]);
  const expiresAt = new Date(offer.offerExpiresAt).getTime();
  let timer;
  const updateCountdown = () => {
    const remaining = Math.max(0, expiresAt - Date.now());
    countdown.textContent = remaining
      ? `Offer expires in ${Math.floor(remaining / 60000)}:${String(Math.floor(remaining / 1000) % 60).padStart(2, '0')}`
      : 'Offer expired. Refreshing offers…';
    if (!remaining) {
      clearInterval(timer);
      loadTickets();
    }
  };
  timer = setInterval(updateCountdown, 1000);
  updateCountdown();
  offerTimers.push(timer);
  return card;
}
