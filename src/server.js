import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { createApp } from './http/app.js';
import { config } from './config.js';
import dotenv from 'dotenv';

dotenv.config();

export function buildServer(options) {
  return createServer(createApp(options));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  buildServer().listen(config.port, () => {
    console.log(`Event ticketing server listening on port ${config.port}`);
  });
}
