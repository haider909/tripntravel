import { NextRequest, NextResponse } from 'next/server';
import { clientIp, rateLimit } from '@/lib/rate-limit';
import { PosterReaderError, readPoster } from '@/lib/poster-reader.server';
import { SITE, todayIso } from '@/lib/site';

export const maxDuration = 60;

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BASE64 = 7_000_000;

// Reads a package poster for the staff area. Only a signed-in staff member can use it, because each
// reading uses the shared Google key.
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
  if (!staff) return NextResponse.json({ ok: false, error: 'Staff only.' }, { status: 403 });

  const limit = rateLimit(`poster:${clientIp(req)}`, 20, 60_000);
  if (!limit.ok) {
    return NextResponse.json({ ok: false, error: 'Too many pictures at once. Wait a minute.' }, { status: 429 });
  }

  const body = (await req.json().catch(() => null)) as { image?: unknown; type?: unknown } | null;
  const image = typeof body?.image === 'string' ? body.image : '';
  const type = typeof body?.type === 'string' ? body.type : '';
  if (!image || image.length > MAX_BASE64 || !IMAGE_TYPES.includes(type) || !/^[A-Za-z0-9+/=]+$/.test(image)) {
    return NextResponse.json({ ok: false, error: 'Send a JPG, PNG or WebP picture.' }, { status: 400 });
  }

  try {
    const reading = await readPoster(image, type, todayIso());
    return NextResponse.json({ ok: true, reading });
  } catch (e) {
    if (e instanceof PosterReaderError) {
      return NextResponse.json({ ok: false, error: e.message }, { status: e.status });
    }
    return NextResponse.json({ ok: false, error: 'The poster reader failed.' }, { status: 500 });
  }
}
