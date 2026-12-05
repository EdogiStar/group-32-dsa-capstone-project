export function createClock() {
  return {
    now() {
      return new Date();
    },
  };
}
