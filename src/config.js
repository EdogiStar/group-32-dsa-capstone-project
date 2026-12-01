const configuredPort = Number.parseInt(process.env.PORT ?? '3000', 10);

export const config = Object.freeze({
  port: Number.isInteger(configuredPort) && configuredPort >= 0 && configuredPort <= 65535
    ? configuredPort
    : 3000,
  databasePath: process.env.DATABASE_PATH ?? 'data/ticketing.db',
});
