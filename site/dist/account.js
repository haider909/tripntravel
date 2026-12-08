// Customer account: sign in, create account, reset password, my bookings.
import { request, el, button } from './supabase.js';
import { current, keep, asCustomer, signOut } from './auth.js';
import { bookingCard } from './my-booking.js';
import { removeAll } from './files.js';

const app = document.getElementById('account');
const message = document.getElementById('message');
const here = location.origin + '/account/';
const params = new URLSearchParams(location.search);
// Only return to a page on this website.
const next = /^\/(?!\/)[\w\-/]*$/.test(params.get('next') || '') ? params.get('next') : '';

const field = (label, props) => el('label', {}, label, el('input', props));
const note = (text) => el('p', { className: 'note' }, text);
const link = (label, onclick) => button(label, onclick, 'textlink');

function form(children, submitLabel, action) {
  const submit = el('button', { className: 'btn' }, submitLabel);
  const f = el('form', { className: 'panel-card narrow' }, ...children, el('div', { className: 'actions' }, submit));
  f.onsubmit = async (e) => {
    e.preventDefault();
    message.textContent = '';
    submit.disabled = true;
    try {
      await action(new FormData(f));
    } catch (err) {
      message.textContent = err.status === 429 ? 'Too many tries or emails. Please wait a while and try again.'
        : err.code === 'invalid_credentials' || /invalid login/i.test(err.message) ? 'Wrong email or password.'
          : /not confirmed/i.test(err.message) ? 'Please open the confirmation link we emailed you first.'
            : err.message;
    }
    submit.disabled = false;
  };
  return f;
}
const emailField = (value = '') => field('Email', { name: 'email', type: 'email', required: true, autocomplete: 'email', value });
const passwordField = (label, autocomplete) => field(label, { name: 'password', type: 'password', required: true, autocomplete, ...(autocomplete === 'new-password' ? { minLength: 8 } : {}) });

function show(...nodes) {
  message.textContent = '';
  app.replaceChildren(...nodes);
}

function tabs(active) {
  return el('div', { className: 'tabs-row' },
    button('Sign in', signIn, active === 'in' ? 'btn' : 'btn ghost'),
    button('Create account', signUp, active === 'up' ? 'btn' : 'btn ghost'));
}

async function entered(data) {
  keep(data);
  if (next) { location.assign(next); return; }
  await home();
}

function signIn() {
  show(tabs('in'), form([emailField(), passwordField('Password', 'current-password'), link('Forgot password?', forgot)], 'Sign in', async (v) => {
    await entered(await request('/auth/v1/token?grant_type=password', { method: 'POST', body: { email: v.get('email'), password: v.get('password') } }));
  }));
}

function signUp() {
  show(tabs('up'), form([emailField(), passwordField('Password (at least 8 characters)', 'new-password')], 'Create account', async (v) => {
    const data = await request('/auth/v1/signup?redirect_to=' + encodeURIComponent(here), { method: 'POST', body: { email: v.get('email'), password: v.get('password') } });
    if (data.access_token) return entered(data);
    show(el('div', { className: 'panel-card narrow', role: 'status' },
      el('h2', {}, 'Check your email'),
      el('p', {}, `If ${v.get('email')} is new to us, we have sent a confirmation link. Open it, then sign in.`),
      button('Go to sign in', signIn)));
  }));
}

function forgot() {
  show(form([el('h2', {}, 'Reset your password'), emailField(), link('Back to sign in', signIn)], 'Email me a reset link', async (v) => {
    await request('/auth/v1/recover?redirect_to=' + encodeURIComponent(here), { method: 'POST', body: { email: v.get('email') } });
    show(el('div', { className: 'panel-card narrow', role: 'status' },
      el('h2', {}, 'Check your email'), el('p', {}, 'If that address has an account, a reset link is on its way.'), button('Go to sign in', signIn)));
  }));
}

function newPassword() {
  show(form([el('h2', {}, 'Choose a new password'), passwordField('New password (at least 8 characters)', 'new-password')], 'Save password', async (v) => {
    await asCustomer('/auth/v1/user', { method: 'PUT', body: { password: v.get('password') } });
    await home();
    message.textContent = 'Password saved.';
  }));
}

