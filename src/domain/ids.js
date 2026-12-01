import { randomBytes, randomUUID } from 'node:crypto';

const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export function newId() { return randomUUID(); }

export function newReference(length = 8) {
  if (!Number.isInteger(length) || length < 4 || length > 32) throw new RangeError('Reference length must be an integer from 4 to 32');
  return Array.from(randomBytes(length), (byte) => ALPHABET[byte % ALPHABET.length]).join('');
}
