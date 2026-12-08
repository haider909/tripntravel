// Small helper for Supabase. Access is controlled by the database's row level security.
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

export async function request(path, { method = 'GET', body, token, prefer } = {}) {
  const headers = { apikey: SUPABASE_KEY };
  if (token) headers.Authorization = 'Bearer ' + token;
  if (body) headers['Content-Type'] = 'application/json';
  if (prefer) headers.Prefer = prefer;
  const res = await fetch(SUPABASE_URL + path, { method, headers, body: body && JSON.stringify(body) });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* an error page, not data */ }
  if (!res.ok) {
    throw Object.assign(new Error(data?.msg || data?.message || data?.error_description || 'Something went wrong.'), { status: res.status, code: data?.error_code || data?.code });
  }
  return data;
}

export function newRef() {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return 'TT-' + [...crypto.getRandomValues(new Uint8Array(6))].map((n) => letters[n % letters.length]).join('');
}

// Text is always added as text, never as HTML.
export function el(tag, props = {}, ...kids) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids.filter((k) => k !== null));
  return node;
}

// The button is disabled while its action runs, so a double click cannot send twice.
export const button = (label, onclick, cls = 'btn') => el('button', {
  type: 'button',
  className: cls,
  async onclick(e) {
    const result = onclick(e);
    if (!result?.then) return;
    this.disabled = true;
    try { await result; } finally { this.disabled = false; }
  },
}, label);
