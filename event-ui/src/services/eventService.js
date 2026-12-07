// This boundary keeps the UI independent from the eventual REST client.
// Replace the mock collection with fetch calls here when the API is enabled.
export function searchEvents(events, { query = '', city = 'All locations', sort = 'Soonest' } = {}) {
  const result = events.filter((event) => `${event.title} ${event.venue}`.toLowerCase().includes(query.toLowerCase()) && (city === 'All locations' || event.city === city))
  return [...result].sort((a, b) => sort === 'Price: low to high' ? a.fromCents - b.fromCents : new Date(a.startsAt) - new Date(b.startsAt))
}
