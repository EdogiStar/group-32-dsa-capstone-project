export class MemoryRepository {
  #events = new Map();
  #tiers = new Map();
  #bookings = new Map();
  #users = new Map();
  #waitlist = new Map();
  #staffAssignments = new Set();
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
  async listUsersByRole(role) {
    return [...this.#users.values()]
      .filter((user) => user.role === role)
      .sort((a, b) => a.email.localeCompare(b.email))
      .map(({ id, email, role: userRole }) => ({ id, email, role: userRole }));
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
  async listBookingsForOwner(ownerId) {
    return [...this.#bookings.values()].flatMap((booking) => {
      const tier = this.#tiers.get(booking.tierId);
      const event = tier ? this.#events.get(tier.eventId) : null;
      const attendee = this.#users.get(booking.userId);
      if (!tier || !event || event.ownerId !== ownerId) return [];
      const { userId: _userId, ...publicBooking } = booking;
      return [{
        ...publicBooking,
        attendeeEmail: attendee?.email,
        tierName: tier.name,
        eventId: event.id,
        eventTitle: event.title,
      }];
    });
  }

  async assignStaffToEvent(staffId, eventId) {
    const key = `${staffId}:${eventId}`;
    const existed = this.#staffAssignments.has(key);
    this.#staffAssignments.add(key);
    return !existed;
  }
  async isStaffAssignedToEvent(staffId, eventId) {
    return this.#staffAssignments.has(`${staffId}:${eventId}`);
  }
  async listStaffEvents(staffId) {
    return [...this.#events.values()]
      .filter((event) => this.#staffAssignments.has(`${staffId}:${event.id}`))
      .map((event) => ({ ...event }));
  }
  async checkInBooking(reference, eventId, checkedInAt) {
    const booking = this.#bookings.get(reference);
    if (!booking || booking.status !== 'paid' || booking.checkedInAt) return false;
    const tier = this.#tiers.get(booking.tierId);
    if (!tier || tier.eventId !== eventId) return false;
    booking.checkedInAt = checkedInAt;
    return true;
  }

  async updateBooking(reference, changes) {
    const booking = this.#bookings.get(reference);
    if (!booking) return null;
    Object.assign(booking, changes);
    return { ...booking };
  }
  async compareAndSetBookingStatus(reference, expectedStatus, status, changes = {}) {
    const booking = this.#bookings.get(reference);
    if (!booking || booking.status !== expectedStatus) return false;
    Object.assign(booking, changes, { status });
    return true;
  }
  async listExpiredPending(cutoff) {
    return [...this.#bookings.values()]
      .filter((booking) => booking.status === 'pending' && booking.createdAt <= cutoff)
      .map((booking) => ({ ...booking }));
  }
  async releaseSeats(tierId, quantity) {
    const tier = this.#tiers.get(tierId);
    if (!tier || tier.sold < quantity) return false;
    tier.sold -= quantity;
    return true;
  }
  async createWaitlistEntry(entry) {
    const duplicate = [...this.#waitlist.values()].some((saved) =>
      saved.userId === entry.userId && saved.tierId === entry.tierId
      && (saved.status === 'waiting' || saved.status === 'offered'));
    if (duplicate) return null;
    const saved = { ...entry, status: 'waiting' };
    this.#waitlist.set(saved.id, saved);
    return { ...saved };
  }
  async getWaitlistEntry(id) {
    const entry = this.#waitlist.get(id);
    return entry ? { ...entry } : null;
  }
  async listWaitlistOffers(userId) {
    return [...this.#waitlist.values()]
      .filter((entry) => entry.userId === userId && entry.status === 'offered')
      .map((entry) => {
        const tier = this.#tiers.get(entry.tierId);
        const event = tier ? this.#events.get(tier.eventId) : null;
        return { ...entry, tierName: tier?.name, eventTitle: event?.title };
      });
  }
  async listExpiredWaitlistOffers(now) {
    return [...this.#waitlist.values()]
      .filter((entry) => entry.status === 'offered' && entry.offerExpiresAt <= now)
      .map((entry) => ({ ...entry }));
  }
  async compareAndSetWaitlistStatus(id, expectedStatus, status, changes = {}) {
    const entry = this.#waitlist.get(id);
    if (!entry || entry.status !== expectedStatus) return false;
    Object.assign(entry, changes, { status });
    return true;
  }
  async offerNextWaitlistEntry(tierId, offeredAt, offerExpiresAt) {
    const hasOffer = [...this.#waitlist.values()].some((entry) =>
      entry.tierId === tierId && entry.status === 'offered');
    if (hasOffer) return null;
    const next = [...this.#waitlist.values()]
      .filter((entry) => entry.tierId === tierId && entry.status === 'waiting')
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
    if (!next) return null;
    const tier = this.#tiers.get(tierId);
    if (!tier || tier.sold + next.quantity > tier.capacity) return null;
    tier.sold += next.quantity;
    Object.assign(next, { status: 'offered', offeredAt, offerExpiresAt });
    return { ...next };
  }
  async acceptWaitlistOffer(id, userId, booking, now) {
    const entry = this.#waitlist.get(id);
    if (!entry || entry.userId !== userId || entry.status !== 'offered'
      || entry.offerExpiresAt <= now) return false;
    Object.assign(entry, { status: 'accepted', bookingReference: booking.reference });
    this.#bookings.set(booking.reference, { ...booking });
    return true;
  }
}

export function createMemoryRepository() { return new MemoryRepository(); }
