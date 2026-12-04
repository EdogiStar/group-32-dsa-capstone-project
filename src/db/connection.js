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
  return database;
}

export async function closeDatabase(database) {
  if (database) database.close();
}
