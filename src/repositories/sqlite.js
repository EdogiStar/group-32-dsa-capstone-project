import { randomUUID } from 'node:crypto';
import { openDatabase } from '../db/connection.js';

function rowToEvent(row) {
  if (!row) return null;
  return { id: row.id, ownerId: row.owner_id ?? null, title: row.title, city: row.city, venue: row.venue, startsAt: row.starts_at, status: row.status };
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
    createdAt: row.created_at ?? undefined,
    expiredAt: row.expired_at ?? undefined,
    refundAmountCents: row.refund_amount_cents ?? 0,
    checkedInAt: row.checked_in_at ?? undefined,
  };
}

function rowToWaitlistEntry(row) {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id,
    tierId: row.tier_id,
    quantity: row.quantity,
    status: row.status,
    createdAt: row.created_at,
    offeredAt: row.offered_at ?? undefined,
    offerExpiresAt: row.offer_expires_at ?? undefined,
    bookingReference: row.booking_reference ?? undefined,
  };
}

function rowToUser(row) {
  if (!row) return null;
  return { id: row.id, email: row.email, role: row.role, passwordHash: row.password_hash ?? null };
}

export class SqliteRepository {
  constructor(database) {
    this.database = database;
  }

  ensureUser(userId) {
    if (!userId) return;
    this.database.prepare('INSERT OR IGNORE INTO users (id) VALUES (?)').run(userId);
  }

  async createUser(user) {
    const result = this.database.prepare(
      'INSERT OR IGNORE INTO users (id, email, password_hash, role) VALUES (?, ?, ?, ?)'
    ).run(user.id, user.email, user.passwordHash, user.role);
    return result.changes === 1 ? { ...user } : null;
  }

  async getUser(id) {
    return rowToUser(this.database.prepare('SELECT * FROM users WHERE id = ?').get(id));
  }

  async getUserByEmail(email) {
    return rowToUser(this.database.prepare('SELECT * FROM users WHERE email = ?').get(email));
  }

  async listUsersByRole(role) {
    return this.database.prepare(
      'SELECT id, email, role FROM users WHERE role = ? ORDER BY email'
    ).all(role).map((user) => ({ id: user.id, email: user.email, role: user.role }));
  }

  async createEvent(event) {
    const saved = { ...event, id: event.id ?? randomUUID() };
    this.database.prepare(
      'INSERT INTO events (id, owner_id, title, city, venue, starts_at, status) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(saved.id, saved.ownerId ?? null, saved.title, saved.city, saved.venue, saved.startsAt, saved.status);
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
      'UPDATE events SET owner_id = ?, title = ?, city = ?, venue = ?, starts_at = ?, status = ? WHERE id = ?'
    ).run(saved.ownerId ?? null, saved.title, saved.city, saved.venue, saved.startsAt, saved.status, id);
    return { ...saved };
  }

  async listEvents() {
    return this.database.prepare('SELECT * FROM events').all().map(rowToEvent);
  }

  async listEventsByOwner(ownerId) {
    return this.database.prepare('SELECT * FROM events WHERE owner_id = ?').all(ownerId).map(rowToEvent);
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
      'INSERT INTO bookings (id, reference, user_id, tier_id, quantity, amount_cents, status, paid_at, cancelled_at, created_at, expired_at, refund_amount_cents) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(saved.id, saved.reference, saved.userId, saved.tierId, saved.quantity, saved.amountCents, saved.status, saved.paidAt ?? null, saved.cancelledAt ?? null, saved.createdAt ?? new Date().toISOString(), saved.expiredAt ?? null, saved.refundAmountCents ?? 0);
    return { ...saved };
  }

  async getBooking(reference) {
    return rowToBooking(this.database.prepare('SELECT * FROM bookings WHERE reference = ?').get(reference));
  }

  async listBookings(userId) {
    return this.database.prepare(
      'SELECT bookings.*, ticket_tiers.name AS tier_name, events.title AS event_title FROM bookings JOIN ticket_tiers ON ticket_tiers.id = bookings.tier_id JOIN events ON events.id = ticket_tiers.event_id WHERE bookings.user_id = ? ORDER BY bookings.rowid DESC'
    ).all(userId).map((row) => ({
      ...rowToBooking(row),
      tierName: row.tier_name,
      eventTitle: row.event_title,
    }));
  }

