import { requireUser } from '../http/guards.js';

export function registerAuthRoutes(router, auth) {
  router.post('/api/auth/signup', async (request, response) => {
    const result = await auth.signup(request.body ?? {});
    response.writeHead(201, { 'content-type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify(result));
  });
  router.post('/api/auth/login', async (request, response) => {
    const result = await auth.login(request.body ?? {});
    response.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify(result));
  });
  router.get('/api/auth/me', async (request, response) => {
    requireUser(request);
    const user = await auth.getUser(request.user.id);
    response.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify({ user }));
  });
}
