import type { NextRequest } from 'next/server';
import { getAuthFromRequest } from '@/lib/local-auth';
import { IS_LOCAL_MODE, SITE } from '@/lib/site';

/** True only when the request carries the sign-in of a staff member (checked by the database itself). */
export async function isStaffRequest(req: NextRequest): Promise<boolean> {
  if (IS_LOCAL_MODE) return getAuthFromRequest(req)?.isAdmin === true;
  return fetch(`${SITE.supabaseUrl}/rest/v1/rpc/is_admin`, {
    method: 'POST',
    headers: {
      apikey: SITE.supabaseKey,
      Authorization: req.headers.get('authorization') || '',
      'Content-Type': 'application/json',
    },
    body: '{}',
    cache: 'no-store',
  })
    .then(async (res) => res.ok && (await res.json()) === true)
    .catch(() => false);
}
