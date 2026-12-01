import { randomBytes, randomUUID } from 'node:crypto';

const REFERENCE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export function newId() {
  return randomUUID();
}

export function newReference(length = 8) {
  if (!Number.isInteger(length) || length < 4 || length > 32) {
    throw new RangeError('Reference length must be an integer from 4 to 32');
  }

  const bytes = randomBytes(length);
  return Array.from(bytes, (byte) => REFERENCE_ALPHABET[byte % REFERENCE_ALPHABET.length]).join('');
}
