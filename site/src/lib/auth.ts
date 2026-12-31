import { request, type RequestOptions, type SupabaseError } from './supabase';

export interface CustomerSession {
  token: string;
  refresh: string;
  email: string;
  /** First name, for the "Hi, Name" greeting in the header. */
  name?: string;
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
 * A customer stays signed in on this browser until they sign out (localStorage).
 * A staff sign-in lasts for its tab only (sessionStorage), as office computers are often shared.
 */
const storeFor = (key: string): Storage => (key === CUSTOMER_KEY ? localStorage : sessionStorage);

function readStored<T>(key: string): T | null {
  try {
    // Older versions also remembered staff logins in localStorage: remove those when read.
    if (key === STAFF_KEY) localStorage.removeItem(key);
    const raw = storeFor(key).getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null; // storage blocked or corrupt value
  }
}

function writeStored(key: string, value: unknown): void {
  storeFor(key).setItem(key, JSON.stringify(value));
}

function clearStored(key: string): void {
  localStorage.removeItem(key);
  sessionStorage.removeItem(key);
}

function firstNameOf(full: unknown): string {
  return typeof full === 'string' ? full.trim().split(/\s+/)[0].slice(0, 20) : '';
}

/** Remembers the customer's first name for the header greeting (called when the profile is read or saved). */
export function rememberCustomerName(full: unknown): void {
  if (typeof window === 'undefined') return;
  const session = readStored<CustomerSession>(CUSTOMER_KEY);
  const name = firstNameOf(full);
  if (!session || !name || session.name === name) return;
  writeStored(CUSTOMER_KEY, { ...session, name });
  window.dispatchEvent(new Event('tt-auth'));
}

export function getCustomerSession(): CustomerSession | null {
  if (typeof window === 'undefined') return null;
  return readStored<CustomerSession>(CUSTOMER_KEY);
}

export function keepCustomerSession(data: AuthTokenResponse | null): void {
  if (typeof window === 'undefined') return;
  if (data) {
    // A name the customer already has on this browser wins: the sign-up name may be older than their profile.
    const before = readStored<CustomerSession>(CUSTOMER_KEY);
    const name =
      (before?.email === data.user.email && before.name) || firstNameOf(data.user.user_metadata?.full_name);
    writeStored(
      CUSTOMER_KEY,
      { token: data.access_token, refresh: data.refresh_token, email: data.user.email, ...(name ? { name } : {}) },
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

/** For customers who signed in before the greeting existed: finds the name once and keeps it. */
export async function loadCustomerName(): Promise<void> {
  // Once per visit to the site: a customer with no name saved is not asked about on every page.
  try {
    if (sessionStorage.getItem('tt-name-tried')) return;
    sessionStorage.setItem('tt-name-tried', '1');
  } catch {
    // storage blocked: look it up anyway
  }
  const user = await asCustomer<{ id: string; user_metadata?: { full_name?: unknown } }>('/auth/v1/user');
  const rows = await asCustomer<Array<{ full_name?: string | null }>>(
    `/rest/v1/profiles?select=full_name&id=eq.${user.id}`,
  ).catch(() => []);
  rememberCustomerName(rows[0]?.full_name || user.user_metadata?.full_name);
}

/** Half-filled forms hold names and phone numbers; they must not wait for the next person on this device. */
export function forgetDrafts(): void {
  try {
    for (const key of ['tt-package-draft', 'tt-book-draft', 'tt-request-draft']) sessionStorage.removeItem(key);
  } catch {
    // storage blocked: there is no draft to remove
  }
}

export async function signOutCustomer(): Promise<void> {
  const session = getCustomerSession();
  keepCustomerSession(null);
  forgetDrafts();
  if (session) {
    await request('/auth/v1/logout?scope=local', { method: 'POST', token: session.token }).catch(() => {});
  }
}

export function getStaffSession(): StaffSession | null {
  if (typeof window === 'undefined') return null;
  return readStored<StaffSession>(STAFF_KEY);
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
  if (session) writeStored(STAFF_KEY, session);
  else clearStored(STAFF_KEY);
  return session;
}

/** The name and mobile saved in the customer's profile, to fill in a form for them. Empty when they cannot be read. */
export async function myContact(): Promise<{ full_name?: string; phone?: string }> {
  try {
    const user = await asCustomer<{ id: string }>('/auth/v1/user');
    const rows = await asCustomer<Array<{ full_name?: string; phone?: string }>>(
      `/rest/v1/profiles?select=full_name,phone&id=eq.${user.id}`,
    );
    return rows[0] || {};
  } catch {
    return {};
  }
}
