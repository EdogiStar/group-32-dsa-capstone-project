import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const SCHEMA_PATH = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'schema.sql');

export function openDatabase(databasePath) {
  const resolved = path.resolve(databasePath);
  mkdirSync(path.dirname(resolved), { recursive: true });
  const database = new DatabaseSync(resolved);
  database.exec('PRAGMA foreign_keys = ON');
  database.exec('PRAGMA journal_mode = WAL');
  database.exec(readFileSync(SCHEMA_PATH, 'utf8'));
  const userColumns = database.prepare('PRAGMA table_info(users)').all().map((column) => column.name);
  if (!userColumns.includes('password_hash')) database.exec('ALTER TABLE users ADD COLUMN password_hash TEXT');
  const eventColumns = database.prepare('PRAGMA table_info(events)').all().map((column) => column.name);
  if (!eventColumns.includes('owner_id')) database.exec('ALTER TABLE events ADD COLUMN owner_id TEXT');
  const bookingColumns = database.prepare('PRAGMA table_info(bookings)').all().map((column) => column.name);
  if (!bookingColumns.includes('created_at')) database.exec('ALTER TABLE bookings ADD COLUMN created_at TEXT');
  if (!bookingColumns.includes('expired_at')) database.exec('ALTER TABLE bookings ADD COLUMN expired_at TEXT');
  if (!bookingColumns.includes('refund_amount_cents')) database.exec('ALTER TABLE bookings ADD COLUMN refund_amount_cents INTEGER NOT NULL DEFAULT 0');
  if (!bookingColumns.includes('checked_in_at')) database.exec('ALTER TABLE bookings ADD COLUMN checked_in_at TEXT');
  database.exec(`CREATE TABLE IF NOT EXISTS staff_event_assignments (
    staff_id TEXT NOT NULL,
    event_id TEXT NOT NULL,
    assigned_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (staff_id, event_id),
    FOREIGN KEY (staff_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
  )`);
  database.exec("UPDATE bookings SET created_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE created_at IS NULL");
  return database;
}

export async function closeDatabase(database) {
  if (database) database.close();
}
