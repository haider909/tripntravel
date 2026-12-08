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

// A password box with an eye icon. Like Windows sign-in, it shows the password while held.
export function revealable(input) {
  const eye = el('button', { type: 'button', className: 'eye', title: 'Hold to show password', ariaLabel: 'Hold to show password' });
  eye.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>';
  const set = (shown) => { input.type = shown ? 'text' : 'password'; };
  eye.onpointerdown = (e) => { e.preventDefault(); set(true); };
  for (const event of ['pointerup', 'pointerleave', 'pointercancel', 'blur']) eye.addEventListener(event, () => set(false));
  // The same with the keyboard: hold Space or Enter.
  eye.onkeydown = (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); set(true); } };
  eye.onkeyup = () => set(false);
  // Holding on a phone must not open the long-press menu.
  eye.oncontextmenu = (e) => e.preventDefault();
  return el('span', { className: 'pw' }, input, eye);
}

// Sign-in and connection errors in plain words. Other messages pass through.
export function plainError(e) {
  if (e.status === 429) return 'Too many tries or emails. Please wait a while and try again.';
  if (e.code === 'invalid_credentials' || /invalid login/i.test(e.message)) return 'Wrong email or password.';
  if (/not confirmed/i.test(e.message)) return 'Please open the confirmation link we emailed you first.';
  if (e instanceof TypeError && /fetch|network|load failed/i.test(e.message)) return 'No connection. Check your internet and try again.';
  return e.message;
}

// Shows that a form is being sent. Call the returned function to put the button back.
export function busyButton(btn) {
  if (!btn) return () => {};
  const label = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Please wait…';
  return () => { btn.disabled = false; btn.textContent = label; };
}

// Puts the cursor in the first box. Skipped on touch screens, where it would open the keyboard.
export const focusFirst = (root) => { if (matchMedia('(hover: hover)').matches) root.querySelector('input')?.focus(); };

/* Profile pages, for customers and staff */
const DETAIL_KEYS = ['city', 'address', 'contact_by', 'language', 'emergency_name', 'emergency_phone'];
const input = (label, name, value, props = {}) => el('label', {}, label, el('input', { name, value: value || '', maxLength: 200, ...props }));
const pick = (label, name, value, options) => {
  const select = el('select', { name }, el('option', { value: '' }, 'No preference'), ...options.map((o) => el('option', {}, o)));
  select.value = value || '';
  return el('label', {}, label, select);
};

// Initials, name, email and one extra line at the top of a profile.
export function profileHead(name, email, extra) {
  const initials = (name || email).split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
  return el('div', { className: 'profile-head' },
    el('span', { className: 'avatar', ariaHidden: 'true' }, initials),
    el('div', {}, el('b', {}, name || 'Add your name'), el('span', {}, email), el('span', {}, extra)));
}

export function profileFields(details = {}, staff = false) {
  return el('div', { className: 'two' },
    input('City', 'city', details.city, { autocomplete: 'address-level2', placeholder: 'Karachi' }),
    input('Address (optional)', 'address', details.address, { autocomplete: 'street-address' }),
    ...(staff ? [
      input('Emergency contact name', 'emergency_name', details.emergency_name),
      input('Emergency contact number', 'emergency_phone', details.emergency_phone, { type: 'tel', maxLength: 30 }),
    ] : [
      pick('How should we contact you?', 'contact_by', details.contact_by, ['WhatsApp', 'Phone call', 'Email']),
      pick('Preferred language', 'language', details.language, ['English', 'Urdu']),
    ]));
}

export const detailsFrom = (formData) => Object.fromEntries(DETAIL_KEYS.filter((k) => formData.has(k)).map((k) => [k, formData.get(k)]));
export const memberSince = (date) => (date ? 'Member since ' + new Date(date).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) : '');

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
