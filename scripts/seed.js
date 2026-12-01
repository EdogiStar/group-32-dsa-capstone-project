import path from 'node:path';
import { createSqliteRepository } from '../src/repositories/sqlite.js';
import { closeDatabase } from '../src/db/connection.js';

const databasePath = process.env.DATABASE_PATH ?? path.resolve('data/ticketing.db'); // Resolve the database path
const repository = await createSqliteRepository(databasePath); // Create the repository instance

// Seed the database with initial data if there are no events
if ((await repository.listEvents()).length === 0) { // Check if there are no events in the database
  const organizer = 'seed-organizer';
  repository.ensureUser(organizer);

  const events = [
    { id: 'seed-event-lagos', title: 'Lagos Tech Meetup', city: 'Lagos', venue: 'Landmark Hall', startsAt: '2026-12-05T17:00:00Z', status: 'published' },
    { id: 'seed-event-abuja', title: 'Abuja Design Conference', city: 'Abuja', venue: 'Centenary Park', startsAt: '2026-12-12T10:00:00Z', status: 'published' },
  ];

  
  for (const event of events) {
    await repository.createEvent(event); // Create each event in the database
  }

  // Seed tiers for each event
  await repository.createTier({ id: 'seed-tier-lagos', eventId: 'seed-event-lagos', name: 'General', priceCents: 500000, capacity: 100, sold: 0 }); 
  await repository.createTier({ id: 'seed-tier-abuja', eventId: 'seed-event-abuja', name: 'Conference', priceCents: 750000, capacity: 80, sold: 0 });
  console.log(`Seeded database at ${databasePath}`);
} else {
  console.log(`Database already has events; left unchanged: ${databasePath}`); 
}

await closeDatabase(repository.database); // Close the database connection after seeding
