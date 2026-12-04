import { createHmac, timingSafeEqual } from 'node:crypto';
import { DomainError } from '../domain/errors.js';

const TOKEN_LIFETIME_SECONDS = 60 * 60;

function tokenError() {
  return new DomainError('UNAUTHENTICATED', 'A valid bearer token is required');
}

function getSecret(secret) {
  const value = secret ?? process.env.AUTH_TOKEN_SECRET;
  if (typeof value !== 'string' || value.length < 32) {
    throw new Error('AUTH_TOKEN_SECRET must be set to at least 32 characters');
  }
  return value;
}

function encode(value) {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

function signature(input, secret) {
  return createHmac('sha256', secret).update(input).digest();
}

export function signToken(user, { secret, now = Date.now(), expiresIn = TOKEN_LIFETIME_SECONDS } = {}) {
  const key = getSecret(secret);
  const issuedAt = Math.floor(now / 1000);
  const header = encode({ alg: 'HS256', typ: 'JWT' });
  const payload = encode({
    sub: user.id,
    role: user.role,
    iat: issuedAt,
    exp: issuedAt + expiresIn,
  });
  const input = `${header}.${payload}`;
  return `${input}.${signature(input, key).toString('base64url')}`;
}

export function verifyToken(token, { secret, now = Date.now() } = {}) {
  try {
    const key = getSecret(secret);
    if (typeof token !== 'string') throw tokenError();
    const parts = token.split('.');
    if (parts.length !== 3 || parts.some((part) => !part)) throw tokenError();

    const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    if (header.alg !== 'HS256') throw tokenError();

    const input = `${parts[0]}.${parts[1]}`;
    const suppliedSignature = Buffer.from(parts[2], 'base64url');
    const expectedSignature = signature(input, key);
    if (suppliedSignature.length !== expectedSignature.length
      || !timingSafeEqual(suppliedSignature, expectedSignature)) throw tokenError();

    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    const nowSeconds = Math.floor(now / 1000);
    if (typeof payload.sub !== 'string' || !payload.sub
      || !['attendee', 'organizer', 'staff'].includes(payload.role)
      || !Number.isInteger(payload.exp) || payload.exp <= nowSeconds
      || !Number.isInteger(payload.iat) || payload.iat > nowSeconds) throw tokenError();
    return { id: payload.sub, role: payload.role };
  } catch (error) {
    if (error instanceof DomainError) throw error;
    if (error.message === 'AUTH_TOKEN_SECRET must be set to at least 32 characters') throw error;
    throw tokenError();
  }
}
