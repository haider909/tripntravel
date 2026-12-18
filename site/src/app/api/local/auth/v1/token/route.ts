import { NextRequest, NextResponse } from 'next/server';
import { getLocalDb, hashPassword, isOldPasswordHash, verifyPassword } from '@/lib/local-db';
import { issueSessionTokens, verifyJwt } from '@/lib/local-auth';
import { clientIp, rateLimit, resetRateLimit } from '@/lib/rate-limit';

const TEN_MINUTES = 10 * 60 * 1000;
const MAX_PASSWORD_LENGTH = 128;
const MAX_EMAIL_LENGTH = 254;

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
    // Keep the same session id, so signing out still ends this session after a refresh.
    return NextResponse.json(issueSessionTokens(user, payload.sid));
  }

  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');

  // Brute-force protection: a few tries per address+email, and a wider cap per address.
  const ip = clientIp(req);
  const perAccountKey = `login:${ip}:${email}`;
  const perAccount = rateLimit(perAccountKey, 8, TEN_MINUTES);
  const perAddress = rateLimit(`login-ip:${ip}`, 40, TEN_MINUTES);
  if (!perAccount.ok || !perAddress.ok) {
    const retryAfter = Math.max(perAccount.retryAfter, perAddress.retryAfter);
    return NextResponse.json(
      { error_code: 'over_request_rate_limit', msg: 'Too many sign-in attempts. Please wait a few minutes and try again.' },
      { status: 429, headers: { 'Retry-After': String(retryAfter) } },
    );
  }

  // Refuse absurdly long input before the (deliberately slow) password hash runs.
  if (email.length > MAX_EMAIL_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
    return NextResponse.json(
      { error_code: 'invalid_credentials', msg: 'Invalid login credentials' },
      { status: 400 },
    );
  }

  const user = db
    .prepare('SELECT id, email, password_hash, user_metadata, confirmed_at FROM users WHERE lower(email) = ?')
    .get(email) as
    | { id: string; email: string; password_hash: string; user_metadata: string; confirmed_at: string | null }
    | undefined;

  if (!user || !verifyPassword(password, user.password_hash)) {
    return NextResponse.json(
      { error_code: 'invalid_credentials', msg: 'Invalid login credentials' },
      { status: 400 },
    );
  }

  // An address that has not been confirmed yet (only when email confirmation is on) cannot sign in.
  if (process.env.REQUIRE_EMAIL_CONFIRM === '1' && !user.confirmed_at) {
    return NextResponse.json(
      { error_code: 'email_not_confirmed', msg: 'Email not confirmed' },
      { status: 400 },
    );
  }
  // Copied from Supabase: keep the account, switch its password to the local format.
  if (isOldPasswordHash(user.password_hash)) {
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(password), user.id);
  }

  resetRateLimit(perAccountKey);
  return NextResponse.json(issueSessionTokens(user));
}
