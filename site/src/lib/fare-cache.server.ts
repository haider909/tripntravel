// Flight prices already looked up, kept in the database so every server copy shares them and the
// monthly search allowance lasts. Server only. Without the service key it simply does nothing,
// and the in-memory cache in the flight route still works.
import type { Fare } from './flights';
import { IS_LOCAL_MODE, SITE } from './site';

// Own-server mode keeps the saved prices in the site's own database file.
async function localDb() {
  return (await import('./local-db')).getLocalDb();
}

const key = () => (IS_LOCAL_MODE ? '' : process.env.SUPABASE_SERVICE_ROLE_KEY || '');

function call(path: string, init: RequestInit = {}) {
  return fetch(`${SITE.supabaseUrl}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: key(),
      Authorization: `Bearer ${key()}`,
      'Content-Type': 'application/json',
      ...(init.headers as Record<string, string> | undefined),
    },
    cache: 'no-store',
    signal: AbortSignal.timeout(4000),
  });
}

const since = (ms: number) => new Date(Date.now() - ms).toISOString();

export async function savedFares(search: string, maxAgeMs: number): Promise<Fare[] | null> {
  if (IS_LOCAL_MODE) {
    try {
      const row = (await localDb()).prepare('SELECT value FROM fare_cache WHERE key = ? AND updated_at >= ?').get(search, since(maxAgeMs)) as { value: string } | undefined;
      return row ? (JSON.parse(row.value) as Fare[]) : null;
    } catch {
      return null;
    }
  }
  if (!key()) return null;
  try {
    const res = await call(`fare_cache?select=fares&search=eq.${encodeURIComponent(search)}&fetched_at=gte.${since(maxAgeMs)}`);
    const rows = res.ok ? ((await res.json()) as Array<{ fares: Fare[] }>) : [];
    return rows[0]?.fares ?? null;
  } catch {
    return null;
  }
}

/** How many new searches every server together has made in the last `ms` (up to a day). 0 when unknown. */
export async function searchesInLast(ms: number): Promise<number> {
  if (IS_LOCAL_MODE) {
    try {
      return ((await localDb()).prepare('SELECT COUNT(*) AS n FROM flight_searches WHERE at >= ?').get(since(ms)) as { n: number }).n;
    } catch {
      return 0;
    }
  }
  if (!key()) return 0;
  try {
    const res = await call(`fare_cache?select=search&fetched_at=gte.${since(ms)}`, {
      method: 'HEAD',
      headers: { Prefer: 'count=exact' },
    });
    return Number(res.headers.get('content-range')?.split('/')[1]) || 0;
  } catch {
    return 0;
  }
}

/** Counts a paid search before it is made, whatever it answers (own-server mode). */
export async function countSearch(): Promise<void> {
  if (!IS_LOCAL_MODE) return;
  try {
    const db = await localDb();
    db.prepare('INSERT INTO flight_searches (at) VALUES (?)').run(new Date().toISOString());
    db.prepare('DELETE FROM flight_searches WHERE at < ?').run(since(48 * 3600_000));
  } catch {
    // Only the in-memory limit counts then.
  }
}

export async function saveFares(search: string, fares: Fare[]): Promise<void> {
  if (IS_LOCAL_MODE) {
    try {
      const db = await localDb();
      db.prepare('INSERT INTO fare_cache (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at').run(search, JSON.stringify(fares), new Date().toISOString());
      db.prepare('DELETE FROM fare_cache WHERE updated_at < ?').run(since(24 * 3600_000));
    } catch {
      // The visitor still gets their prices; they are only not shared.
    }
    return;
  }
  if (!key()) return;
  try {
    await call('fare_cache?on_conflict=search', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({ search, fares, fetched_at: new Date().toISOString() }),
    });
    // Old prices are no use to anyone.
    await call(`fare_cache?fetched_at=lt.${since(24 * 3600_000)}`, { method: 'DELETE' });
  } catch {
    // The visitor still gets their prices; they are only not shared.
  }
}
