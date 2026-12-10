import { revalidatePath } from 'next/cache';
import { NextRequest, NextResponse } from 'next/server';
import { SITE } from '@/lib/site';

// The public pages are saved copies. After staff change a review, this makes them rebuild
// on the next visit. Only a signed-in staff member can ask for it.
export async function POST(req: NextRequest) {
  const staff = await fetch(`${SITE.supabaseUrl}/rest/v1/rpc/is_admin`, {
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
  if (!staff) return NextResponse.json({ ok: false }, { status: 403 });

  revalidatePath('/');
  revalidatePath('/packages/[id]', 'page');
  return NextResponse.json({ ok: true });
}
