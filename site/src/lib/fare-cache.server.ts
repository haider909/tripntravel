// Flight prices already looked up, kept in the database so every server copy shares them and the
// monthly search allowance lasts. Server only. Without the service key it simply does nothing,
// and the in-memory cache in the flight route still works.
import type { Fare } from './flights';
import { IS_LOCAL_MODE, SITE } from './site';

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

// Hotel results are kept in the same table; their search text starts differently.
export async function savedFares<T = Fare>(search: string, maxAgeMs: number): Promise<T[] | null> {
  if (!key()) return null;
  try {
    const res = await call(`fare_cache?select=fares&search=eq.${encodeURIComponent(search)}&fetched_at=gte.${since(maxAgeMs)}`);
    const rows = res.ok ? ((await res.json()) as Array<{ fares: T[] }>) : [];
    return rows[0]?.fares ?? null;
  } catch {
    return null;
  }
}

/** How many new searches every server together has made in the last hour. 0 when unknown. */
export async function searchesThisHour(): Promise<number> {
  if (!key()) return 0;
  try {
    const res = await call(`fare_cache?select=search&fetched_at=gte.${since(3600_000)}`, {
      method: 'HEAD',
      headers: { Prefer: 'count=exact' },
    });
    return Number(res.headers.get('content-range')?.split('/')[1]) || 0;
  } catch {
    return 0;
  }
}

export async function saveFares(search: string, fares: unknown[]): Promise<void> {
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
