import { NextRequest, NextResponse } from 'next/server';
import { getLocalDb, verifyPassword } from '@/lib/local-db';
import { issueSessionTokens, verifyJwt } from '@/lib/local-auth';

export async function POST(req: NextRequest) {
  const grantType = req.nextUrl.searchParams.get('grant_type') || 'password';
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const db = getLocalDb();

  if (grantType === 'refresh_token') {
    const refreshToken = String(body.refresh_token || '');
    const payload = verifyJwt(refreshToken, 'refresh');
    if (!payload) {
      return NextResponse.json(
        { error_code: 'invalid_refresh_token', msg: 'Please sign in again.' },
        { status: 401 },
      );
    }
    const user = db
      .prepare('SELECT id, email, user_metadata FROM users WHERE id = ?')
      .get(payload.sub) as { id: string; email: string; user_metadata: string } | undefined;
    if (!user) {
      return NextResponse.json(
        { error_code: 'user_not_found', msg: 'Please sign in again.' },
        { status: 401 },
      );
    }
    return NextResponse.json(issueSessionTokens(user));
  }

  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');

  const user = db
    .prepare('SELECT id, email, password_hash, user_metadata FROM users WHERE lower(email) = ?')
    .get(email) as
    | { id: string; email: string; password_hash: string; user_metadata: string }
    | undefined;

  if (!user || !verifyPassword(password, user.password_hash)) {
    return NextResponse.json(
      { error_code: 'invalid_credentials', msg: 'Invalid login credentials' },
      { status: 400 },
    );
  }

  return NextResponse.json(issueSessionTokens(user));
}
