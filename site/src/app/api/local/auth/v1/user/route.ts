import { NextRequest, NextResponse } from 'next/server';
import { endOtherSessions, getAuthFromRequest } from '@/lib/local-auth';
import { getLocalDb, hashPassword } from '@/lib/local-db';
import { acceptInvite } from '@/lib/staff-accounts.server';

function confirmAddress(userId: string) {
  getLocalDb()
    .prepare("UPDATE users SET confirmed_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ? AND confirmed_at IS NULL")
    .run(userId);
}

export async function GET(req: NextRequest) {
  const auth = getAuthFromRequest(req, true);
  if (!auth) {
    return NextResponse.json({ error_code: 'bad_jwt', msg: 'Please sign in again.' }, { status: 401 });
  }
  // Opening the link from the confirmation email confirms the address. A link for choosing a password does it on saving.
  if (!auth.byLink) confirmAddress(auth.id);
  return NextResponse.json({
    id: auth.id,
    email: auth.email,
    user_metadata: auth.userMetadata,
  });
}

export async function PUT(req: NextRequest) {
  const auth = getAuthFromRequest(req, true);
  if (!auth) {
    return NextResponse.json({ error_code: 'bad_jwt', msg: 'Please sign in again.' }, { status: 401 });
  }
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const password = String(body.password || '');
  if (password.length < 8) {
    return NextResponse.json(
      { msg: 'Password must be at least 8 characters.' },
      { status: 400 },
    );
  }
  if (password.length > 128) {
    return NextResponse.json(
      { msg: 'Password must be 128 characters or fewer.' },
      { status: 400 },
    );
  }
  const db = getLocalDb();
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(
    hashPassword(password),
    auth.id,
  );
  if (auth.byLink) confirmAddress(auth.id);
  endOtherSessions(auth.id, (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, ''));
  return NextResponse.json({
    // Staff go on to the staff sign-in, also after an ordinary password reset.
    staff: auth.byLink && (acceptInvite(auth) || auth.isAdmin),
    id: auth.id,
    email: auth.email,
    user_metadata: auth.userMetadata,
  });
}
