import { NextRequest, NextResponse } from 'next/server';
import { clientIp, rateLimit } from '@/lib/rate-limit';
import { fetchPosterImage, ImageLinkError } from '@/lib/safe-image-fetch.server';
import { isStaffRequest } from '@/lib/staff.server';

export const maxDuration = 30;

// Downloads a poster picture from a web link for the staff area, so staff can paste a link instead of
// saving the picture first. Staff only; the link is checked so it cannot reach private networks.
export async function POST(req: NextRequest) {
  if (!(await isStaffRequest(req))) return NextResponse.json({ ok: false, error: 'Staff only.' }, { status: 403 });

  const limit = rateLimit(`poster-link:${clientIp(req)}`, 30, 60_000);
  if (!limit.ok) return NextResponse.json({ ok: false, error: 'Too many links at once. Wait a minute.' }, { status: 429 });

  const body = (await req.json().catch(() => null)) as { url?: unknown } | null;
  const url = typeof body?.url === 'string' ? body.url : '';
  if (!url || url.length > 2000) {
    return NextResponse.json({ ok: false, error: 'Paste a link to a picture.' }, { status: 400 });
  }

  try {
    const { bytes, type } = await fetchPosterImage(url);
    return new NextResponse(Buffer.from(bytes), {
      headers: { 'Content-Type': type, 'Cache-Control': 'no-store' },
    });
  } catch (e) {
    if (e instanceof ImageLinkError) return NextResponse.json({ ok: false, error: e.message }, { status: 400 });
    return NextResponse.json({ ok: false, error: 'The picture could not be downloaded from that link.' }, { status: 502 });
  }
}
