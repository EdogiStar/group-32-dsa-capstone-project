import { DomainError } from '../domain/errors.js';

export function createSeatService(repository, onSeatsFreed = async () => {}) {
  return {
    async release(tierId, quantity) {
      const released = await repository.releaseSeats(tierId, quantity);
      if (!released) throw new DomainError('INVALID_STATE', 'Seat inventory could not be released');
      return onSeatsFreed(tierId);
    },
  };
}
