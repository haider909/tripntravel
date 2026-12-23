import { NextRequest, NextResponse } from 'next/server';
import { stopNewsletter } from '@/lib/newsletter.server';
import { IS_LOCAL_MODE, SITE } from '@/lib/site';

/**
 * The address behind the "Unsubscribe" button that Gmail and others show at the top of a newsletter.
 * They send a POST (one click, RFC 8058). A person who opens the address gets the normal unsubscribe page.
 */
export async function POST(req: NextRequest) {
  if (!IS_LOCAL_MODE) return NextResponse.json({ message: 'Not found' }, { status: 404 });
  const token = req.nextUrl.searchParams.get('u') || '';
  if (token) stopNewsletter(token);
  // The answer never says whether the link was known.
  return new NextResponse(null, { status: 200 });
}

export async function GET(req: NextRequest) {
  const site = (process.env.SITE_URL || SITE.url).replace(/\/$/, '');
  return NextResponse.redirect(`${site}/newsletter/?u=${encodeURIComponent(req.nextUrl.searchParams.get('u') || '')}`);
}
