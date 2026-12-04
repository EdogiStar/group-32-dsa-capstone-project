import { DomainError } from '../domain/errors.js';
import { verifyToken } from '../lib/token.js';

export function requireUser(request) {
  const authorization = request.headers.authorization;
  const match = typeof authorization === 'string' ? /^Bearer ([^\s]+)$/i.exec(authorization) : null;
  if (!match) throw new DomainError('UNAUTHENTICATED', 'A valid bearer token is required');
  request.user = verifyToken(match[1]);
  return request.user;
}

export function requireRole(request, ...roles) {
  const user = request.user ?? requireUser(request);
  if (!roles.includes(user.role)) throw new DomainError('FORBIDDEN', 'You do not have permission to perform this action');
  return user;
}
