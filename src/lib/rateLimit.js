// In-memory, per-process fixed-window rate limiter. For a multi-instance
// deployment, replace this store with a shared store such as Redis.
export function createRateLimiter({ limit = 10, windowMs = 60_000, now = () => Date.now() } = {}) {
  if (!Number.isInteger(limit) || limit < 1) throw new TypeError('limit must be a positive integer');
  if (!Number.isInteger(windowMs) || windowMs < 1) throw new TypeError('windowMs must be a positive integer');

  const buckets = new Map();

  return function isAllowed(key) {
    const currentTime = now();
    const bucket = buckets.get(key);
    if (!bucket || currentTime - bucket.startedAt >= windowMs) {
      buckets.set(key, { startedAt: currentTime, count: 1 });
      return true;
    }
    if (bucket.count >= limit) return false;
    bucket.count += 1;
    return true;
  };
}
