import { DomainError } from '../domain/errors.js';
import { searchEvents } from '../domain/eventSearch.js';

function requireText(value, field) {
  if (typeof value !== 'string' || !value.trim()) throw new DomainError('VALIDATION', `${field} is required`);
  return value.trim();
}

function validDate(value) {
  if (typeof value !== 'string' || Number.isNaN(new Date(value).getTime())) {
    throw new DomainError('VALIDATION', 'startsAt must be a valid date');
  }
  return value;
}

export function createEventService(repository) {
  return {
    async createEvent(input) {
      return repository.createEvent({
        title: requireText(input?.title, 'title'),
        city: requireText(input?.city, 'city'),
        venue: input?.venue?.trim() ?? '',
        startsAt: validDate(input?.startsAt),
        status: 'draft',
      });
    },
    async addTier(eventId, input) {
      const event = await repository.getEvent(eventId);
      if (!event) throw new DomainError('NOT_FOUND', 'Event not found');
      if (!Number.isInteger(input?.priceCents) || input.priceCents < 0
        || !Number.isInteger(input?.capacity) || input.capacity < 1) {
        throw new DomainError('VALIDATION', 'priceCents must be whole cents and capacity must be at least 1');
      }
      return repository.createTier({ eventId, name: requireText(input.name, 'name'), priceCents: input.priceCents, capacity: input.capacity, sold: 0 });
    },
    async publish(eventId) {
      const event = await repository.getEvent(eventId);
      if (!event) throw new DomainError('NOT_FOUND', 'Event not found');
      if (!(await repository.listTiers(eventId)).length) throw new DomainError('INVALID_STATE', 'An event needs a ticket tier before publishing');
      return repository.updateEvent(eventId, { status: 'published' });
    },
    async search(criteria = {}, sortBy = 'date') {
      const events = (await repository.listEvents()).filter((event) => event.status === 'published');
      const summaries = await Promise.all(events.map(async (event) => {
        const tiers = await repository.listTiers(event.id);
        return { ...event, tiers, cheapestPriceCents: tiers.length ? Math.min(...tiers.map((tier) => tier.priceCents)) : null, seatsLeft: tiers.reduce((sum, tier) => sum + tier.capacity - tier.sold, 0) };
      }));
      return searchEvents(summaries, criteria, sortBy);
    },
  };
}
