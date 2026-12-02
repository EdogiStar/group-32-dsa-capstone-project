import { listEvents } from '../api.js';
import { el, formatDate, formatPrice } from '../ui.js';

const form = document.querySelector('#filters'), grid = document.querySelector('#events'), status = document.querySelector('#status'), city = document.querySelector('#city');
let allEvents = await listEvents();

for (const value of [...new Set(allEvents.map(event => event.city))].sort()) city.append(el('option', { value, textContent: value }));

async function render() {
  const data = new FormData(form); const max = data.get('max-price');
  const result = await listEvents({ q: data.get('search'), city: data.get('city'), maxPriceCents: max ? Number(max) * 100 : undefined, sort: data.get('sort') });
  grid.replaceChildren(); status.textContent = `${result.length} event${result.length === 1 ? '' : 's'} found`;
  for (const event of result) { const lowest = Math.min(...event.tiers.map(tier => tier.priceCents)); grid.append(el('article', { className: 'card' }, [el('p', { className: 'eyebrow', textContent: event.city }), el('h2', { textContent: event.title }), el('p', { textContent: `${event.venue} · ${formatDate(event.startsAt)}` }), el('p', { className: 'price', textContent: `From ${formatPrice(lowest)}` }), el('a', { className: 'button', href: `/event.html?id=${encodeURIComponent(event.id)}` }, 'View event')])); }
}

form.addEventListener('input', render); form.addEventListener('change', render); render();