  async listBookingsForOwner(ownerId) {
    return this.database.prepare(
      `SELECT bookings.*, users.email AS attendee_email,
        ticket_tiers.name AS tier_name, ticket_tiers.event_id,
        events.title AS event_title
       FROM bookings
       JOIN users ON users.id = bookings.user_id
       JOIN ticket_tiers ON ticket_tiers.id = bookings.tier_id
       JOIN events ON events.id = ticket_tiers.event_id
       WHERE events.owner_id = ?
       ORDER BY bookings.rowid DESC`
    ).all(ownerId).map((row) => {
      const { userId: _userId, ...booking } = rowToBooking(row);
      return {
        ...booking,
        attendeeEmail: row.attendee_email,
        tierName: row.tier_name,
        eventId: row.event_id,
        eventTitle: row.event_title,
      };
    });
  }

  async listExpiredPending(cutoff) {
    return this.database.prepare(
      'SELECT * FROM bookings WHERE status = ? AND created_at <= ? ORDER BY created_at, rowid'
    ).all('pending', cutoff).map(rowToBooking);
  }

  async compareAndSetBookingStatus(reference, expectedStatus, status, changes = {}) {
    const result = this.database.prepare(
      'UPDATE bookings SET status = ?, paid_at = CASE WHEN ? THEN ? ELSE paid_at END, cancelled_at = CASE WHEN ? THEN ? ELSE cancelled_at END, expired_at = CASE WHEN ? THEN ? ELSE expired_at END, refund_amount_cents = CASE WHEN ? THEN ? ELSE refund_amount_cents END WHERE reference = ? AND status = ?'
    ).run(
      status,
      Object.hasOwn(changes, 'paidAt') ? 1 : 0,
      changes.paidAt ?? null,
      Object.hasOwn(changes, 'cancelledAt') ? 1 : 0,
      changes.cancelledAt ?? null,
      Object.hasOwn(changes, 'expiredAt') ? 1 : 0,
      changes.expiredAt ?? null,
      Object.hasOwn(changes, 'refundAmountCents') ? 1 : 0,
      changes.refundAmountCents ?? 0,
      reference,
      expectedStatus,
    );
    return result.changes === 1;
  }

  async releaseSeats(tierId, quantity) {
    const result = this.database.prepare(
      'UPDATE ticket_tiers SET sold = sold - ? WHERE id = ? AND sold >= ?'
    ).run(quantity, tierId, quantity);
    return result.changes === 1;
  }

