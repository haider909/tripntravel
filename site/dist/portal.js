// Staff portal on Supabase: requests, bookings, packages, tasks and chat.
// Only accounts with profiles.is_admin = true can read or change anything (enforced by the database).
import { request, el, button, revealable, plainError, busyButton, focusFirst, profileHead, profileFields, detailsFrom, memberSince } from './supabase.js';
import { staffBookingCard, moneyInput, amountOf } from './staff-booking.js';
import { uploadPicture } from './package-picture.js';
import { addPhotoPicker } from './avatar.js';
import { chatView, startChat, stopChat } from './portal-chat.js';

const app = document.getElementById('portal');
const message = document.getElementById('message');
const KEY = 'tt-staff';
const TAB_KEY = 'tt-staff-tab';
let session = JSON.parse(sessionStorage.getItem(KEY) || 'null');
let tab = sessionStorage.getItem(TAB_KEY) || 'requests';
let timer = null;
const filters = { requests: 'all', bookings: 'all' };
let editing = null; // package being edited: its id, 'new', or null
let opened = null; // reference of the booking or request opened from a task, or null

const REQUEST_STATUS = ['new', 'quoted', 'paid', 'completed', 'cancelled'];
const BOOKING_STATUS = ['quote_requested', 'pending_payment', 'payment_review', 'confirmed', 'cancelled'];
const TASK_COLUMNS = [['todo', 'To do'], ['doing', 'Pending'], ['done', 'Done']];
const PRIORITIES = ['normal', 'high', 'low'];

const field = (label, props, tag = 'input') => el('label', {}, label, el(tag, props));
const words = (s) => String(s).replace(/_/g, ' ');
const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const choose = (options, value, props = {}) => {
  const all = value && !options.includes(value) ? [value, ...options] : options;
  const select = el('select', props, ...all.map((o) => el('option', { value: o }, words(o))));
  select.value = value;
  return select;
};
const when = (d) => new Date(d).toLocaleString();
const empty = (text) => el('p', { className: 'empty' }, text);

function keep(data) {
  session = data && { token: data.access_token, refresh: data.refresh_token, id: data.user.id, email: data.user.email.toLowerCase() };
  if (session) sessionStorage.setItem(KEY, JSON.stringify(session));
  else sessionStorage.removeItem(KEY);
}

function leave() {
  // The next person to sign in on this computer starts with nothing open.
  opened = null;
  editing = null;
  clearInterval(watcher);
  watcher = null;
  document.querySelector('.alert-toast')?.remove();
  clearInterval(timer);
  stopChat();
}

