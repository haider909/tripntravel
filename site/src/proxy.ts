import { NextRequest, NextResponse } from 'next/server';
import { inMaintenance } from '@/lib/maintenance.server';
import { DEFAULT_PHONE, IS_LOCAL_MODE, SITE } from '@/lib/site';

const closedPage = () => `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Back soon | ${SITE.name}</title>
<style>
:root{color-scheme:light dark}
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#F4F4F0;color:#161616;font:17px/1.6 Verdana,sans-serif}
main{max-width:460px;padding:32px 24px;text-align:center}
img{width:220px;height:auto}.dark{display:none}
h1{font-size:28px;line-height:1.25;margin:28px 0 8px}
p{margin:0 0 24px}
a{display:block;margin:12px 0 0;padding:13px 20px;border-radius:10px;border:1px solid currentColor;color:inherit;font-weight:700;text-decoration:none}
a.y{background:#F5D000;border-color:#F5D000;color:#161616}
@media (prefers-color-scheme:dark){body{background:#12130F;color:#F4F4F0}.light{display:none}.dark{display:inline}}
</style></head><body><main>
<img class="light" src="/img/logo.webp" alt="${SITE.name}"><img class="dark" src="/img/logo-dark.webp" alt="${SITE.name}">
<h1>We will be back soon</h1>
<p>We are updating our website. Your bookings are safe. Need something now? Message or call us.</p>
<a class="y" href="https://wa.me/${DEFAULT_PHONE.replace(/\D/g, '')}">WhatsApp ${DEFAULT_PHONE}</a>
<a href="tel:+${SITE.callDigits}">Call ${SITE.callPhone}</a>
</main></body></html>`;

export function proxy(req: NextRequest) {
  const at = req.nextUrl.pathname;
  // The local test backend (a demo database with a demo staff login) must never answer on a live site.
  if (!IS_LOCAL_MODE) return at.startsWith('/api/local/') ? NextResponse.json({ message: 'Not found' }, { status: 404 }) : NextResponse.next();
  if (at.startsWith('/api/health') || !inMaintenance()) return NextResponse.next();
  // 503 with Retry-After tells Google the pages are only away for a while. Scheduled jobs are held back as well.
  const headers = { 'Retry-After': '1800', 'Cache-Control': 'no-store' };
  if (at.startsWith('/api/')) return NextResponse.json({ message: 'The website is being updated. Please try again soon.' }, { status: 503, headers });
  return new NextResponse(closedPage(), { status: 503, headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8' } });
}

export const config = {
  matcher: '/((?!_next/|img/|posters/|fonts/|favicon.ico).*)',
};
