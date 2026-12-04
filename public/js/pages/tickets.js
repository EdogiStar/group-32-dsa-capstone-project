import { cancelBooking, getMyBookings } from '../api.js';
import { clearSession, requireSession } from '../session.js';
import { el, formatPrice } from '../ui.js';

const root = document.querySelector('#tickets');
const status = document.querySelector('#status');
const error = document.querySelector('#error');

if (requireSession('attendee')) loadTickets();

async function loadTickets() {
  status.textContent = 'Loading your bookings…';
  error.textContent = '';
  try {
    const bookings = await getMyBookings();
    root.replaceChildren(...bookings.map(renderBooking));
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
  if (booking.status === 'pending') {
    const button = el('button', { type: 'button', onClick: async () => {
      button.disabled = true;
      error.textContent = '';
      try {
        await cancelBooking(booking.reference);
        await loadTickets();
      } catch (requestError) {
        button.disabled = false;
        error.textContent = requestError.message;
      }
    } }, 'Cancel booking');
    card.append(button);
  }
  return card;
}
