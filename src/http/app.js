import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Router } from './router.js';
import { createSqliteRepository } from '../repositories/sqlite.js';
import { createEventService } from '../services/eventService.js';
import { createBookingService } from '../services/bookingService.js';
import { createMockPaymentGateway } from '../lib/mockPaymentGateway.js';
import { DomainError } from '../domain/errors.js';
import { config } from '../config.js';
import { createAuthService } from '../services/authService.js';
import { registerAuthRoutes } from '../routes/auth.js';
import { requireRole, requireUser } from './guards.js';
import { createClock } from '../lib/clock.js';
import { createSeatService } from '../services/seatService.js';
import { createWaitlistService } from '../services/waitlistService.js';
import { registerWaitlistRoutes } from '../routes/waitlist.js';
import { createMaintenanceJob } from '../jobs/maintenance.js';
import { createTicketToken } from '../lib/ticketToken.js';
import { createRateLimiter } from '../lib/rateLimit.js';
import { applySecurityHeaders } from './securityHeaders.js';
import { createCheckinService } from '../services/checkinService.js';

const MIME_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
};

function sendJson(response, status, body) {
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(body));
}

function sendError(response, status, code, message) {
  sendJson(response, status, { error: { code, message } });
}

const STATUS_BY_ERROR = { VALIDATION: 400, BAD_JSON: 400, UNAUTHENTICATED: 401, UNAUTHORIZED: 401, EMAIL_TAKEN: 409, INVALID_CREDENTIALS: 401, FORBIDDEN: 403, NOT_FOUND: 404, PAYMENT_DECLINED: 402, REFUND_FAILED: 502, SOLD_OUT: 409, NOT_SOLD_OUT: 409, ALREADY_ON_WAITLIST: 409, OFFER_EXPIRED: 410, BOOKING_EXPIRED: 410, EVENT_STARTED: 409, INVALID_STATE: 409, INVALID_TRANSITION: 409, INVALID_TICKET: 400, BOOKING_NOT_ELIGIBLE: 409, WRONG_EVENT: 409, DUPLICATE_SCAN: 409, RATE_LIMITED: 429 };

const allowedCorsOrigins = new Set([
  'https://ticketly-nu.vercel.app',
  ...(process.env.FRONTEND_ORIGIN ? [process.env.FRONTEND_ORIGIN.replace(/\/$/, '')] : []),
]);

function applyCorsHeaders(request, response) {
  const origin = request.headers?.origin?.replace(/\/$/, '');
  if (!origin || !allowedCorsOrigins.has(origin)) return false;
  response.setHeader('access-control-allow-origin', origin);
  response.setHeader('vary', 'Origin');
  response.setHeader('access-control-allow-methods', 'GET, POST, OPTIONS');
  response.setHeader('access-control-allow-headers', 'Authorization, Content-Type');
  return true;
}

async function readJson(request) {
  if (request.method === 'GET' || request.method === 'HEAD') return;
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  if (!chunks.length) return;
  try {
    request.body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    const error = new Error('Request body must contain valid JSON');
    error.code = 'BAD_JSON';
    throw error;
  }
}

function safePublicPath(publicDir, pathname) {
  const relative = pathname === '/' ? 'index.html' : pathname.slice(1);
  const resolved = path.resolve(publicDir, relative);
  const relativeToPublic = path.relative(publicDir, resolved);
  if (relativeToPublic.startsWith('..') || path.isAbsolute(relativeToPublic)) return null;
  return resolved;
}

