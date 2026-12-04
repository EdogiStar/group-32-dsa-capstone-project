import { createEvent, createTier, listMyEvents, publishEvent } from '../api.js';
import { clearSession, requireSession } from '../session.js';
import { el, formatDate, formatPrice } from '../ui.js';

const form = document.querySelector('#event-form');
const root = document.querySelector('#events');
const status = document.querySelector('#status');
const error = document.querySelector('#error');
const submit = document.querySelector('#create-event');

if (requireSession('organizer')) loadEvents();

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  error.textContent = '';
  status.textContent = 'Creating event…';
  submit.disabled = true;
  const fields = new FormData(form);
  try {
    await createEvent({
      title: fields.get('title'),
      city: fields.get('city'),
      venue: fields.get('venue'),
      startsAt: new Date(fields.get('startsAt')).toISOString(),
    });
    form.reset();
    if (await loadEvents()) status.textContent = 'Event created.';
  } catch (requestError) {
    showError(requestError);
  } finally {
    submit.disabled = false;
  }
});

async function loadEvents() {
  status.textContent = 'Loading your events…';
  error.textContent = '';
  try {
    const events = await listMyEvents();
    root.replaceChildren(...events.map(renderEvent));
    status.textContent = events.length ? `${events.length} event${events.length === 1 ? '' : 's'}` : 'Create your first event above.';
    return true;
  } catch (requestError) {
    if (requestError.status === 401) {
      clearSession();
      location.href = '/login.html';
      return false;
    }
    showError(requestError);
    return false;
  }
}

function renderEvent(event) {
  const card = el('article', { className: 'card' }, [
    el('p', { className: 'eyebrow', textContent: event.status }),
    el('h2', { textContent: event.title }),
    el('p', { textContent: `${event.city} · ${event.venue} · ${formatDate(event.startsAt)}` }),
  ]);
  const tierForm = el('form', { className: 'payment-form' }, [
    el('label', { for: `tier-name-${event.id}`, textContent: 'Tier name' }),
    el('input', { id: `tier-name-${event.id}`, name: 'name', required: true }),
    el('label', { for: `tier-price-${event.id}`, textContent: 'Price (in cents)' }),
    el('input', { id: `tier-price-${event.id}`, name: 'priceCents', type: 'number', min: '0', step: '1', required: true }),
    el('label', { for: `tier-capacity-${event.id}`, textContent: 'Capacity' }),
    el('input', { id: `tier-capacity-${event.id}`, name: 'capacity', type: 'number', min: '1', step: '1', required: true }),
    el('button', { type: 'submit' }, 'Add ticket tier'),
  ]);
  tierForm.addEventListener('submit', async (submitEvent) => {
    submitEvent.preventDefault();
    const button = tierForm.querySelector('button');
    button.disabled = true;
    error.textContent = '';
    const fields = new FormData(tierForm);
    try {
      await createTier(event.id, {
        name: fields.get('name'),
        priceCents: Number(fields.get('priceCents')),
        capacity: Number(fields.get('capacity')),
      });
      tierForm.reset();
      if (await loadEvents()) status.textContent = 'Ticket tier added.';
    } catch (requestError) {
      showError(requestError);
    } finally {
      button.disabled = false;
    }
  });
  card.append(tierForm);
  for (const tier of event.tiers ?? []) {
    card.append(el('p', { textContent: `${tier.name} · ${formatPrice(tier.priceCents)} · capacity ${tier.capacity}` }));
  }
  if (event.status !== 'published') {
    card.append(el('button', { type: 'button', disabled: !event.tiers?.length, onClick: async (clickEvent) => {
      const button = clickEvent.currentTarget;
      button.disabled = true;
      error.textContent = '';
      try {
        await publishEvent(event.id);
        await loadEvents();
      } catch (requestError) {
        showError(requestError);
        button.disabled = false;
      }
    } }, 'Publish event'));
  }
  return card;
}

function showError(requestError) {
  status.textContent = '';
  error.textContent = requestError.message;
}