async function db(path, options = {}) {
  if (!session) throw new Error('Please sign in again.');
  try {
    return await request('/rest/v1/' + path, { ...options, token: session.token });
  } catch (e) {
    if (e.status !== 401) throw e;
    // Access token expired: renew once.
    try {
      keep(await request('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: session.refresh } }));
    } catch (renewError) {
      if (!(renewError.status >= 400 && renewError.status < 500)) throw renewError;
      keep(null);
      leave();
      signIn();
      throw renewError;
    }
    return request('/rest/v1/' + path, { ...options, token: session.token });
  }
}
// A fresh token for file uploads and downloads (the query renews an expired one).
const token = async () => { await db('profiles?select=id&limit=1'); return session.token; };
// A change that must touch exactly one visible row, so a refused change is not reported as saved.
async function change(path, method, body) {
  const rows = await db(path, { method, body, prefer: 'return=representation' });
  if (!rows.length) throw new Error('Nothing was changed. You may not have permission.');
}
// A short message confirming that something was saved.
function saved(text = 'Saved') {
  document.querySelector('.saved-toast')?.remove();
  const toast = el('div', { className: 'saved-toast', role: 'status' }, '✓ ' + text);
  document.body.append(toast);
  setTimeout(() => toast.remove(), 3000);
}
// Called after each successful change, so it also confirms it on screen.
const log = (action, ref) => {
  saved(action.charAt(0).toUpperCase() + action.slice(1).replace('quote_requests', 'request').replace(/_/g, ' '));
  return db('staff_activity', { method: 'POST', body: { actor: session.email, action, ref } }).catch(() => {});
};

const run = async (action) => {
  message.textContent = '';
  try { await action(); } catch (e) { message.textContent = plainError(e); }
};
const onSubmit = (form, action) => {
  let busy = false;
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    busy = true;
    const data = new FormData(form);
    const restore = busyButton(e.submitter);
    await run(() => action(data));
    restore();
    busy = false;
  };
  return form;
};

/* New work alerts: checked every 30 seconds while the portal is open. */
let watcher = null;
let known = null; // what was already waiting
let waiting = { requests: 0, bookings: 0 };

function showCounts() {
  app.querySelectorAll('.portal-tab[data-tab]').forEach((b) => { if (waiting[b.dataset.tab]) b.dataset.count = waiting[b.dataset.tab]; else delete b.dataset.count; });
  const total = waiting.requests + waiting.bookings;
  document.title = (total ? `(${total}) ` : '') + 'Staff portal | TripnTravel';
}

function announce(name, text) {
  document.querySelector('.alert-toast')?.remove();
  const toast = button(text + ' · View', () => { toast.remove(); tab = name; return run(draw); }, 'alert-toast');
  toast.setAttribute('role', 'status');
  document.body.append(toast);
  if (window.Notification?.permission === 'granted') new Notification('TripnTravel', { body: text });
}

async function watch() {
  const [requests, open, offers] = await Promise.all([
    db('quote_requests?select=id&status=eq.new&limit=200'),
    db('bookings?select=id,status&status=in.(quote_requested,payment_review)&limit=200'),
    db('booking_offers?select=booking_id,options&limit=500').catch(() => []),
  ]);
  // Once options are sent, we are waiting for the customer, not the staff.
  const quoted = new Set(offers.filter((o) => o.options?.length).map((o) => o.booking_id));
  const bookings = open.filter((b) => b.status !== 'quote_requested' || !quoted.has(b.id));
  const now = [...requests.map((r) => 'r:' + r.id), ...bookings.map((b) => `b:${b.id}:${b.status}`)];
  const fresh = known ? now.filter((k) => !known.has(k)) : [];
  known = new Set(now);
  waiting = { requests: requests.length, bookings: bookings.length };
  showCounts();
  if (fresh.some((k) => k.startsWith('b:'))) announce('bookings', fresh.some((k) => k.endsWith(':payment_review')) ? 'A payment receipt arrived' : 'New booking request');
  else if (fresh.length) announce('requests', 'New request');
}

function signIn() {
  app.replaceChildren(onSubmit(el('form', { className: 'box narrow' },
    el('h3', {}, 'Staff sign in'),
    el('p', { className: 'note' }, 'For TripnTravel staff only.'),
    field('Staff email', { name: 'email', type: 'email', required: true, autocomplete: 'username' }),
    el('label', {}, 'Password', revealable(el('input', { name: 'password', type: 'password', required: true, autocomplete: 'current-password', ariaLabel: 'Password' }))),
    el('button', { className: 'btn' }, 'Sign in'),
    button('Forgot password?', forgotPassword, 'textlink'),
    el('p', { className: 'note' }, 'Are you a customer? ', el('a', { href: '/account/' }, 'Go to My account')),
  ), async (v) => {
    keep(await request('/auth/v1/token?grant_type=password', { method: 'POST', body: { email: v.get('email'), password: v.get('password') } }));
    await boot();
  }));
  focusFirst(app);
}

// The emailed link opens the account page, which asks for the new password.
function forgotPassword() {
  message.textContent = '';
  const back = () => { message.textContent = ''; signIn(); };
  app.replaceChildren(onSubmit(el('form', { className: 'box narrow' },
    el('h3', {}, 'Reset your password'),
    field('Staff email', { name: 'email', type: 'email', required: true, autocomplete: 'username' }),
    el('button', { className: 'btn' }, 'Email me a reset link'),
    button('Back to sign in', back, 'textlink'),
  ), async (v) => {
    try {
      await request('/auth/v1/recover?redirect_to=' + encodeURIComponent(location.origin + '/account/'), { method: 'POST', body: { email: v.get('email') } });
    } catch (e) {
      throw e.status === 429 ? new Error('Too many emails. Please wait a while and try again.') : e;
    }
    app.replaceChildren(el('div', { className: 'box narrow', role: 'status' },
      el('h3', {}, 'Check your email'),
      el('p', {}, 'If that address has an account, a reset link is on its way. After choosing a new password, come back here to sign in.'),
      button('Back to sign in', back)));
  }));
}

async function signOut() {
  leave();
  // Only this browser: other devices and a customer sign-in stay signed in.
  await request('/auth/v1/logout?scope=local', { method: 'POST', token: session.token }).catch(() => {});
  keep(null);
  signIn();
}

// Which automatic tasks are finished once a booking or request reaches a stage.
const FINISHED = {
  options_sent: ['Send price'],
  quoted: ['Contact customer'],
  paid: ['Contact customer'],
  completed: ['Contact customer'],
  pending_payment: ['Send price', 'Send bank details', 'Check payment'],
  payment_review: ['Send price', 'Send bank details'],
  confirmed: ['Send price', 'Send bank details', 'Check payment'],
  cancelled: ['Send price', 'Send bank details', 'Check payment', 'Contact customer'],
};
async function finishTasks(ref, stage) {
  if (!ref || !FINISHED[stage]) return;
  const titles = FINISHED[stage].map((what) => `"${what}: ${ref}"`).join(',');
  // The booking is already saved, so a task problem is not reported as a failed save.
  await db(`staff_tasks?status=neq.done&created_by=eq.automatic&title=in.(${encodeURIComponent(titles)})`, { method: 'PATCH', body: { status: 'done' } }).catch(() => {});
}

// Status buttons above a list, with a count on each.
function filterBar(name, statuses, rows) {
  return el('div', { className: 'chips', role: 'group', ariaLabel: 'Show' }, ...['all', ...statuses].map((s) => {
    const n = s === 'all' ? rows.length : rows.filter((r) => r.status === s).length;
    const chip = button(`${capital(words(s))} ${n}`, () => { filters[name] = s; return run(draw); }, 'chip');
    chip.setAttribute('aria-pressed', String(filters[name] === s));
    return chip;
  }));
}
const filtered = (name, rows) => rows.filter((r) => filters[name] === 'all' || r.status === filters[name]);

// Booking money by stage, from the bookings loaded (the newest 200).
function moneyTotals(rows) {
  return el('div', { className: 'summary' }, ...[['Confirmed', 'confirmed'], ['Receipts to check', 'payment_review'], ['Awaiting payment', 'pending_payment']].map(([label, status]) => {
    const total = rows.filter((r) => r.status === status).reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
    return el('div', {}, el('b', {}, 'PKR ' + total.toLocaleString('en-PK')), el('span', {}, label));
  }));
}

function requestCard(row) {
  const status = choose(REQUEST_STATUS, row.status, { ariaLabel: 'Status' });
  const digits = String(row.phone || '').replace(/\D/g, '').replace(/^00/, '').replace(/^0/, '92');
  return el('article', { className: 'box' },
    el('div', { className: 'card-head' }, el('h3', {}, row.ref || 'No reference'), el('span', { className: 'badge' }, capital(words(row.status)))),
    ...[[row.service, row.name].filter(Boolean).join(' · '), row.email, row.company, row.details].filter(Boolean).map((l) => el('p', { className: 'pre' }, l)),
    el('p', { className: 'note' }, 'Received ' + when(row.created_at)),
    el('div', { className: 'row' },
      digits ? el('a', { className: 'btn ghost', href: 'https://wa.me/' + digits, target: '_blank', rel: 'noopener' }, 'WhatsApp ' + row.phone) : '',
      status,
      button('Save status', () => run(async () => {
        await change('quote_requests?id=eq.' + row.id, 'PATCH', { status: status.value });
        await log('quote_requests status: ' + status.value, row.ref);
        await finishTasks(row.ref, status.value);
        await draw();
      }))));
}

function packageForm(p) {
  const close = () => { editing = null; return run(draw); };
  const price = moneyInput(p.price || '');
  price.required = true;
  const picture = el('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp' });
  const preview = el('img', { className: 'package-pic', alt: 'Package picture', hidden: !p.image_url, src: p.image_url || '' });
  const remove = el('input', { type: 'checkbox' });
  picture.onchange = () => {
    URL.revokeObjectURL(preview.src);
    const file = picture.files[0];
    preview.src = file ? URL.createObjectURL(file) : p.image_url || '';
    preview.hidden = !file && !p.image_url;
    remove.checked = false;
  };
  return onSubmit(el('form', { className: 'box editor' },
    el('h3', {}, p.id ? 'Edit package' : 'New package'),
    el('div', { className: 'fields' },
      el('label', {}, 'Type', choose(['umrah', 'tour', 'visa', 'hotel', 'insurance'], p.type || 'umrah', { name: 'type' })),
      field('Name', { name: 'title', value: p.title || '', required: true }),
      field('Location', { name: 'location', value: p.location || '' }),
      field('Duration', { name: 'duration', value: p.duration || '', placeholder: '15 days' }),
      el('label', {}, 'Price per person (PKR)', price)),
    field('What is included (separate with commas)', { name: 'includes', value: (p.includes || []).join(', ') }),
    field('Departure dates (like 2027-01-23, separate with commas; leave empty if any date)', { name: 'departures', value: (p.departures || []).join(', ') }),
    el('label', {}, 'Extra details, one per line (room prices, hotels, notes)', el('textarea', { name: 'highlights', rows: 4, value: (p.highlights || []).join('\n') })),
    el('label', {}, 'Picture (JPG, PNG or WebP, wide photos look best)', picture),
    preview,
    p.image_url ? el('label', { className: 'check' }, remove, 'Remove this picture') : '',
    el('label', { className: 'check' }, el('input', { type: 'checkbox', name: 'active', checked: Boolean(p.active) }), 'Show to customers (website updates at the next build)'),
    el('div', { className: 'row' }, el('button', { className: 'btn' }, p.id ? 'Save changes' : 'Add package'), button('Cancel', close, 'btn ghost')),
  ), async (v) => {
    const body = {
      type: v.get('type'), title: v.get('title').trim(), location: v.get('location').trim(), duration: v.get('duration').trim(),
      price: amountOf(price), includes: v.get('includes').split(',').map((s) => s.trim()).filter(Boolean), active: v.has('active'),
      departures: v.get('departures').split(',').map((s) => s.trim()).filter(Boolean).sort(),
      highlights: v.get('highlights').split('\n').map((s) => s.trim()).filter(Boolean),
    };
    if (!(body.price > 0)) throw new Error('Enter a price above zero.');
    if (body.departures.some((d) => !/^\d{4}-\d{2}-\d{2}$/.test(d))) throw new Error('Write each date as year-month-day, like 2027-01-23.');
    if (picture.files[0]) body.image_url = await uploadPicture(token, picture.files[0]);
    else if (remove.checked) body.image_url = null;
    await change(p.id ? 'products?id=eq.' + p.id : 'products', p.id ? 'PATCH' : 'POST', body);
    await log('package saved: ' + body.title);
    editing = null;
    await draw();
  });
}

