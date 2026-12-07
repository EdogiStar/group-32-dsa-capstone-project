import { createHmac, timingSafeEqual } from 'node:crypto';

function signingSecret(secret) {
  const value = secret ?? process.env.TICKET_TOKEN_SECRET;
  if (typeof value !== 'string' || value.length < 32) {
    throw new Error('TICKET_TOKEN_SECRET must be set to at least 32 characters');
  }
  return value;
}

export function createTicketToken(bookingReference, { secret, now = Date.now() } = {}) {
  if (typeof bookingReference !== 'string' || !bookingReference.trim()) {
    throw new TypeError('A booking reference is required');
  }
  if (!Number.isSafeInteger(now) || now < 0) {
    throw new TypeError('now must be a non-negative integer timestamp');
  }

  // The QR payload deliberately contains no attendee name, email or other PII.
  const payload = Buffer.from(JSON.stringify({
    bookingReference,
    issuedAt: now,
  })).toString('base64url');

  const signature = createHmac('sha256', signingSecret(secret))
    .update(payload)
    .digest('base64url');

  return `${payload}.${signature}`;
}

export function verifyTicketToken(token, { secret } = {}) {
  try {
    if (typeof token !== 'string' || token.length > 2048) return null;
    const parts = token.split('.');
    if (parts.length !== 2 || !parts[0] || !parts[1]) return null;

    const [payloadPart, signaturePart] = parts;
    const expected = createHmac('sha256', signingSecret(secret))
      .update(payloadPart)
      .digest();
    const supplied = Buffer.from(signaturePart, 'base64url');

    if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
      return null;
    }

    const payload = JSON.parse(Buffer.from(payloadPart, 'base64url').toString('utf8'));
    if (
      typeof payload.bookingReference !== 'string' ||
      !payload.bookingReference ||
      !Number.isSafeInteger(payload.issuedAt) ||
      payload.issuedAt > Date.now() + 60_000
    ) return null;

    return payload;
  } catch {
    return null;
  }
}
