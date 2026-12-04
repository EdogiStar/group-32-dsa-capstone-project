import { randomUUID } from 'node:crypto';
import { DomainError } from '../domain/errors.js';
import { hashPassword, verifyPassword } from '../lib/password.js';
import { signToken } from '../lib/token.js';

const ROLES = new Set(['attendee', 'organizer', 'staff']);

function publicUser(user) {
  return { id: user.id, email: user.email, role: user.role };
}

export function createAuthService(repository) {
  return {
    async signup(input = {}) {
      const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
      const password = input.password;
      const role = input.role ?? 'attendee';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
        || typeof password !== 'string' || password.length < 8
        || !ROLES.has(role)) {
        throw new DomainError('VALIDATION', 'Provide a valid email, a password of at least 8 characters, and a valid role');
      }
      if (await repository.getUserByEmail(email)) throw new DomainError('EMAIL_TAKEN', 'Email is already registered');
      const user = await repository.createUser({
        id: randomUUID(),
        email,
        role,
        passwordHash: await hashPassword(password),
      });
      if (!user) throw new DomainError('EMAIL_TAKEN', 'Email is already registered');
      return { user: publicUser(user), token: signToken(user) };
    },
    async login(input = {}) {
      const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
      const user = await repository.getUserByEmail(email);
      const validPassword = await verifyPassword(input.password, user?.passwordHash);
      if (!user || !validPassword) {
        throw new DomainError('INVALID_CREDENTIALS', 'Email or password is incorrect');
      }
      return { user: publicUser(user), token: signToken(user) };
    },
    async getUser(userId) {
      const user = await repository.getUser(userId);
      if (!user) throw new DomainError('UNAUTHENTICATED', 'A valid bearer token is required');
      return publicUser(user);
    },
  };
}