export function createApp({ publicDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public'), repository = createSqliteRepository(config.databasePath), paymentGateway = createMockPaymentGateway(), clock = createClock(), holdTimeMs, offerTimeMs } = {}) {
  const router = new Router();
  const events = createEventService(repository);
  const waitlist = createWaitlistService(repository, { clock, offerTimeMs });
  const seats = createSeatService(repository, waitlist.offerFreedSeats);
  const bookings = createBookingService(repository, paymentGateway, { clock, seatService: seats, holdTimeMs });
  const maintenance = createMaintenanceJob({ bookingService: bookings, waitlistService: waitlist, clock, holdTimeMs });
  const checkin = createCheckinService(repository, { clock: () => {
    const value = clock.now();
    return value instanceof Date ? value : new Date(value);
  } });
  const loginLimiter = createRateLimiter({ limit: 10, windowMs: 60_000 });
  const checkinLimiter = createRateLimiter({ limit: 15, windowMs: 60_000 });
  const auth = createAuthService(repository);
  registerAuthRoutes(router, auth);
  router.get('/health', (_request, response) => sendJson(response, 200, { status: 'ok' }));
  router.post('/api/events', async (request, response) => {
    const user = requireRole(request, 'organizer');
    sendJson(response, 201, await events.createEvent(request.body ?? {}, user.id));
  });
  router.post('/api/events/:id/tiers', async (request, response) => {
    const user = requireRole(request, 'organizer');
    sendJson(response, 201, await events.addTier(request.params.id, request.body ?? {}, user.id));
  });
  router.post('/api/events/:id/publish', async (request, response) => {
    const user = requireRole(request, 'organizer');
    sendJson(response, 200, await events.publish(request.params.id, user.id));
  });
  router.get('/api/organizer/events', async (request, response) => {
    const user = requireRole(request, 'organizer');
    sendJson(response, 200, await events.listOrganizerEvents(user.id));
  });
  router.get('/api/organizer/bookings', async (request, response) => {
    const user = requireRole(request, 'organizer');
    sendJson(response, 200, await repository.listBookingsForOwner(user.id));
  });
  router.get('/api/users', async (request, response) => {
    requireRole(request, 'organizer');
    const query = new URL(request.url, 'http://localhost').searchParams;
    if ((query.get('role') ?? 'staff') !== 'staff') {
      throw new DomainError('VALIDATION', 'Only staff users can be listed');
    }
    sendJson(response, 200, await repository.listUsersByRole('staff'));
  });
  router.get('/api/events/:id', async (request, response) => sendJson(response, 200, await events.getEvent(request.params.id)));
  router.get('/api/events', async (request, response) => {
    const query = new URL(request.url, 'http://localhost').searchParams;
    const criteria = Object.fromEntries(['q', 'city', 'from', 'to', 'maxPriceCents'].map((key) => [key, query.get(key) ?? undefined]));
    criteria.onlyAvailable = query.get('onlyAvailable') === 'true';
    sendJson(response, 200, await events.search(criteria, query.get('sortBy') ?? query.get('sort') ?? 'date'));
  });
  router.get('/api/bookings', async (request, response) => {
    const user = requireRole(request, 'attendee');
    const ownedBookings = await bookings.listBookings(user.id);
    const result = ownedBookings.map((booking) => ({
      ...booking,
      ...(booking.status === 'paid' && !booking.checkedInAt
        ? { ticketToken: createTicketToken(booking.reference) }
        : {}),
    }));
    sendJson(response, 200, result);
  });
  router.get('/api/bookings/:reference', async (request, response) => {
    const user = requireRole(request, 'attendee');
    sendJson(response, 200, await bookings.getBooking(user.id, request.params.reference));
  });
  router.get('/api/bookings/:reference/refund-preview', async (request, response) => {
    const user = requireRole(request, 'attendee');
    sendJson(response, 200, await bookings.refundPreview(user.id, request.params.reference));
  });
  router.post('/api/bookings', async (request, response) => {
    const user = requireRole(request, 'attendee');
    sendJson(response, 201, await bookings.book(user.id, request.body ?? {}));
  });
  router.post('/api/bookings/:reference/pay', async (request, response) => {
    const user = requireRole(request, 'attendee');
    sendJson(response, 200, await bookings.pay(user.id, request.params.reference, request.body ?? {}));
  });
  router.post('/api/bookings/:reference/cancel', async (request, response) => {
    const user = requireRole(request, 'attendee');
    sendJson(response, 200, await bookings.cancel(user.id, request.params.reference));
  });
  registerWaitlistRoutes(router, waitlist);

  router.post('/api/events/:id/staff/:staffId', async (request, response) => {
    const organizer = requireRole(request, 'organizer');
    const event = await repository.getEvent(request.params.id);
    if (!event || event.ownerId !== organizer.id) {
      throw new DomainError('NOT_FOUND', 'Event not found');
    }
    const staff = await repository.getUser(request.params.staffId);
    if (!staff || staff.role !== 'staff') {
      throw new DomainError('VALIDATION', 'The selected user is not a staff account');
    }
    await repository.assignStaffToEvent(staff.id, event.id);
    sendJson(response, 200, { assigned: true, staffId: staff.id, eventId: event.id });
  });

  router.get('/api/staff/events', async (request, response) => {
    const staff = requireRole(request, 'staff');
    sendJson(response, 200, await repository.listStaffEvents(staff.id));
  });

  router.post('/api/checkin', async (request, response) => {
    const staff = requireRole(request, 'staff');
    const result = await checkin.checkIn({
      token: request.body?.token,
      eventId: request.body?.eventId,
      staffId: staff.id,
    });
    sendJson(response, 200, result);
  });

  const app = async function app(request, response) {
    applySecurityHeaders(response);
    const corsAllowed = applyCorsHeaders(request, response);
    if (request.method === 'OPTIONS') {
      response.writeHead(corsAllowed ? 204 : 403);
      response.end();
      return;
    }
    try {
      const pathname = new URL(request.url, 'http://localhost').pathname;
      const ip = request.socket?.remoteAddress ?? 'unknown';
      if ((pathname === '/api/auth/login' || pathname === '/api/auth/signup') && !loginLimiter(ip)) {
        sendError(response, 429, 'RATE_LIMITED', 'Too many login or signup attempts. Try again shortly.');
        return;
      }
      if (pathname === '/api/checkin' && !checkinLimiter(ip)) {
        sendError(response, 429, 'RATE_LIMITED', 'Too many check-in attempts. Try again shortly.');
        return;
      }
      await readJson(request);
      if (await router.handle(request, response)) return;

      if (pathname.startsWith('/api/')) {
        sendError(response, 404, 'NOT_FOUND', 'Route not found');
        return;
      }
      const filePath = safePublicPath(path.resolve(publicDir), decodeURIComponent(pathname));
      if (!filePath) {
        sendError(response, 404, 'NOT_FOUND', 'File not found');
        return;
      }
      try {
        const fileStats = await stat(filePath);
        if (!fileStats.isFile()) throw new Error('Not a file');
        const content = await readFile(filePath);
        response.writeHead(200, { 'content-type': MIME_TYPES[path.extname(filePath)] ?? 'application/octet-stream' });
        response.end(content);
      } catch {
        sendError(response, 404, 'NOT_FOUND', 'File not found');
      }
    } catch (error) {
      if (response.headersSent) {
        response.destroy();
        return;
      }
      if (error instanceof DomainError || error.code === 'BAD_JSON') {
        sendError(response, STATUS_BY_ERROR[error.code] ?? 400, error.code, error.message);
      } else sendError(response, 500, 'INTERNAL_ERROR', 'Internal server error');
    }
  };
  app.runMaintenance = () => maintenance.run();
  return app;
}
