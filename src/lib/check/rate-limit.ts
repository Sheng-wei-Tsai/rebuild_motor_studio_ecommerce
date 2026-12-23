type Options = { limit: number; windowMs: number; maxKeys: number };

/** Fixed-window limiter, per server instance. It only softens bursts; it is not a quota. */
export function createRateLimiter({ limit, windowMs, maxKeys }: Options) {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return (key: string, now = Date.now()): boolean => {
    const entry = hits.get(key);
    if (entry && entry.resetAt > now) return ++entry.count <= limit;
    hits.delete(key);
    if (hits.size >= maxKeys) hits.delete(hits.keys().next().value!);
    hits.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  };
}
