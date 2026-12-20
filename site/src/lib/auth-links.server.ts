import type { NextRequest } from 'next/server';
import { SITE } from './site';

/** Where an email link sends the person back to. Only this site is allowed, so a link cannot point elsewhere. */
export function safeRedirect(req: NextRequest): string {
  // Behind the web server the request says "localhost", so a live site uses its own public address.
  const site = (process.env.SITE_URL || (process.env.NODE_ENV === 'production' ? SITE.url : req.nextUrl.origin)).replace(/\/$/, '');
  const asked = req.nextUrl.searchParams.get('redirect_to') || '';
  try {
    const u = new URL(asked);
    if (u.origin === new URL(site).origin) return `${u.origin}${u.pathname}${u.search}`;
  } catch {
    // not a full address: use the default below
  }
  return `${site}/account/`;
}
