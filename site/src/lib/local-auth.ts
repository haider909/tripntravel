import crypto from 'node:crypto';
import type { NextRequest } from 'next/server';
import { getLocalDb } from './local-db';
import { customRoleRights } from './staff-role-store.server';
import type { Right } from './staff-roles';

interface TokenPayload {
  sub: string;
  email: string;
  kind: 'access' | 'refresh';
  exp: number;
  /** When it was issued, in milliseconds. Used to end older sign-ins after a password change. */
  iat?: number;
  /** One id per sign-in, shared by its access and refresh tokens, so signing out can end it. */
  sid?: string;
  /** A password reset link: it stops working once a new password has been chosen with it. */
  once?: true;
}

const REFRESH_TTL = 60 * 60 * 24 * 30;

export interface AuthContext {
  id: string;
  email: string;
  isAdmin: boolean;
  /** The owner can also change the business phone and the payment details. */
  isOwner: boolean;
  /** The job title an owner gave them. It decides what they may do (see staff-roles.ts). */
  position: string | null;
  /** What a role that an owner added opens. Null for the built-in roles. */
  roleRights: Right[] | null;
  /** Came through an emailed link for choosing a password, not a sign-in. */
  byLink: boolean;
  userMetadata: Record<string, unknown>;
}

function secret(): string {
  const configured = process.env.AUTH_SECRET;
  if (configured) return configured;
  // The fallback below is public (it is in the repository), so anyone could forge login tokens with it.
  // It is fine for local development only.
  if (process.env.NODE_ENV === 'production') {
    throw new Error('AUTH_SECRET must be set when the local backend runs in production.');
  }
  return 'tripntravel-local-dev-secret-change-in-production';
}

function base64Url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function unbase64Url(input: string): Buffer {
  const pad = input.length % 4 === 0 ? '' : '='.repeat(4 - (input.length % 4));
  return Buffer.from(input.replace(/-/g, '+').replace(/_/g, '/') + pad, 'base64');
}

function signToken(
  kind: 'access' | 'refresh',
  user: { id: string; email: string },
  ttl: number,
  sid: string,
  once = false,
): string {
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = base64Url(
    JSON.stringify({ sub: user.id, email: user.email, kind, exp: now + ttl, iat: Date.now(), sid, ...(once ? { once: true as const } : {}) } satisfies TokenPayload),
  );
  const sig = base64Url(crypto.createHmac('sha256', secret()).update(`${header}.${payload}`).digest());
  return `${header}.${payload}.${sig}`;
}

/** The token inside an email link (confirm the address, choose a new password). Valid for a short time. */
export function issueLinkToken(user: { id: string; email: string }, ttlSeconds: number, once = false): string {
  return signToken('access', user, ttlSeconds, crypto.randomUUID(), once);
}

/** A link to one private file that works without signing in until it expires (e-tickets in emails). */
export function signFileToken(key: string, exp: number): string {
  return base64Url(crypto.createHmac('sha256', secret()).update(`file:${key}:${exp}`).digest());
}

