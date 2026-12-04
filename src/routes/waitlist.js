import { requireRole } from '../http/guards.js';

function sendJson(response, status, body) {
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(body));
}

export function registerWaitlistRoutes(router, waitlist) {
  router.post('/api/waitlist', async (request, response) => {
    const user = requireRole(request, 'attendee');
    sendJson(response, 201, await waitlist.join(user.id, request.body ?? {}));
  });

  // Get available offers for a user
  router.get('/api/waitlist/offers', async (request, response) => {
    const user = requireRole(request, 'attendee');
    sendJson(response, 200, await waitlist.offersForUser(user.id));
  });

  // Accept an offer for a user
  router.post('/api/waitlist/:id/accept', async (request, response) => {
    const user = requireRole(request, 'attendee');
    sendJson(response, 201, await waitlist.accept(user.id, request.params.id));
  });
}
