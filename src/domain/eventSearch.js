import { DomainError } from './errors.js';
import { mergeSort } from './sorting.js';

function validation(message) { throw new DomainError('VALIDATION', message); }

function parseDate(value, field) {
  if (value === undefined || value === '') return undefined;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) validation(`${field} must be a valid date`);
  return date;
}

function parseWholeNumber(value, field) {
  if (value === undefined || value === '') return undefined;
  if (!/^\d+$/.test(String(value))) validation(`${field} must be a whole number`);
  return Number(value);
}

export function filterEvents(summaries, { q, city, from, to, maxPriceCents, onlyAvailable } = {}) {
  const fromDate = parseDate(from, 'from');
  const toDate = parseDate(to, 'to');
  const maxPrice = parseWholeNumber(maxPriceCents, 'maxPriceCents');
  const query = q?.toLowerCase();
  const normalizedCity = city?.toLowerCase();

  return summaries.filter((event) => {
    if (query && !`${event.title} ${event.venue ?? ''}`.toLowerCase().includes(query)) return false;
    if (normalizedCity && event.city.toLowerCase() !== normalizedCity) return false;
    const startsAt = new Date(event.startsAt);
    if (fromDate && startsAt < fromDate) return false;
    if (toDate) {
      const inclusiveTo = /^\d{4}-\d{2}-\d{2}$/.test(String(to))
        ? new Date(`${to}T23:59:59.999Z`) : toDate;
      if (startsAt > inclusiveTo) return false;
    }
    if (maxPrice !== undefined && (event.cheapestPriceCents === null
      || event.cheapestPriceCents > maxPrice)) return false;
    if (onlyAvailable === true && event.seatsLeft <= 0) return false;
    return true;
  });
}

export function sortEvents(summaries, sortBy = 'date') {
  if (!['date', 'price', 'availability'].includes(sortBy)) validation('unknown sort option');
  const compare = (a, b) => {
    let result = 0;
    if (sortBy === 'date') result = new Date(a.startsAt) - new Date(b.startsAt);
    if (sortBy === 'price') result = (a.cheapestPriceCents ?? Number.POSITIVE_INFINITY)
      - (b.cheapestPriceCents ?? Number.POSITIVE_INFINITY);
    if (sortBy === 'availability') result = b.seatsLeft - a.seatsLeft;
    if (result !== 0) return result;
    result = a.title.localeCompare(b.title);
    return result || a.id.localeCompare(b.id);
  };
  return mergeSort(summaries, compare);
}

export function searchEvents(summaries, criteria, sortBy = 'date') {
  return sortEvents(filterEvents(summaries, criteria), sortBy);
}
