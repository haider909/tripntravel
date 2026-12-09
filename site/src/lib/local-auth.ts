import crypto from 'node:crypto';
import type { NextRequest } from 'next/server';
import { getLocalDb } from './local-db';

interface TokenPayload {
  sub: string;
  email: string;
  kind: 'access' | 'refresh';
  exp: number;
}

export interface AuthContext {
  id: string;
  email: string;
  isAdmin: boolean;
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

export function issueSessionTokens(user: {
  id: string;
  email: string;
  user_metadata?: string;
}) {
  const now = Math.floor(Date.now() / 1000);
  const sign = (kind: 'access' | 'refresh', ttl: number) => {
    const header = base64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
    const payload = base64Url(
      JSON.stringify({
        sub: user.id,
        email: user.email,
        kind,
        exp: now + ttl,
      } satisfies TokenPayload),
    );
    const sig = base64Url(
      crypto.createHmac('sha256', secret()).update(`${header}.${payload}`).digest(),
    );
    return `${header}.${payload}.${sig}`;
  };

  let meta: Record<string, unknown> = {};
  try {
    meta = user.user_metadata ? (JSON.parse(user.user_metadata) as Record<string, unknown>) : {};
  } catch {
    meta = {};
  }

  return {
    access_token: sign('access', 60 * 60 * 24),
    refresh_token: sign('refresh', 60 * 60 * 24 * 30),
    user: {
      id: user.id,
      email: user.email,
      user_metadata: meta,
    },
  };
}

export function verifyJwt(token: string, expectedKind: 'access' | 'refresh'): TokenPayload | null {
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
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function getAuthFromRequest(req: NextRequest): AuthContext | null {
  const authHeader = req.headers.get('authorization') || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  const payload = verifyJwt(match[1], 'access');
  if (!payload) return null;

  const db = getLocalDb();
  const row = db
    .prepare(
      `SELECT u.id, u.email, u.user_metadata, COALESCE(p.is_admin, 0) AS is_admin
       FROM users u
       LEFT JOIN profiles p ON p.id = u.id
       WHERE u.id = ?`,
    )
    .get(payload.sub) as
    | { id: string; email: string; user_metadata: string; is_admin: number }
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
    userMetadata: meta,
  };
}
