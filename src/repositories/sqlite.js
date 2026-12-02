import { randomUUID } from 'node:crypto';
import { openDatabase } from '../db/connection.js';

function rowToEvent(row) {
  if (!row) return null;
  return { id: row.id, title: row.title, city: row.city, venue: row.venue, startsAt: row.starts_at, status: row.status };
}

function rowToTier(row) {
  if (!row) return null;
  return { id: row.id, eventId: row.event_id, name: row.name, priceCents: row.price_cents, capacity: row.capacity, sold: row.sold };
}

function rowToBooking(row) {
  if (!row) return null;
  return {
    id: row.id,
    reference: row.reference,
    userId: row.user_id,
    tierId: row.tier_id,
    quantity: row.quantity,
    amountCents: row.amount_cents,
    status: row.status,
    paidAt: row.paid_at ?? undefined,
    cancelledAt: row.cancelled_at ?? undefined,
  };
}

export class SqliteRepository {
  constructor(database) {
    this.database = database;
  }

  ensureUser(userId) {
    if (!userId) return;
    this.database.prepare('INSERT OR IGNORE INTO users (id) VALUES (?)').run(userId);
  }

  async createEvent(event) {
    const saved = { ...event, id: event.id ?? randomUUID() };
    this.database.prepare(
      'INSERT INTO events (id, title, city, venue, starts_at, status) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(saved.id, saved.title, saved.city, saved.venue, saved.startsAt, saved.status);
    return { ...saved };
  }

  async getEvent(id) {
    return rowToEvent(this.database.prepare('SELECT * FROM events WHERE id = ?').get(id));
  }

  async updateEvent(id, changes) {
    const event = await this.getEvent(id);
    if (!event) return null;
    const saved = { ...event, ...changes };
    this.database.prepare(
      'UPDATE events SET title = ?, city = ?, venue = ?, starts_at = ?, status = ? WHERE id = ?'
    ).run(saved.title, saved.city, saved.venue, saved.startsAt, saved.status, id);
    return { ...saved };
  }

  async listEvents() {
    return this.database.prepare('SELECT * FROM events').all().map(rowToEvent);
  }

  async createTier(tier) {
    const saved = { ...tier, id: tier.id ?? randomUUID() };
    this.database.prepare(
      'INSERT INTO ticket_tiers (id, event_id, name, price_cents, capacity, sold) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(saved.id, saved.eventId, saved.name, saved.priceCents, saved.capacity, saved.sold);
    return { ...saved };
  }

  async getTier(id) {
    return rowToTier(this.database.prepare('SELECT * FROM ticket_tiers WHERE id = ?').get(id));
  }

  async updateTier(id, changes) {
    const tier = await this.getTier(id);
    if (!tier) return null;
    const saved = { ...tier, ...changes };
    this.database.prepare(
      'UPDATE ticket_tiers SET name = ?, price_cents = ?, capacity = ?, sold = ? WHERE id = ?'
    ).run(saved.name, saved.priceCents, saved.capacity, saved.sold, id);
    return { ...saved };
  }

  async reserveSeats(id, quantity) {
    const result = this.database.prepare(
      'UPDATE ticket_tiers SET sold = sold + ? WHERE id = ? AND sold + ? <= capacity'
    ).run(quantity, id, quantity);
    return result.changes === 1;
  }

  async listTiers(eventId) {
    return this.database.prepare('SELECT * FROM ticket_tiers WHERE event_id = ?').all(eventId).map(rowToTier);
  }

  async createBooking(booking) {
    const saved = { ...booking, id: booking.id ?? randomUUID() };
    this.ensureUser(saved.userId);
    this.database.prepare(
      'INSERT INTO bookings (id, reference, user_id, tier_id, quantity, amount_cents, status, paid_at, cancelled_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(saved.id, saved.reference, saved.userId, saved.tierId, saved.quantity, saved.amountCents, saved.status, saved.paidAt ?? null, saved.cancelledAt ?? null);
    return { ...saved };
  }

  async getBooking(reference) {
    return rowToBooking(this.database.prepare('SELECT * FROM bookings WHERE reference = ?').get(reference));
  }

  async updateBooking(reference, changes) {
    const booking = await this.getBooking(reference);
    if (!booking) return null;
    const saved = { ...booking, ...changes };
    this.database.prepare(
      'UPDATE bookings SET status = ?, paid_at = ?, cancelled_at = ? WHERE reference = ?'
    ).run(saved.status, saved.paidAt ?? null, saved.cancelledAt ?? null, reference);
    return { ...saved };
  }
}

// Create a new SQLite repository instance
export function createSqliteRepository(databasePath) {
  const database = openDatabase(databasePath);
  return new SqliteRepository(database);
}