  async createWaitlistEntry(entry) {
    const active = this.database.prepare(
      "SELECT id FROM waitlist_entries WHERE user_id = ? AND tier_id = ? AND status IN ('waiting', 'offered')"
    ).get(entry.userId, entry.tierId);
    if (active) return null;
    const saved = { ...entry, id: entry.id ?? randomUUID() };
    this.ensureUser(saved.userId);
    this.database.prepare(
      'INSERT INTO waitlist_entries (id, user_id, tier_id, quantity, status, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(saved.id, saved.userId, saved.tierId, saved.quantity, 'waiting', saved.createdAt);
    return { ...saved, status: 'waiting' };
  }

  async getWaitlistEntry(id) {
    return rowToWaitlistEntry(this.database.prepare('SELECT * FROM waitlist_entries WHERE id = ?').get(id));
  }

  async listWaitlistOffers(userId) {
    return this.database.prepare(
      "SELECT waitlist_entries.*, ticket_tiers.name AS tier_name, events.title AS event_title FROM waitlist_entries JOIN ticket_tiers ON ticket_tiers.id = waitlist_entries.tier_id JOIN events ON events.id = ticket_tiers.event_id WHERE waitlist_entries.user_id = ? AND waitlist_entries.status = 'offered' ORDER BY waitlist_entries.offered_at"
    ).all(userId).map((row) => ({
      ...rowToWaitlistEntry(row),
      tierName: row.tier_name,
      eventTitle: row.event_title,
    }));
  }

  async listExpiredWaitlistOffers(now) {
    return this.database.prepare(
      "SELECT * FROM waitlist_entries WHERE status = 'offered' AND offer_expires_at <= ? ORDER BY offer_expires_at"
    ).all(now).map(rowToWaitlistEntry);
  }

  async compareAndSetWaitlistStatus(id, expectedStatus, status, changes = {}) {
    const result = this.database.prepare(
      'UPDATE waitlist_entries SET status = ?, offered_at = ?, offer_expires_at = ?, booking_reference = ? WHERE id = ? AND status = ?'
    ).run(status, changes.offeredAt ?? null, changes.offerExpiresAt ?? null, changes.bookingReference ?? null, id, expectedStatus);
    return result.changes === 1;
  }

  async offerNextWaitlistEntry(tierId, offeredAt, offerExpiresAt) {
    this.database.exec('BEGIN IMMEDIATE');
    try {
      const activeOffer = this.database.prepare(
        "SELECT id FROM waitlist_entries WHERE tier_id = ? AND status = 'offered'"
      ).get(tierId);
      if (activeOffer) {
        this.database.exec('COMMIT');
        return null;
      }
      const next = this.database.prepare(
        "SELECT * FROM waitlist_entries WHERE tier_id = ? AND status = 'waiting' ORDER BY created_at, rowid LIMIT 1"
      ).get(tierId);
      if (!next) {
        this.database.exec('COMMIT');
        return null;
      }
      const reservation = this.database.prepare(
        'UPDATE ticket_tiers SET sold = sold + ? WHERE id = ? AND sold + ? <= capacity'
      ).run(next.quantity, tierId, next.quantity);
      if (reservation.changes !== 1) {
        this.database.exec('COMMIT');
        return null;
      }
      this.database.prepare(
        "UPDATE waitlist_entries SET status = 'offered', offered_at = ?, offer_expires_at = ? WHERE id = ? AND status = 'waiting'"
      ).run(offeredAt, offerExpiresAt, next.id);
      this.database.exec('COMMIT');
      return rowToWaitlistEntry(this.database.prepare('SELECT * FROM waitlist_entries WHERE id = ?').get(next.id));
    } catch (error) {
      this.database.exec('ROLLBACK');
      throw error;
    }
  }

  async acceptWaitlistOffer(id, userId, booking, now) {
    this.database.exec('BEGIN IMMEDIATE');
    try {
      const offer = this.database.prepare(
        "UPDATE waitlist_entries SET status = 'accepted' WHERE id = ? AND user_id = ? AND status = 'offered' AND offer_expires_at > ?"
      ).run(id, userId, now);
      if (offer.changes !== 1) {
        this.database.exec('COMMIT');
        return false;
      }
      this.ensureUser(booking.userId);
      this.database.prepare(
        'INSERT INTO bookings (id, reference, user_id, tier_id, quantity, amount_cents, status, created_at, refund_amount_cents) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)'
      ).run(booking.id ?? randomUUID(), booking.reference, booking.userId, booking.tierId, booking.quantity, booking.amountCents, booking.status, booking.createdAt);
      this.database.prepare(
        'UPDATE waitlist_entries SET booking_reference = ? WHERE id = ?'
      ).run(booking.reference, id);
      this.database.exec('COMMIT');
      return true;
    } catch (error) {
      this.database.exec('ROLLBACK');
      throw error;
    }
  }


  async assignStaffToEvent(staffId, eventId) {
    const result = this.database.prepare(
      'INSERT OR IGNORE INTO staff_event_assignments (staff_id, event_id) VALUES (?, ?)'
    ).run(staffId, eventId);
    return result.changes === 1;
  }

  async isStaffAssignedToEvent(staffId, eventId) {
    return Boolean(this.database.prepare(
      'SELECT 1 FROM staff_event_assignments WHERE staff_id = ? AND event_id = ?'
    ).get(staffId, eventId));
  }

  async listStaffEvents(staffId) {
    return this.database.prepare(
      'SELECT events.* FROM events JOIN staff_event_assignments a ON a.event_id = events.id WHERE a.staff_id = ? ORDER BY events.starts_at'
    ).all(staffId).map(rowToEvent);
  }

  async checkInBooking(reference, eventId, checkedInAt) {
    // One conditional UPDATE is the concurrency guard: only one scan can change
    // checked_in_at from NULL while the booking is paid and belongs to this event.
    const result = this.database.prepare(`
      UPDATE bookings
      SET checked_in_at = ?
      WHERE reference = ?
        AND status = 'paid'
        AND checked_in_at IS NULL
        AND tier_id IN (SELECT id FROM ticket_tiers WHERE event_id = ?)
    `).run(checkedInAt, reference, eventId);
    return result.changes === 1;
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
