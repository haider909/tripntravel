import type { NextRequest } from 'next/server';

/** Where an email link sends the person back to. Only this site is allowed, so a link cannot point elsewhere. */
export function safeRedirect(req: NextRequest): string {
  const site = (process.env.SITE_URL || req.nextUrl.origin).replace(/\/$/, '');
  const asked = req.nextUrl.searchParams.get('redirect_to') || '';
  try {
    const u = new URL(asked);
    if (u.origin === new URL(site).origin) return `${u.origin}${u.pathname}${u.search}`;
  } catch {
    // not a full address: use the default below
  }
  return `${site}/account/`;
}
