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

/**
 * "Trust this browser": a trusted sign-in is kept in localStorage and survives closing the browser.
 * An untrusted one lives in sessionStorage and ends with the tab. When `trust` is left out (token
 * renewals), the session stays wherever it already is.
 */
function readStored<T>(key: string, order: Storage[]): T | null {
  for (const store of order) {
    try {
      const raw = store.getItem(key);
      if (raw) return JSON.parse(raw) as T;
    } catch {
      // storage blocked or corrupt value: try the next one
    }
  }
  return null;
}

function writeStored(key: string, value: unknown, trust: boolean | undefined, defaultTrust: boolean): void {
  const keptTrusted = localStorage.getItem(key) !== null;
  const keptTab = sessionStorage.getItem(key) !== null;
  const useLocal = trust ?? (keptTrusted ? true : keptTab ? false : defaultTrust);
  (useLocal ? localStorage : sessionStorage).setItem(key, JSON.stringify(value));
  (useLocal ? sessionStorage : localStorage).removeItem(key);
}

function clearStored(key: string): void {
  localStorage.removeItem(key);
  sessionStorage.removeItem(key);
}

export function getCustomerSession(): CustomerSession | null {
  if (typeof window === 'undefined') return null;
  return readStored<CustomerSession>(CUSTOMER_KEY, [localStorage, sessionStorage]);
}

/** Customers are trusted by default (as before); pass trust=false to end the session with the tab. */
export function keepCustomerSession(data: AuthTokenResponse | null, trust?: boolean): void {
  if (typeof window === 'undefined') return;
  if (data) {
    writeStored(
      CUSTOMER_KEY,
      { token: data.access_token, refresh: data.refresh_token, email: data.user.email },
      trust,
      true,
    );
  } else {
    clearStored(CUSTOMER_KEY);
  }
  window.dispatchEvent(new Event('tt-auth'));
}

/**
 * Asks the browser to offer saving the password after an in-page sign-in. Plain forms get this prompt
 * on their own, but a sign-in done with fetch() often does not, so this uses the Credential Management
 * API where it exists (Chrome, Edge). Nothing is stored by the site itself.
 */
export function offerToSavePassword(email: string, password: string): void {
  try {
    const Cred = (window as unknown as {
      PasswordCredential?: new (init: { id: string; password: string; name?: string }) => Credential;
    }).PasswordCredential;
    if (!Cred || !navigator.credentials || !email || !password) return;
    void navigator.credentials.store(new Cred({ id: email, password, name: email })).catch(() => {});
  } catch {
    // unsupported browser: the normal form prompt still applies
  }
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
  try {
    // A half-built package holds a name and phone number; it must not wait for the next person on this device.
    sessionStorage.removeItem('tt-package-draft');
  } catch {
    // storage blocked: there is no draft to remove
  }
  if (session) {
    await request('/auth/v1/logout?scope=local', { method: 'POST', token: session.token }).catch(() => {});
  }
}

export function getStaffSession(): StaffSession | null {
  if (typeof window === 'undefined') return null;
  return readStored<StaffSession>(STAFF_KEY, [sessionStorage, localStorage]);
}

/** Staff sessions end with the tab unless the person trusts the browser. */
export function keepStaffSession(data: AuthTokenResponse | null, trust?: boolean): StaffSession | null {
  if (typeof window === 'undefined') return null;
  const session: StaffSession | null = data
    ? {
        token: data.access_token,
        refresh: data.refresh_token,
        id: data.user.id,
        email: data.user.email.toLowerCase(),
      }
    : null;
  if (session) writeStored(STAFF_KEY, session, trust, false);
  else clearStored(STAFF_KEY);
  return session;
}