// The customer's own name and phone. The database only lets them change these two.
async function profileCard() {
  const user = await asCustomer('/auth/v1/user');
  const [me = {}] = await asCustomer('/rest/v1/profiles?select=full_name,phone&id=eq.' + user.id);
  const saved = el('p', { className: 'note', role: 'status' });
  const card = form([
    el('h2', {}, 'My profile'),
    field('Full name', { name: 'full_name', maxLength: 100, autocomplete: 'name', value: me.full_name || '' }),
    field('Mobile / WhatsApp', { name: 'phone', type: 'tel', maxLength: 30, autocomplete: 'tel', value: me.phone || '' }),
    saved,
  ], 'Save profile', async (v) => {
    saved.textContent = '';
    await asCustomer('/rest/v1/rpc/update_my_profile', { method: 'POST', body: { p_full_name: v.get('full_name'), p_phone: v.get('phone') } });
    saved.textContent = 'Profile saved.';
  });
  return card;
}

async function home() {
  const session = current();
  const list = el('div', { className: 'stack' }, note('Loading your bookings…'));
  const profile = el('div');
  show(
    el('div', { className: 'summary' },
      el('div', {}, el('b', {}, 'Signed in'), el('span', {}, session.email)),
      el('div', { className: 'row' }, el('a', { className: 'btn', href: '/book/' }, 'Book a flight'),
        button('Sign out', async () => { await signOut(); signIn(); }, 'btn ghost'))),
    el('h2', {}, 'My bookings'),
    list,
    profile,
    el('p', {}, link('Delete my account', removeAccount)),
  );
  const load = async () => {
    try {
      const user = await asCustomer('/auth/v1/user');
      const rows = await asCustomer('/rest/v1/bookings?select=id,ref,product_title,travel_date,amount,status,details,created_at&order=created_at.desc&user_id=eq.' + user.id);
      // Offers are optional: without them the booking still shows.
      const offers = rows.length ? await asCustomer('/rest/v1/booking_offers?select=*').catch((e) => { if (e.status === 401) throw e; return []; }) : [];
      list.replaceChildren(...(rows.length
        ? rows.map((b) => bookingCard(b, offers.find((o) => o.booking_id === b.id), load))
        : [note('No bookings yet. Requests you send while signed in appear here.')]));
    } catch (e) {
      if (e.status === 401) return signIn();
      list.replaceChildren(note('We could not load your bookings. Please refresh the page.'));
    }
  };
  await load();
  // After the bookings, so two requests never renew an expired sign-in at once.
  if (!current()) return;
  try {
    // form() clears the page message, so keep any message already shown.
    const shown = message.textContent;
    profile.replaceChildren(await profileCard());
    message.textContent = shown;
  } catch {
    profile.replaceChildren(note('We could not load your profile. Please refresh the page.'));
  }
}

async function removeAccount() {
  if (!confirm('Delete your account, bookings and uploaded documents? This cannot be undone.')) return;
  try {
    const user = await asCustomer('/auth/v1/user');
    await removeAll(current().token, user.id);
    await asCustomer('/rest/v1/rpc/delete_my_account', { method: 'POST', body: {} });
    keep(null);
    signIn();
    message.textContent = 'Your account has been deleted.';
  } catch {
    message.textContent = 'We could not delete the account. Please email us and we will do it.';
  }
}

async function start() {
  // Links in confirmation and reset emails come back with the sign-in in the address.
  const hash = new URLSearchParams(location.hash.slice(1));
  if (hash.get('access_token') || hash.get('error_description')) history.replaceState(null, '', location.pathname);
  if (hash.get('error_description')) { signIn(); message.textContent = hash.get('error_code') === 'otp_expired' ? 'That email link has expired. Please request a new one.' : 'That email link did not work.'; return; }
  if (hash.get('access_token')) {
    try {
      const user = await request('/auth/v1/user', { token: hash.get('access_token') });
      keep({ access_token: hash.get('access_token'), refresh_token: hash.get('refresh_token'), user });
    } catch { signIn(); message.textContent = 'That email link did not work.'; return; }
    if (hash.get('type') === 'recovery') return newPassword();
  }
  if (current()) return home();
  signIn();
}

start();
