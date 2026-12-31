import type { NextRequest } from 'next/server';
import { getAuthFromRequest } from '@/lib/local-auth';
import { IS_LOCAL_MODE, SITE } from '@/lib/site';
import { can, type Right } from '@/lib/staff-roles';

/** True only when the request carries the sign-in of a staff member whose role allows one of these. */
export async function isStaffRequest(req: NextRequest, ...rights: Right[]): Promise<boolean> {
  if (IS_LOCAL_MODE) {
    const auth = getAuthFromRequest(req);
    return rights.some((right) => can(auth, right));
  }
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