// Line icons drawn in the button's text colour.
const ICONS = {
  edit: 'M12 20h9 M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z',
  delete: 'M3 6h18 M8 6V4h8v2 M19 6l-1 14H6L5 6 M10 11v5 M14 11v5',
};
// The label is read aloud by screen readers and shown when the mouse rests on the icon.
function iconButton(name, label, onclick, cls) {
  const b = button('', onclick, 'icon-btn ' + cls);
  const draw24 = (tag, attrs) => {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, v));
    return node;
  };
  const svg = draw24('svg', { viewBox: '0 0 24 24', width: 20, height: 20, fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' });
  svg.append(draw24('path', { d: ICONS[name] }));
  b.append(svg);
  b.title = label.split(' ')[0];
  b.ariaLabel = label;
  return b;
}

function packageCard(p) {
  // The badge shows the state; on hover or keyboard focus it offers the change.
  const toggle = button('', () => run(async () => {
    await change('products?id=eq.' + p.id, 'PATCH', { active: !p.active });
    await log(`package ${p.active ? 'hidden' : 'shown'}: ${p.title}`);
    await draw();
  }), p.active ? 'badge toggle' : 'badge off toggle');
  toggle.append(el('span', { className: 'now' }, p.active ? 'Showing' : 'Hidden'), el('span', { className: 'next' }, p.active ? 'Hide' : 'Show'));
  toggle.ariaLabel = `${p.active ? 'Showing. Hide' : 'Hidden. Show'} ${p.title}`;
  return el('article', { className: 'box' },
    p.image_url ? el('img', { className: 'package-pic', src: p.image_url, alt: p.title, loading: 'lazy' }) : '',
    el('div', { className: 'card-head' }, el('h3', {}, p.title), toggle),
    el('p', {}, el('b', {}, 'PKR ' + Number(p.price).toLocaleString('en-PK')), ' per person'),
    el('p', { className: 'note' }, [capital(p.type), p.location, p.duration].filter(Boolean).join(' · ')),
    el('p', {}, (p.includes || []).join(', ')),
    p.departures?.length ? el('p', { className: 'note' },
      (p.departures.every((d) => d < new Date().toLocaleDateString('en-CA')) ? 'Dates passed (not shown on the website): ' : 'Departs: ') + p.departures.join(', ')) : '',
    el('div', { className: 'row' },
      iconButton('edit', `Edit ${p.title}`, () => { editing = p.id; return run(draw); }, 'edit'),
      iconButton('delete', `Delete ${p.title}`, () => confirm(`Delete "${p.title}"?`) && run(async () => {
        await change('products?id=eq.' + p.id, 'DELETE');
        await log('package deleted: ' + p.title);
        await draw();
      }), 'delete')));
}

function taskCard(t) {
  const today = new Date().toLocaleDateString('en-CA');
  const late = t.due && t.due < today && t.status !== 'done';
  const move = (status) => run(async () => {
    if (status === 'done' && t.title.startsWith('Send price: ') && /^TT-[A-Z0-9]{6}$/.test(t.ref)) {
      const [booking] = await db('bookings?select=id,status&ref=eq.' + t.ref);
      const offers = booking?.status === 'quote_requested' ? await db('booking_offers?select=options&booking_id=eq.' + booking.id).catch(() => []) : null;
      if (offers && !offers[0]?.options?.length
        && !confirm('No price has been sent for this booking, so it stays on the Bookings badge. Mark the task done anyway?')) return;
    }
    await change('staff_tasks?id=eq.' + t.id, 'PATCH', { status });
    saved('Task moved to ' + TASK_COLUMNS.find(([id]) => id === status)[1]);
    // Close the booking opened from this task.
    if (status === 'done' && opened && t.title.includes(opened)) opened = null;
    await draw();
  });
  // Automatic tasks store the reference; a typed task may only mention it in the title.
  const ref = /TT-[A-Z0-9]{6}/.exec(`${t.ref || ''} ${t.title}`.toUpperCase())?.[0];
  return el('article', { className: 'task' },
    el('b', {}, t.title),
    el('div', { className: 'task-meta' },
      t.priority && t.priority !== 'normal' ? el('span', { className: 'badge ' + (t.priority === 'high' ? 'high' : 'off') }, capital(t.priority)) : '',
      t.assignee ? el('span', {}, t.assignee.split('@')[0]) : '',
      t.due ? el('span', { className: late ? 'late' : '' }, (late ? 'Overdue ' : 'Due ') + t.due) : ''),
    el('div', { className: 'row' },
      ref ? button('Do it', () => { opened = ref; return run(draw); }, 'chip') : '',
      ...TASK_COLUMNS.filter(([id]) => id !== t.status).map(([id, label]) => button('→ ' + label, () => move(id), 'chip')),
      iconButton('delete', 'Delete task', () => confirm('Delete this task?') && run(async () => { await change('staff_tasks?id=eq.' + t.id, 'DELETE'); await draw(); }), 'delete small')));
}

// Offers are missing until database/booking-offers.sql has been run.
async function loadOffers() {
  try {
    const offers = await db('booking_offers?select=*&order=updated_at.desc&limit=500');
    return { offers, offersReady: true, lastInstructions: offers.find((o) => o.payment_instructions)?.payment_instructions || '' };
  } catch (e) {
    if (e.status !== 404) throw e;
    return { offers: [], offersReady: false, lastInstructions: '' };
  }
}
const bookingFor = (b, { offers, offersReady, lastInstructions }) =>
  staffBookingCard(b, offers.find((o) => o.booking_id === b.id) || null, offersReady, lastInstructions, { db, change, log, run, redraw: draw, token, finishTasks });

// The booking or request a task is about, so the work can be done without leaving Tasks.
async function openedWork() {
  const [[booking], [enquiry]] = await Promise.all([
    db('bookings?select=*&ref=eq.' + opened),
    db('quote_requests?select=*&ref=eq.' + opened),
  ]);
  return el('section', { className: 'stack opened-work' },
    el('div', { className: 'toolbar' }, el('b', {}, 'Working on ' + opened), button('Close', () => { opened = null; return run(draw); }, 'btn ghost')),
    booking ? bookingFor(booking, await loadOffers()) : enquiry ? requestCard(enquiry) : empty('No booking or request has this reference.'));
}

const views = {
  async requests(box) {
    const rows = await db('quote_requests?select=*&order=created_at.desc&limit=200');
    const shown = filtered('requests', rows);
    box.replaceChildren(filterBar('requests', REQUEST_STATUS, rows),
      ...(shown.length ? shown.map(requestCard) : [empty(rows.length ? 'No requests with this status.' : 'No requests yet.')]));
  },

  async bookings(box) {
    const rows = await db('bookings?select=*&order=created_at.desc&limit=200');
    const offerData = await loadOffers();
    const shown = filtered('bookings', rows);
    box.replaceChildren(
      moneyTotals(rows),
      filterBar('bookings', BOOKING_STATUS, rows),
      offerData.offersReady ? '' : el('p', { className: 'note' }, 'To send flight options and e-tickets, run database/booking-offers.sql in Supabase.'),
      ...(shown.length ? shown.map((b) => bookingFor(b, offerData))
        : [empty(rows.length ? 'No bookings with this status.' : 'No bookings yet. Requests from signed-in customers appear here.')]));
  },

  async packages(box) {
    const rows = await db('products?select=*&order=created_at.desc');
    const current = editing === 'new' ? {} : rows.find((p) => p.id === editing);
    box.replaceChildren(
      el('div', { className: 'toolbar' },
        el('span', {}, `${rows.length} package${rows.length === 1 ? '' : 's'} · ${rows.filter((p) => p.active).length} showing to customers`),
        button('+ Add package', () => { editing = 'new'; return run(draw); })),
      current ? packageForm(current) : '',
      rows.length ? el('div', { className: 'cards' }, ...rows.filter((p) => p.id !== editing).map(packageCard)) : empty('No packages yet.'));
    if (current) box.querySelector('.editor [name=title]').focus();
  },

  async tasks(box) {
    const [rows, people] = await Promise.all([
      db('staff_tasks?select=*&order=created_at.desc'),
      db('staff_presence?select=email'),
    ]);
    const emails = [...new Set([session.email, ...people.map((p) => p.email)])];
    const add = onSubmit(el('form', { className: 'box task-add' },
      field('New task', { name: 'title', required: true, maxLength: 200, placeholder: 'What needs doing?' }),
      el('label', {}, 'Priority', choose(PRIORITIES, 'normal', { name: 'priority' })),
      el('label', {}, 'Assigned to', el('select', { name: 'assignee' }, el('option', { value: '' }, 'No one'), ...emails.map((e) => el('option', { value: e }, e.split('@')[0])))),
      field('Due date', { name: 'due', type: 'date' }),
      el('button', { className: 'btn' }, '+ Add task')),
    async (v) => {
      await change('staff_tasks', 'POST', { title: v.get('title').trim(), priority: v.get('priority'), assignee: v.get('assignee'), due: v.get('due'), created_by: session.email });
      await draw();
    });
    const work = opened ? await openedWork() : '';
    box.replaceChildren(add, work, el('div', { className: 'board' }, ...TASK_COLUMNS.map(([id, label]) => {
      const mine = rows.filter((t) => t.status === id);
      return el('section', { className: 'column ' + id },
        el('h3', {}, `${label} (${mine.length})`),
        ...(mine.length ? mine.map(taskCard) : [empty('Nothing here.')]));
    })));
    if (work) work.scrollIntoView({ block: 'nearest' });
  },

  async chat(box) {
    await chatView(box, (id) => { clearInterval(timer); timer = id; });
  },

  async profile(box) {
    const [me = {}] = await db('profiles?select=full_name,phone,position,details,created_at&id=eq.' + session.id);
    box.replaceChildren(onSubmit(el('form', { className: 'box profile-card' },
      el('h3', {}, 'My profile'),
      addPhotoPicker(profileHead(me.full_name, session.email, [me.position || 'No position set', memberSince(me.created_at)].filter(Boolean).join(' · ')), session.id, token),
      el('div', { className: 'two' },
        field('Full name', { name: 'full_name', maxLength: 100, autocomplete: 'name', value: me.full_name || '' }),
        field('Mobile / WhatsApp', { name: 'phone', type: 'tel', maxLength: 30, autocomplete: 'tel', placeholder: '03xx xxxxxxx', value: me.phone || '' })),
      profileFields(me.details, true),
      el('button', { className: 'btn' }, 'Save profile'),
    ), async (v) => {
      await db('rpc/update_my_profile', { method: 'POST', body: { p_full_name: v.get('full_name'), p_phone: v.get('phone') } });
      await db('rpc/update_my_profile_details', { method: 'POST', body: { p_details: detailsFrom(v) } });
      saved('Profile saved');
      await draw();
    }));
  },
};

async function draw() {
  clearInterval(timer);
  if (!views[tab]) tab = 'requests';
  sessionStorage.setItem(TAB_KEY, tab);
  const box = el('div', { className: 'stack' });
  const tabs = Object.keys(views).map((name) => {
    const b = button(capital(name), () => { tab = name; editing = null; opened = null; return run(draw); }, 'portal-tab');
    b.dataset.tab = name;
    if (name === tab) b.setAttribute('aria-current', 'page');
    return b;
  });
  app.replaceChildren(
    el('div', { className: 'portal-bar' },
      el('nav', { ariaLabel: 'Portal' }, ...tabs),
      window.Notification?.permission === 'default'
        ? button('Turn on alerts', async (e) => { const b = e.currentTarget; await Notification.requestPermission(); b.remove(); }, 'chip') : '',
      el('span', { className: 'note' }, session.email),
      button('Sign out', () => run(signOut), 'textlink')),
    box);
  showCounts();
  // Recount straight away after a change, instead of waiting for the next check.
  if (watcher) watch().catch(() => {});
  await views[tab](box);
}

async function boot() {
  const [profile] = await db('profiles?select=is_admin&id=eq.' + session.id);
  if (!profile?.is_admin) {
    await signOut();
    throw new Error('This account does not have staff access.');
  }
  startChat({ db, token, run, me: () => session.email });
  await draw();
  clearInterval(watcher);
  known = null;
  const check = () => watch().catch(() => {});
  check();
  watcher = setInterval(check, 30000);
}

// The logo is the portal's home button: back to the first tab, without reloading.
document.querySelector('.head .logo').addEventListener('click', (e) => {
  // Signed out, or opening in a new tab: let the link work as usual.
  if (!app.querySelector('.portal-bar') || e.ctrlKey || e.metaKey || e.shiftKey) return;
  e.preventDefault();
  tab = 'requests';
  editing = null;
  opened = null;
  window.scrollTo({ top: 0 });
  run(draw);
});

if (session) run(boot).then(() => { if (!app.children.length) signIn(); });
else signIn();
