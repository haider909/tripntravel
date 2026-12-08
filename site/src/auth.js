// Customer sign-in, kept in this browser until sign out.
import { request } from './supabase.js';

const KEY = 'tt-customer';

export const current = () => {
  try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; }
};

export function keep(data) {
  if (data) localStorage.setItem(KEY, JSON.stringify({ token: data.access_token, refresh: data.refresh_token, email: data.user.email }));
  else localStorage.removeItem(KEY);
  window.dispatchEvent(new Event('tt-auth'));
}

// A request as the signed-in customer. Renews an expired token once.
export async function asCustomer(path, options = {}) {
  const session = current();
  if (!session) throw Object.assign(new Error('Please sign in again.'), { status: 401 });
  try {
    return await request(path, { ...options, token: session.token });
  } catch (e) {
    // The sign-in service answers 403 bad_jwt, not 401, to an expired token.
    if (e.status !== 401 && e.code !== 'bad_jwt') throw e;
    try {
      keep(await request('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: session.refresh } }));
    } catch (renewError) {
      if (!(renewError.status >= 400 && renewError.status < 500)) throw renewError;
      keep(null);
      throw Object.assign(new Error('Please sign in again.'), { status: 401 });
    }
    return request(path, { ...options, token: current().token });
  }
}

export async function signOut() {
  const session = current();
  keep(null);
  if (session) await request('/auth/v1/logout?scope=local', { method: 'POST', token: session.token }).catch(() => {});
}
