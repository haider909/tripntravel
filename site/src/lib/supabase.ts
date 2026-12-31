import { noteServerTime } from './server-clock';
import { IS_LOCAL_MODE, localApiUrl, SITE } from './site';

export interface SupabaseError extends Error {
  status?: number;
  code?: string;
}

export interface RequestOptions {
  method?: string;
  body?: unknown;
  token?: string;
  prefer?: string;
  signal?: AbortSignal;
  /** Still sent when the page is being closed. For small messages only. */
  keepalive?: boolean;
}

export async function request<T = unknown>(
  path: string,
  { method = 'GET', body, token, prefer, signal, keepalive }: RequestOptions = {},
): Promise<T> {
  const headers: Record<string, string> = { apikey: SITE.supabaseKey };
  if (token) headers.Authorization = 'Bearer ' + token;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (prefer) headers.Prefer = prefer;

  const url = IS_LOCAL_MODE ? localApiUrl('/api/local', path) : SITE.supabaseUrl + path;
  const res = await fetch(url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal,
    keepalive,
  });
  if (IS_LOCAL_MODE) noteServerTime(res);

  const text = await res.text();
  let data: Record<string, unknown> | null = null;
  try {
    data = text ? (JSON.parse(text) as Record<string, unknown>) : null;
  } catch {
    // non-JSON response
  }

  if (!res.ok) {
    const errMessage =
      (typeof data?.msg === 'string' && data.msg) ||
      (typeof data?.message === 'string' && data.message) ||
      (typeof data?.error_description === 'string' && data.error_description) ||
      'Something went wrong.';
    const err = new Error(errMessage) as SupabaseError;
    err.status = res.status;
    err.code =
      (typeof data?.error_code === 'string' && data.error_code) ||
      (typeof data?.code === 'string' && data.code) ||
      undefined;
    throw err;
  }
  return data as T;
}

export function newRef(): string {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return (
    'TT-' +
    [...crypto.getRandomValues(new Uint8Array(6))]
      .map((n) => letters[n % letters.length])
      .join('')
  );
}

export function plainError(e: unknown): string {
  const err = e as SupabaseError;
  if (err?.status === 429) return 'Too many tries or emails. Please wait a while and try again.';
  if (err?.code === 'invalid_credentials' || /invalid login/i.test(err?.message || '')) {
    return 'Wrong email or password.';
  }
  if (/not confirmed/i.test(err?.message || '')) {
    return 'Open the confirmation link we emailed you first. No email? Press Create account and sign up again: we will send a new link.';
  }
  if (e instanceof TypeError && /fetch|network|load failed/i.test(e.message)) {
    return 'No connection. Check your internet and try again.';
  }
  return err?.message || 'Something went wrong.';
}

export interface ProfileDetails {
  city?: string;
  address?: string;
  contact_by?: string;
  language?: string;
  emergency_name?: string;
  emergency_phone?: string;
}

export const DETAIL_KEYS: Array<keyof ProfileDetails> = [
  'city',
  'address',
  'contact_by',
  'language',
  'emergency_name',
  'emergency_phone',
];

export function detailsFrom(values: Record<string, string | undefined>): ProfileDetails {
  const out: ProfileDetails = {};
  for (const key of DETAIL_KEYS) {
    if (key in values) out[key] = values[key] ?? '';
  }
  return out;
}

export function memberSince(date?: string | null): string {
  return date
    ? 'Member since ' + new Date(date).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
    : '';
}

export function initialsFor(name?: string | null, email?: string | null): string {
  return (name || email || '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');
}

export function withCommas(text: string | number): string {
  const digits = String(text).split('.')[0].replace(/\D/g, '');
  return digits ? Number(digits).toLocaleString('en-US') : '';
}

export function amountOf(text: string): number {
  return Number(String(text).replace(/\D/g, ''));
}

export function trackEvent(event: string): void {
  if (typeof window === 'undefined') return;
  const w = window as unknown as { dataLayer?: Array<Record<string, unknown>> };
  w.dataLayer = w.dataLayer || [];
  w.dataLayer.push({ event });
}
