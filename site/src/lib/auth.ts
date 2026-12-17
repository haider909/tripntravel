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
 * A sign-in lasts for this tab only (sessionStorage): a refresh keeps it, a new visit asks for Sign in again.
 * Logins that older versions remembered in localStorage are removed when they are read.
 */
function readStored<T>(key: string): T | null {
  try {
    localStorage.removeItem(key);
    const raw = sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null; // storage blocked or corrupt value
  }
}

function writeStored(key: string, value: unknown): void {
  sessionStorage.setItem(key, JSON.stringify(value));
  localStorage.removeItem(key);
}

function clearStored(key: string): void {
  localStorage.removeItem(key);
  sessionStorage.removeItem(key);
}

export function getCustomerSession(): CustomerSession | null {
  if (typeof window === 'undefined') return null;
  return readStored<CustomerSession>(CUSTOMER_KEY);
}

export function keepCustomerSession(data: AuthTokenResponse | null): void {
  if (typeof window === 'undefined') return;
  if (data) {
    writeStored(
      CUSTOMER_KEY,
      { token: data.access_token, refresh: data.refresh_token, email: data.user.email },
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

// Requests that expire together share one renewal, as a refresh token is single use.
let customerRenewal: Promise<AuthTokenResponse> | null = null;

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
    // Another request may have renewed the token while this one was out.
    const current = getCustomerSession();
    if (current && current.token !== session.token) {
      return request<T>(path, { ...options, token: current.token });
    }
    try {
      customerRenewal ??= request<AuthTokenResponse>('/auth/v1/token?grant_type=refresh_token', {
        method: 'POST',
        body: { refresh_token: session.refresh },
      }).finally(() => {
        customerRenewal = null;
      });
      const renewed = await customerRenewal;
      // Signed out while the renewal was out: do not bring the session back.
      if (!getCustomerSession()) {
        const gone = new Error('Please sign in again.') as SupabaseError;
        gone.status = 401;
        throw gone;
      }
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

// The staff login is held in memory only: a refresh, a reopened tab or a new visit shows the Sign in form.
let staffSession: StaffSession | null = null;

export function getStaffSession(): StaffSession | null {
  if (typeof window === 'undefined') return null;
  clearStored(STAFF_KEY); // logins stored by older versions
  return staffSession;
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
  staffSession = session;
  clearStored(STAFF_KEY);
  return session;
}
