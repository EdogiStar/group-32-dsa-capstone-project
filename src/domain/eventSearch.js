import { DomainError } from './errors.js';
import { mergeSort } from './sorting.js';

const validation = (message) => { throw new DomainError('VALIDATION', message); };
function dateValue(value, field) {
  if (value === undefined || value === '') return undefined;
  if (typeof value !== 'string' || Number.isNaN(new Date(value).getTime())) validation(`${field} must be a valid date`);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (match) {
    const date = new Date(`${value}T00:00:00.000Z`);
    if (date.getUTCFullYear() !== Number(match[1]) || date.getUTCMonth() + 1 !== Number(match[2]) || date.getUTCDate() !== Number(match[3])) validation(`${field} must be a valid date`);
  }
  return new Date(value);
}
function priceValue(value) {
  if (value === undefined || value === '') return undefined;
  if ((typeof value !== 'number' && typeof value !== 'string') || !/^\d+$/.test(String(value)) || !Number.isSafeInteger(Number(value))) validation('maxPriceCents must be a whole number');
  return Number(value);
}
function cheapest(event) { return event.cheapestPriceCents ?? (event.tiers?.length ? Math.min(...event.tiers.map((tier) => tier.priceCents)) : null); }

export function filterEvents(summaries, { q, city, from, to, maxPriceCents, onlyAvailable } = {}) {
  const fromDate = dateValue(from, 'from'); const toDate = dateValue(to, 'to'); const maxPrice = priceValue(maxPriceCents);
  const query = q ? String(q).toLowerCase() : ''; const normalizedCity = city ? String(city).toLowerCase() : '';
  const inclusiveTo = toDate && /^\d{4}-\d{2}-\d{2}$/.test(String(to)) ? new Date(`${to}T23:59:59.999Z`) : toDate;
  return summaries.filter((event) => {
    if (query && !`${event.title} ${event.venue ?? ''}`.toLowerCase().includes(query)) return false;
    if (normalizedCity && String(event.city).toLowerCase() !== normalizedCity) return false;
    const startsAt = new Date(event.startsAt); if (fromDate && startsAt < fromDate) return false; if (inclusiveTo && startsAt > inclusiveTo) return false;
    const price = cheapest(event); if (maxPrice !== undefined && (price === null || price > maxPrice)) return false;
    if (onlyAvailable === true && event.seatsLeft <= 0) return false;
    return true;
  });
}

export function sortEvents(summaries, sortBy = 'date') {
  if (!['date', 'price', 'availability'].includes(sortBy)) validation('unknown sort option');
  return mergeSort(summaries, (a, b) => {
    const ap = cheapest(a); const bp = cheapest(b); let result = sortBy === 'date' ? new Date(a.startsAt) - new Date(b.startsAt) : sortBy === 'price' ? (ap === null ? Infinity : ap) - (bp === null ? Infinity : bp) : b.seatsLeft - a.seatsLeft;
    if (result) return result; result = String(a.title).localeCompare(String(b.title)); return result || String(a.id).localeCompare(String(b.id));
  });
}
export function searchEvents(summaries, criteria, sortBy = 'date') { return sortEvents(filterEvents(summaries, criteria), sortBy); }
