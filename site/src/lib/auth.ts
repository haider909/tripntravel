import { request, type RequestOptions, type SupabaseError } from './supabase';

export interface CustomerSession {
  token: string;
  refresh: string;
  email: string;
}

export interface StaffSession {
  token: string;
  refresh: string;
  id: string;
  email: string;
}

export interface AuthTokenResponse {
  access_token: string;
  refresh_token: string;
  user: {
    id: string;
    email: string;
    user_metadata?: Record<string, unknown>;
  };
}

const CUSTOMER_KEY = 'tt-customer';
const STAFF_KEY = 'tt-staff';

export function getCustomerSession(): CustomerSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(CUSTOMER_KEY);
    return raw ? (JSON.parse(raw) as CustomerSession) : null;
  } catch {
    return null;
  }
}

export function keepCustomerSession(data: AuthTokenResponse | null): void {
  if (typeof window === 'undefined') return;
  if (data) {
    localStorage.setItem(
      CUSTOMER_KEY,
      JSON.stringify({
        token: data.access_token,
        refresh: data.refresh_token,
        email: data.user.email,
      }),
    );
  } else {
    localStorage.removeItem(CUSTOMER_KEY);
  }
  window.dispatchEvent(new Event('tt-auth'));
}

/** Sends an authenticated request as the signed-in customer, renewing an expired token once. */
export async function asCustomer<T = unknown>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const session = getCustomerSession();
  if (!session) {
    const err = new Error('Please sign in again.') as SupabaseError;
    err.status = 401;
    throw err;
  }
  try {
    return await request<T>(path, { ...options, token: session.token });
  } catch (e) {
    const err = e as SupabaseError;
    if (err.status !== 401 && err.code !== 'bad_jwt') throw e;
    try {
      const renewed = await request<AuthTokenResponse>('/auth/v1/token?grant_type=refresh_token', {
        method: 'POST',
        body: { refresh_token: session.refresh },
      });
      keepCustomerSession(renewed);
    } catch (renewError) {
      const rErr = renewError as SupabaseError;
      if (!(rErr.status && rErr.status >= 400 && rErr.status < 500)) throw renewError;
      keepCustomerSession(null);
      const authErr = new Error('Please sign in again.') as SupabaseError;
      authErr.status = 401;
      throw authErr;
    }
    const next = getCustomerSession();
    return request<T>(path, { ...options, token: next?.token });
  }
}

export async function signOutCustomer(): Promise<void> {
  const session = getCustomerSession();
  keepCustomerSession(null);
  if (session) {
    await request('/auth/v1/logout?scope=local', { method: 'POST', token: session.token }).catch(() => {});
  }
}

export function getStaffSession(): StaffSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(STAFF_KEY);
    return raw ? (JSON.parse(raw) as StaffSession) : null;
  } catch {
    return null;
  }
}

export function keepStaffSession(data: AuthTokenResponse | null): StaffSession | null {
  if (typeof window === 'undefined') return null;
  const session: StaffSession | null = data
    ? {
        token: data.access_token,
        refresh: data.refresh_token,
        id: data.user.id,
        email: data.user.email.toLowerCase(),
      }
    : null;
  if (session) sessionStorage.setItem(STAFF_KEY, JSON.stringify(session));
  else sessionStorage.removeItem(STAFF_KEY);
  return session;
}
