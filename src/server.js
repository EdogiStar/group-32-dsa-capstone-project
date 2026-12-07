import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { createApp } from './http/app.js';

import dotenv from 'dotenv';
import { config } from './config.js';


dotenv.config();

export function buildServer(options) {
  const app = createApp(options);
  const server = createServer(app);
  server.runMaintenance = app.runMaintenance;
  return server;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const server = buildServer();
  server.listen(config.port, () => {
    console.log(`Event ticketing server listening on port ${config.port}`);
  });
  const maintenanceTimer = setInterval(() => {
    server.runMaintenance().catch((error) => {
      console.error('Maintenance job failed:', error.message);
    });
  }, 60 * 1000);
  server.on('close', () => clearInterval(maintenanceTimer));
}