export function checkFileToken(key: string, exp: number, token: string): boolean {
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false;
  const a = Buffer.from(signFileToken(key, exp));
  const b = Buffer.from(token);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function issueSessionTokens(
  user: {
    id: string;
    email: string;
    user_metadata?: string;
  },
  sid: string = crypto.randomUUID(),
) {
  const sign = (kind: 'access' | 'refresh', ttl: number) => signToken(kind, user, ttl, sid);

  let meta: Record<string, unknown> = {};
  try {
    meta = user.user_metadata ? (JSON.parse(user.user_metadata) as Record<string, unknown>) : {};
  } catch {
    meta = {};
  }

  return {
    access_token: sign('access', 60 * 60 * 24),
    refresh_token: sign('refresh', REFRESH_TTL),
    user: {
      id: user.id,
      email: user.email,
      user_metadata: meta,
    },
  };
}

export function verifyJwt(
  token: string,
  expectedKind: 'access' | 'refresh',
  allowExpired = false,
): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, payload, sig] = parts;
  const expectedSig = base64Url(
    crypto.createHmac('sha256', secret()).update(`${header}.${payload}`).digest(),
  );
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(unbase64Url(payload).toString('utf8')) as TokenPayload;
    if (parsed.kind !== expectedKind) return null;
    if (!allowExpired && parsed.exp < Math.floor(Date.now() / 1000)) return null;
    if (parsed.sid && isSessionEnded(parsed.sid)) return null;
    if (isFromBeforePasswordChange(parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
}

// The two small sign-in tables are made once per server start, not on every request.
let authTablesReady = false;
function authDb() {
  const db = getLocalDb();
  if (!authTablesReady) {
    db.exec('CREATE TABLE IF NOT EXISTS ended_sessions (sid TEXT PRIMARY KEY, expires INTEGER NOT NULL)');
    db.exec('CREATE TABLE IF NOT EXISTS password_changes (user_id TEXT PRIMARY KEY, at INTEGER NOT NULL, keep_sid TEXT)');
    authTablesReady = true;
  }
  return db;
}

const endedSessions = authDb;

function isSessionEnded(sid: string): boolean {
  return Boolean(endedSessions().prepare('SELECT 1 FROM ended_sessions WHERE sid = ?').get(sid));
}

const passwordChanges = authDb;

function isFromBeforePasswordChange(token: TokenPayload): boolean {
  const row = passwordChanges()
    .prepare('SELECT at, keep_sid FROM password_changes WHERE user_id = ?')
    .get(token.sub) as { at: number; keep_sid: string | null } | undefined;
  return Boolean(row && token.sid !== row.keep_sid && (token.iat || 0) <= row.at);
}

/** After a password change, every other sign-in stops working, and so does the reset link that was used. */
export function endOtherSessions(userId: string, currentToken: string): void {
  const current = verifyJwt(currentToken, 'access');
  const keep = current && !current.once ? current.sid || null : null;
  passwordChanges()
    .prepare('INSERT OR REPLACE INTO password_changes (user_id, at, keep_sid) VALUES (?, ?, ?)')
    .run(userId, Date.now(), keep);
}

/** Links emailed to this person before now stop working, so only the newest one counts. */
export function endEarlierLinks(userId: string): void {
  // One millisecond back, so a link made right after this call works.
  passwordChanges()
    .prepare('INSERT OR REPLACE INTO password_changes (user_id, at, keep_sid) VALUES (?, ?, NULL)')
    .run(userId, Date.now() - 1);
}

/** Signs out one session: its access and refresh tokens stop working. */
export function endSession(token: string): void {
  // An expired token can still sign out, otherwise its refresh token would live on.
  const payload = verifyJwt(token, 'access', true);
  if (!payload?.sid) return;
  const now = Math.floor(Date.now() / 1000);
  const db = endedSessions();
  db.prepare('DELETE FROM ended_sessions WHERE expires < ?').run(now);
  db.prepare('INSERT OR IGNORE INTO ended_sessions (sid, expires) VALUES (?, ?)').run(
    payload.sid,
    now + REFRESH_TTL,
  );
}

/** Who is asking. A password reset link counts only where a new password is chosen (allowResetLink), never as a sign-in. */
export function getAuthFromRequest(req: NextRequest, allowResetLink = false): AuthContext | null {
  const authHeader = req.headers.get('authorization') || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  const payload = verifyJwt(match[1], 'access');
  if (!payload || (payload.once && !allowResetLink)) return null;

  const db = getLocalDb();
  const row = db
    .prepare(
      `SELECT u.id, u.email, u.user_metadata, COALESCE(p.is_admin, 0) AS is_admin, COALESCE(p.is_owner, 0) AS is_owner, p.position
       FROM users u
       LEFT JOIN profiles p ON p.id = u.id
       WHERE u.id = ?`,
    )
    .get(payload.sub) as
    | { id: string; email: string; user_metadata: string; is_admin: number; is_owner: number; position: string | null }
    | undefined;

  if (!row) return null;
  let meta: Record<string, unknown> = {};
  try {
    meta = JSON.parse(row.user_metadata) as Record<string, unknown>;
  } catch {
    meta = {};
  }
  return {
    id: row.id,
    email: row.email,
    isAdmin: row.is_admin === 1,
    isOwner: row.is_admin === 1 && row.is_owner === 1,
    position: row.is_admin === 1 ? row.position : null,
    roleRights: row.is_admin === 1 ? customRoleRights(row.position) : null,
    byLink: Boolean(payload.once),
    userMetadata: meta,
  };
}
