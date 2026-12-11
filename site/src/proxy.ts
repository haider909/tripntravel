import { NextResponse } from 'next/server';

// The local test backend (a demo database with a demo staff login) must never answer on a live site.
// The mode is worked out here the same way as IS_LOCAL_MODE in lib/site.ts.
export function proxy() {
  const mode = process.env.NEXT_PUBLIC_APP_MODE || (process.env.NODE_ENV === 'production' ? 'supabase' : 'local');
  if (mode === 'local') return NextResponse.next();
  return NextResponse.json({ message: 'Not found' }, { status: 404 });
}

export const config = {
  matcher: '/api/local/:path*',
};
