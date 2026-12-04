export class MemoryRepository {
  #events = new Map();
  #tiers = new Map();
  #bookings = new Map();
  #users = new Map();
  #nextId = 1;

  #id(prefix) { return `${prefix}-${this.#nextId++}`; }

  async createEvent(event) {
    const saved = { ...event, id: event.id ?? this.#id('event') };
    this.#events.set(saved.id, saved);
    return { ...saved };
  }

  async createUser(user) {
    if ([...this.#users.values()].some((saved) => saved.email === user.email)) return null;
    const saved = { ...user, id: user.id ?? this.#id('user') };
    this.#users.set(saved.id, saved);
    return { ...saved };
  }
  async getUser(id) { const user = this.#users.get(id); return user ? { ...user } : null; }
  async getUserByEmail(email) {
    const user = [...this.#users.values()].find((saved) => saved.email === email);
    return user ? { ...user } : null;
  }

  async getEvent(id) { const event = this.#events.get(id); return event ? { ...event } : null; }
  async updateEvent(id, changes) {
    const event = this.#events.get(id);
    if (!event) return null;
    Object.assign(event, changes);
    return { ...event };
  }
  async listEvents() { return [...this.#events.values()].map((event) => ({ ...event })); }
  async listEventsByOwner(ownerId) {
    return [...this.#events.values()].filter((event) => event.ownerId === ownerId).map((event) => ({ ...event }));
  }

  async createTier(tier) {
    const saved = { ...tier, id: tier.id ?? this.#id('tier') };
    this.#tiers.set(saved.id, saved);
    return { ...saved };
  }
  async getTier(id) { const tier = this.#tiers.get(id); return tier ? { ...tier } : null; }
  async updateTier(id, changes) {
    const tier = this.#tiers.get(id);
    if (!tier) return null;
    Object.assign(tier, changes);
    return { ...tier };
  }
  async reserveSeats(id, quantity) {
    const tier = this.#tiers.get(id);
    if (!tier || tier.sold + quantity > tier.capacity) return false;
    tier.sold += quantity;
    return true;
  }
  async listTiers(eventId) {
    return [...this.#tiers.values()].filter((tier) => tier.eventId === eventId).map((tier) => ({ ...tier }));
  }

  async createBooking(booking) {
    const saved = { ...booking, id: booking.id ?? this.#id('booking') };
    this.#bookings.set(saved.reference, saved);
    return { ...saved };
  }
  async getBooking(reference) {
    const booking = this.#bookings.get(reference);
    return booking ? { ...booking } : null;
  }
  async listBookings(userId) {
    return [...this.#bookings.values()].filter((booking) => booking.userId === userId).map((booking) => {
      const tier = this.#tiers.get(booking.tierId);
      const event = tier ? this.#events.get(tier.eventId) : null;
      return { ...booking, tierName: tier?.name, eventTitle: event?.title };
    });
  }
  async updateBooking(reference, changes) {
    const booking = this.#bookings.get(reference);
    if (!booking) return null;
    Object.assign(booking, changes);
    return { ...booking };
  }
}

export function createMemoryRepository() { return new MemoryRepository(); }
