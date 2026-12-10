// Small in-memory sliding-window limiter for the local backend (one Node process).
// Cloud mode uses Supabase's own auth rate limits; this only protects /api/local.

const hitsByKey = new Map<string, number[]>();
const MAX_KEYS = 5000;

export interface LimitResult {
  ok: boolean;
  /** Seconds until another attempt is allowed (0 when ok). */
  retryAfter: number;
}

export function rateLimit(key: string, max: number, windowMs: number): LimitResult {
  const now = Date.now();
  const hits = (hitsByKey.get(key) || []).filter((t) => now - t < windowMs);

  if (hits.length >= max) {
    hitsByKey.set(key, hits);
    return { ok: false, retryAfter: Math.max(1, Math.ceil((windowMs - (now - hits[0])) / 1000)) };
  }

  hits.push(now);
  hitsByKey.set(key, hits);

  if (hitsByKey.size > MAX_KEYS) {
    for (const [k, list] of hitsByKey) {
      if (!list.some((t) => now - t < windowMs)) hitsByKey.delete(k);
      if (hitsByKey.size <= MAX_KEYS / 2) break;
    }
  }
  return { ok: true, retryAfter: 0 };
}

export function resetRateLimit(key: string): void {
  hitsByKey.delete(key);
}

/** Best guess at the caller's address. Behind a proxy this relies on it setting x-forwarded-for. */
export function clientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for');
  // The last entry is the one our own proxy added. Earlier ones can be typed in by the caller.
  if (forwarded) return forwarded.split(',').pop()?.trim() || 'unknown';
  return req.headers.get('x-real-ip') || 'local';
}
