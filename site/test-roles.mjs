// Every staff role tries every action straight on the server, so a hidden button is never the only protection.
// Only for a private copy: it makes test people and bookings in that copy's database. Start a local-mode server and run:
//   TEST_BASE_URL=http://localhost:3200 TEST_DB=./data/test.db node test-roles.mjs
import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';

const base = process.env.TEST_BASE_URL || 'http://localhost:3200';
if (!process.env.TEST_DB || !/^http:\/\/(localhost|127\.0\.0\.1)(:|$)/.test(base)) {
  console.log('Set TEST_DB to the database of a private copy on this computer. Nothing was tested.');
  process.exit(1);
}
const db = new DatabaseSync(process.env.TEST_DB, { timeout: 5000 });
const api = `${base}/api/local`;
let failed = 0;
let passed = 0;
const check = (name, ok, detail = '') => {
  if (ok) passed++;
  else {
    failed++;
    console.log(`FAIL  ${name}  -> ${detail}`);
  }
};

const call = async (who, path, method = 'GET', body = undefined, headers = {}) => {
  const raw = body instanceof Uint8Array;
  const res = await fetch(api + path, {
    method,
    headers: {
      ...(raw ? {} : { 'Content-Type': 'application/json' }),
      ...(who?.token ? { Authorization: `Bearer ${who.token}` } : {}),
      Prefer: 'return=representation',
      ...headers,
    },
    body: body === undefined ? undefined : raw ? body : JSON.stringify(body),
  });
  const text = await res.text();
  let data = text;
  try {
    data = JSON.parse(text);
  } catch {}
  return { status: res.status, data };
};

// The table the owner agreed to: see, work, pay, cancel, make receipts, all receipts, packages, reviews, coupons.
const T = {
  owner: 'see work pay cancel make all packages reviews coupons',
  CEO: 'see work pay cancel make all packages reviews coupons',
  Manager: 'see work pay cancel make all packages reviews coupons',
  Accounts: 'see pay cancel make all',
  Sales: 'see work make',
  Operations: 'see work packages',
  Ticketing: 'see work',
  Visa: 'see work',
  'Umrah & tours': 'see work',
  'Front desk': 'see make',
  Marketing: 'packages reviews coupons',
  Trainee: 'see',
  'Customer support': 'see work reviews',
  'Web developer & graphic designer': 'packages reviews',
  'No role': '',
  'Made-up role': '',
  constructor: '',
  customer: null,
  visitor: null,
};

const stamp = Date.now();
const password = crypto.randomBytes(12).toString('base64url');
async function person(name, i) {
  const email = `role${i}-${stamp}@example.test`;
  // Made straight in the database: the sign-up form allows only a few new accounts at a time.
  const { hash } = person;
  const id = crypto.randomUUID();
  db.prepare("INSERT INTO users (id, email, password_hash, confirmed_at) VALUES (?, ?, ?, '2027-01-01')").run(id, email, hash);
  db.prepare('INSERT INTO profiles (id, full_name, is_admin, is_owner, position) VALUES (?, ?, ?, ?, ?)').run(
    id, name, name === 'customer' ? 0 : 1, name === 'owner' ? 1 : 0,
    ['owner', 'customer', 'No role'].includes(name) ? null : name,
  );
  const signed = await call(null, '/auth/v1/token/?grant_type=password', 'POST', { email, password });
  return { name, id, email, token: signed.data?.access_token };
}

const first = `role-first-${stamp}@example.test`;
const up = await call(null, '/auth/v1/signup/', 'POST', { email: first, password, data: { full_name: 'First' } });
person.hash = db.prepare('SELECT password_hash FROM users WHERE email = ?').get(first)?.password_hash;
check('a test account can be made', Boolean(person.hash), JSON.stringify(up));

const people = {};
await Promise.all(Object.keys(T).filter((n) => n !== 'visitor').map(async (n, i) => (people[n] = await person(n, i))));
people.visitor = null;
for (const n of Object.keys(T)) if (n !== 'visitor') check(`${n} signs in`, Boolean(people[n].token));
const customer = people.customer;

const ref = () => `TT-${Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[crypto.randomInt(32)]).join('')}`;
const booking = (status, extra = {}) => {
  const row = { id: crypto.randomUUID(), ref: ref(), amount: 100000, details: '{}', ...extra };
  db.prepare(
    `INSERT INTO bookings (id, user_id, ref, product_type, product_title, travellers, lead_name, phone, amount, status, details, receipt_path, payment_method)
     VALUES (?, ?, ?, 'flight', 'Role test', 1, 'Test', '03001112233', ?, ?, ?, ?, ?)`,
  ).run(row.id, customer.id, row.ref, row.amount, status, row.details, row.receipt ?? null, row.receipt ? 'Bank transfer' : null);
  return row;
};
const request = (service = 'Visa', status = 'new') => {
  const row = { id: crypto.randomUUID(), ref: ref() };
  db.prepare("INSERT INTO quote_requests (id, ref, status, service, name, phone, details, created_at) VALUES (?, ?, ?, ?, 'T', '03001112233', 'x', ?)").run(
    row.id, row.ref, status, service, new Date().toISOString(),
  );
  return row;
};
const read = (table, id) => db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(id);

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const receiptPath = `${customer.id}/receipts/role-${stamp}.png`;
check('the customer uploads a receipt', (await call(customer, `/storage/v1/object/documents/${receiptPath}`, 'POST', png, { 'Content-Type': 'image/png' })).status === 200);
const productId = db.prepare('SELECT id FROM products LIMIT 1').get().id;
const hiddenPackage = () => {
  const id = crypto.randomUUID();
  db.prepare("INSERT INTO products (id, type, title, price, active, created_at) VALUES (?, 'tour', 'Hidden role test', 1000, 0, '2020-01-01')").run(id);
  return id;
};
const ownerTicket = `${customer.id}/tickets/base-${stamp}.pdf`;
await call(people.owner, `/storage/v1/object/documents/${ownerTicket}`, 'POST', Buffer.from('%PDF-1.4'), { 'Content-Type': 'application/pdf' });
const accountsSale = await call(people.Accounts, '/rest/v1/rpc/pos_create_sale/', 'POST', {
  p_name: 'A', p_phone: '', p_items: [{ title: 'x', qty: 1, price: 1000 }], p_discount: 0, p_paid: 100, p_method: 'Cash', p_note: '',
});
check('Accounts makes the first receipt', accountsSale.status === 200, JSON.stringify(accountsSale));

async function tryAll(name) {
  const who = people[name];
  const has = new Set((T[name] ?? '').split(' ').filter(Boolean));
  const staff = T[name] !== null;
  const hidden = hiddenPackage();
  const may = (label, allowed, ok, r) => check(`${name}: ${allowed ? 'can' : 'cannot'} ${label}`, ok === allowed, JSON.stringify(r ?? '').slice(0, 160));
  const patch = (table, row, body) => call(who, `/rest/v1/${table}/?id=eq.${row.id}`, 'PATCH', body);

  // Reading
  const b0 = booking('quote_requested');
  const list = async (path) => {
    const r = await call(who, `/rest/v1/${path}`);
    return Array.isArray(r.data) ? r.data : [];
  };
  const mine = name === 'customer';
  may('read a booking', has.has('see') || mine, (await list(`bookings/?select=*&id=eq.${b0.id}`)).length === 1);
  const q0 = request();
  may('read a request', has.has('see'), (await list(`quote_requests/?select=*&id=eq.${q0.id}`)).length === 1);
  may('read a customer profile', has.has('work') || mine, (await list(`profiles/?select=*&id=eq.${customer.id}`)).length === 1);
  if (who) check(`${name}: reads their own profile`, (await list(`profiles/?select=is_admin,is_owner,position&id=eq.${who.id}`)).length === 1);
  may('see hidden packages', has.has('packages'), (await list(`products/?select=id&id=eq.${hidden}`)).length === 1);
  may('read coupons', has.has('coupons'), (await call(who, '/rest/v1/coupons/?select=*')).status === 200);
  may('read the bank details', has.has('see'), (await call(who, '/rest/v1/payment_settings/?select=*')).status === 200);
  may('read the booking history', has.has('see'), (await call(who, '/rest/v1/staff_activity/?select=*&limit=1')).status === 200);
  may('open a receipt', has.has('work') || has.has('pay') || mine, (await call(who, `/storage/v1/object/authenticated/documents/${receiptPath}`)).status === 200);
  may('open a ticket', has.has('work') || mine, (await call(who, `/storage/v1/object/authenticated/documents/${ownerTicket}`)).status === 200);
  may('make a link to a ticket', has.has('work') || mine, (await call(who, `/storage/v1/object/sign/documents/${ownerTicket}`, 'POST', {})).status === 200);
  may('list customer files', has.has('work') || mine, (await call(who, '/storage/v1/object/list/documents', 'POST', { prefix: `${customer.id}/receipts` })).status === 200);

  // Moving a booking
  const move = async (label, from, to, allowed) => {
    const b = booking(from, { receipt: receiptPath });
    const r = await patch('bookings', b, { status: to });
    may(label, allowed, read('bookings', b.id).status === to, r);
  };
  await move('ask for payment', 'quote_requested', 'pending_payment', has.has('work') || has.has('pay'));
  await move('confirm a payment', 'payment_review', 'confirmed', has.has('pay'));
  await move('confirm without any receipt', 'pending_payment', 'confirmed', has.has('pay'));
  await move('refuse a payment', 'payment_review', 'pending_payment', has.has('pay'));
  await move('undo a confirmed payment', 'confirmed', 'quote_requested', has.has('pay'));
  await move('cancel a booking', 'quote_requested', 'cancelled', has.has('cancel'));
  await move('cancel a paid booking', 'confirmed', 'cancelled', has.has('cancel') && has.has('pay'));
  await move('bring back a cancelled booking', 'cancelled', 'quote_requested', has.has('cancel'));
  await move('write a made-up status', 'quote_requested', 'free', false);

  const price = async (label, status, allowed) => {
    const b = booking(status);
    const r = await patch('bookings', b, { amount: 5 });
    may(label, allowed, read('bookings', b.id).amount === 5, r);
  };
  await price('change the price before payment', 'pending_payment', has.has('work') || has.has('pay'));
  await price('change the price after a receipt', 'payment_review', has.has('pay'));
  await price('change the price after confirming', 'confirmed', has.has('pay'));
  // Two harmless steps in one request must not add up to a forbidden one.
  const trick = booking('payment_review', { receipt: receiptPath });
  await patch('bookings', trick, { status: 'payment_review', amount: 7 });
  may('hide a price change behind the same status', has.has('pay'), read('bookings', trick.id).amount === 7);

  const fixed = booking('pending_payment', { receipt: receiptPath });
  await patch('bookings', fixed, { receipt_path: 'other/receipts/x.png', payment_method: 'Cash', user_id: 'x' });
  const f = read('bookings', fixed.id);
  check(`${name}: cannot swap the receipt, the way it was paid or the customer`, f.receipt_path === receiptPath && f.payment_method === 'Bank transfer' && f.user_id === customer.id);
  const noted = booking('confirmed');
  await patch('bookings', noted, { details: { notice: { kind: 'x', message: 'Hello', at: 'now' } } });
  may('send a flight update', has.has('work'), read('bookings', noted.id).details.includes('Hello'));

  // Tickets
  const ticket = `${customer.id}/tickets/${stamp}-${Object.keys(T).indexOf(name)}.pdf`;
  const upload = await call(who, `/storage/v1/object/documents/${ticket}`, 'POST', Buffer.from('%PDF-1.4'), { 'Content-Type': 'application/pdf' });
  may('upload a ticket', has.has('work'), upload.status === 200, upload);
  const send = async (label, status, allowed) => {
    const b = booking(status);
    await call(who, '/rest/v1/booking_offers/?on_conflict=booking_id', 'POST', { booking_id: b.id, ticket_path: ownerTicket });
    may(label, allowed, Boolean(db.prepare('SELECT ticket_path FROM booking_offers WHERE booking_id = ?').get(b.id)?.ticket_path));
  };
  await send('send a ticket after payment', 'confirmed', has.has('work'));
  await send('send a ticket before the payment is confirmed', 'payment_review', has.has('work') && has.has('pay'));
  const early = booking('payment_review');
  await patch('bookings', early, { details: { ticket_link: { url: 'https://x' } } });
  may('put a ticket link on an unpaid booking', has.has('work') && has.has('pay'), read('bookings', early.id).details.includes('ticket_link'));
  const offer = booking('quote_requested');
  await call(who, '/rest/v1/booking_offers/?on_conflict=booking_id', 'POST', { booking_id: offer.id, options: [{ text: 'A', price: 9 }], chosen: null });
  may('send a price', has.has('work'), Boolean(db.prepare('SELECT 1 FROM booking_offers WHERE booking_id = ?').get(offer.id)));

  // Requests
  const ask = async (label, service, to, allowed) => {
    const q = request(service);
    await patch('quote_requests', q, { status: to });
    may(label, allowed, read('quote_requests', q.id).status === to);
  };
  await ask('answer a request', 'Visa', 'quoted', has.has('work'));
  await ask('mark a request paid', 'Visa', 'paid', has.has('pay'));
  await ask('finish a refund', 'Refund', 'completed', has.has('pay'));
  await ask('decline a refund', 'Refund', 'cancelled', has.has('pay'));
  await ask('write a made-up request status', 'Visa', 'free', false);
  const kept = request();
  await patch('quote_requests', kept, { status: 'quoted', phone: '000' });
  check(`${name}: cannot rewrite what the customer wrote`, read('quote_requests', kept.id).phone !== '000');

  // Receipts
  const sale = await call(who, '/rest/v1/rpc/pos_create_sale/', 'POST', {
    p_name: 'S', p_phone: '', p_items: [{ title: 'x', qty: 1, price: 1000 }], p_discount: 0, p_paid: 100, p_method: 'Cash', p_note: '',
  });
  may('make a receipt', has.has('make'), sale.status === 200, sale);
  const sales = await call(who, '/rest/v1/pos_sales/?select=id,sold_by');
  may('open the receipts', has.has('make'), sales.status === 200);
  may("see a colleague's receipt", has.has('all'), Array.isArray(sales.data) && sales.data.some((s) => s.id === accountsSale.data.id));
  if (has.has('make')) check(`${name}: sees their own receipt`, sales.data.some((s) => s.id === sale.data.id));
  const paid = await call(who, '/rest/v1/rpc/pos_receive_payment/', 'POST', { p_id: accountsSale.data.id, p_amount: 1, p_method: 'Cash' });
  may('add a later payment', has.has('all'), paid.status === 200, paid);
  const target = await call(people.owner, '/rest/v1/rpc/pos_create_sale/', 'POST', {
    p_name: 'V', p_phone: '', p_items: [{ title: 'x', qty: 1, price: 10 }], p_discount: 0, p_paid: 10, p_method: 'Cash', p_note: '',
  });
  await call(who, '/rest/v1/rpc/pos_void_sale/', 'POST', { p_id: target.data.id, p_reason: 'role test' });
  may('cancel a sale', has.has('cancel'), read('pos_sales', target.data.id).voided === 1);

  // Website content
  const added = await call(who, '/rest/v1/products/', 'POST', { title: `Role ${name}`, type: 'tour', price: 5, active: false });
  may('add a package', has.has('packages'), added.status === 201, added);
  const changed = await call(who, `/rest/v1/products/?id=eq.${hidden}`, 'PATCH', { location: name });
  may('change a package', has.has('packages'), read('products', hidden).location === name, changed);
  if (!has.has('packages')) {
    await call(who, `/rest/v1/products/?id=eq.${productId}`, 'DELETE');
    check(`${name}: cannot delete a package`, Boolean(read('products', productId)));
  }
  const pic = await call(who, `/storage/v1/object/media/packages/role-${stamp}.png`, 'POST', png, { 'Content-Type': 'image/png' });
  may('upload a package picture', has.has('packages'), pic.status === 200, pic);
  const code = `ROLE${Object.keys(T).indexOf(name)}`;
  await call(who, '/rest/v1/coupons/', 'POST', { code, percent: 5, active: false });
  may('add a coupon', has.has('coupons'), Boolean(db.prepare('SELECT 1 FROM coupons WHERE code = ?').get(code)));
  const review = crypto.randomUUID();
  db.prepare("INSERT INTO reviews (id, user_id, booking_id, name, rating, body, approved) VALUES (?, ?, ?, 'T', 5, 'Role test', 0)").run(review, customer.id, booking('confirmed').id);
  may('see waiting reviews', has.has('reviews') || mine, (await list(`reviews/?select=id&approved=eq.false`)).length > 0);
  await call(who, `/rest/v1/reviews/?id=eq.${review}&select=id`, 'PATCH', { approved: true });
  may('publish a review', has.has('reviews'), read('reviews', review).approved === 1);
  const poster = await fetch(`${base}/api/read-poster/`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(who ? { Authorization: `Bearer ${who.token}` } : {}) }, body: '{}' });
  may('use the poster reader', has.has('packages'), poster.status !== 403, poster.status);
  const refresh = await fetch(`${base}/api/refresh/`, { method: 'POST', headers: who ? { Authorization: `Bearer ${who.token}` } : {} });
  may('refresh the website', has.has('packages') || has.has('reviews'), refresh.status === 200, refresh.status);

  // Owner only, whatever the role says
  const owner = name === 'owner';
  const bank = await call(who, '/rest/v1/payment_settings/?on_conflict=id', 'POST', { id: true, fields: {} }, { Prefer: 'resolution=merge-duplicates' });
  may('change the bank details', owner, bank.status < 300, bank);
  const phone = await call(who, '/rest/v1/business_settings/?id=eq.1', 'PATCH', {});
  may('change the business phone', owner, phone.status < 300, phone);
  may('open the staff list', owner, (await call(who, '/rest/v1/rpc/staff_list/', 'POST', {})).status === 200);
  if (who && !owner) {
    await call(who, '/rest/v1/rpc/set_staff/', 'POST', { p_email: who.email, p_level: 'owner', p_position: 'Manager' });
    await call(who, `/rest/v1/profiles/?id=eq.${who.id}`, 'PATCH', { position: 'Manager', is_owner: true, is_admin: true });
    await call(who, '/rest/v1/rpc/update_my_profile/', 'POST', { p_full_name: name, p_phone: '', position: 'Manager', is_owner: true });
    await call(who, '/rest/v1/rpc/update_my_profile_details/', 'POST', { p_details: { position: 'Manager' }, position: 'Manager' });
    const now = db.prepare('SELECT is_admin, is_owner, position FROM profiles WHERE id = ?').get(who.id);
    const wanted = ['customer', 'No role'].includes(name) ? null : name;
    check(`${name}: cannot give themselves another role`, now.is_owner === 0 && now.position === wanted && now.is_admin === (name === 'customer' ? 0 : 1), JSON.stringify(now));
  }

  // Everyone on the staff
  const task = await call(who, '/rest/v1/staff_tasks/', 'POST', { title: 'Role test' });
  may('add a task', staff, task.status === 201, task);
  may('read the chat', staff, (await call(who, '/rest/v1/staff_messages/?select=id&limit=1')).status === 200);

  // Their own order: only those who work on bookings may write a price. Everyone else pays the website's price.
  if (who) {
    const own = ref();
    const r = await call(who, '/rest/v1/bookings/', 'POST', { ref: own, product_type: 'flight', product_title: 'Own', status: 'confirmed', amount: 1, travellers: 1, lead_name: 'x', phone: '1', details: {} });
    const row = db.prepare('SELECT status FROM bookings WHERE ref = ?').get(own);
    may('add a booking that is already confirmed', has.has('work') && has.has('pay'), row?.status === 'confirmed', r);
  }
}
for (const group of [['owner', 'CEO', 'Manager', 'Accounts', 'Sales'], ['Operations', 'Visa', 'Customer support', 'Web developer & graphic designer', 'No role'], ['Ticketing', 'Umrah & tours', 'Front desk', 'Marketing', 'Trainee'], ['Made-up role', 'constructor', 'customer', 'visitor']]) {
  await Promise.all(group.map((n) => tryAll(n).catch((e) => check(`${n}: the test itself`, false, e.stack))));
}

// A role taken away counts at once, without signing out.
db.prepare("UPDATE profiles SET position = 'Visa' WHERE id = ?").run(people.Manager.id);
const after = booking('payment_review');
await call(people.Manager, `/rest/v1/bookings/?id=eq.${after.id}`, 'PATCH', { status: 'confirmed' });
check('a changed role counts at once', read('bookings', after.id).status === 'payment_review');

// A role the owner made before a built-in one of that name existed still opens only what the owner ticked.
db.prepare("INSERT INTO staff_roles (name, rights) VALUES ('Trainee', '[\"packages\"]')").run();
const traineeSees = async () => (await call(people.Trainee, `/rest/v1/bookings/?select=id&id=eq.${after.id}`)).data?.length === 1;
check('the role of the owner counts before the built-in one', !(await traineeSees()));
const kept = await call(people.owner, '/rest/v1/rpc/save_staff_role/', 'POST', { p_old: 'Trainee', p_name: 'Trainee', p_rights: ['seeBookings', 'packages'] });
check('the owner can still change that role', kept.status === 200 && (await traineeSees()), JSON.stringify(kept));
db.prepare("DELETE FROM staff_roles WHERE name = 'Trainee'").run();

// An owner adds a role. Nobody else can, and it opens exactly what was ticked.
const rpc = (who, fn, body = {}) => call(who, `/rest/v1/rpc/${fn}/`, 'POST', body);
const roleName = `Ticketing ${stamp}`;
for (const n of ['CEO', 'Manager', 'customer', 'visitor']) {
  for (const [fn, body] of [
    ['staff_roles', {}],
    ['save_staff_role', { p_name: 'Sneaky', p_rights: ['payments'] }],
    ['delete_staff_role', { p_old: 'Sneaky' }],
    ['edit_staff', { p_id: people.Visa.id, p_name: 'Changed' }],
  ]) {
    const r = await rpc(people[n], fn, body);
    check(`${n} cannot use ${fn}`, r.status === 401 || r.status === 403, JSON.stringify(r));
  }
}
check('no role was added by them', !db.prepare("SELECT 1 FROM staff_roles WHERE name = 'Sneaky'").get());
check('no name was changed by them', read('profiles', people.Visa.id).full_name === 'Visa');
for (const [label, body] of [
  ['a built-in name', { p_name: 'manager', p_rights: ['packages'] }],
  ['no name', { p_name: ' ', p_rights: ['packages'] }],
  ['nothing ticked', { p_name: 'Empty', p_rights: [] }],
  ['only made-up rights', { p_name: 'Empty', p_rights: ['owner', 'constructor'] }],
  ['markup in the name', { p_name: '<b>x</b>', p_rights: ['packages'] }],
]) {
  const r = await rpc(people.owner, 'save_staff_role', body);
  check(`a role with ${label} is refused`, r.status === 400, JSON.stringify(r));
}
const made = await rpc(people.owner, 'save_staff_role', { p_name: roleName, p_rights: ['bookings'] });
check('an owner adds a role', made.status === 200, JSON.stringify(made));
const again = await rpc(people.owner, 'save_staff_role', { p_name: roleName.toUpperCase(), p_rights: ['payments'] });
check('the same name twice is refused', again.status === 400, JSON.stringify(again));
const holder = people['Made-up role'];
const given = await rpc(people.owner, 'set_staff', { p_email: holder.email, p_level: 'staff', p_position: roleName, p_role_only: true, p_from: 'staff' });
check('an owner gives the new role', given.status === 200, JSON.stringify(given));
const ownProfile = async () => (await call(holder, `/rest/v1/profiles/?select=is_admin,position&id=eq.${holder.id}`)).data?.[0];
check('the portal hears what the role opens', JSON.stringify((await ownProfile())?.role_rights) === '["seeBookings","bookings"]', JSON.stringify(await ownProfile()));
const seen = booking('payment_review');
const sees = async () => (await call(holder, `/rest/v1/bookings/?select=id&id=eq.${seen.id}`)).data?.length === 1;
const confirmIt = () => call(holder, `/rest/v1/bookings/?id=eq.${seen.id}`, 'PATCH', { status: 'confirmed' });
check('the new role sees bookings', await sees());
await confirmIt();
check('the new role cannot confirm a payment', read('bookings', seen.id).status === 'payment_review');
const newName = `Money ${stamp}`;
const renamed = await rpc(people.owner, 'save_staff_role', { p_old: roleName, p_name: newName, p_rights: ['payments'] });
check('an owner renames and changes the role', renamed.status === 200, JSON.stringify(renamed));
check('the person keeps the renamed role', read('profiles', holder.id).position === newName);
await confirmIt();
check('the changed role counts at once', read('bookings', seen.id).status === 'confirmed');
const used = await rpc(people.owner, 'delete_staff_role', { p_old: newName });
check('a role in use is not deleted', used.status === 409 && used.data?.message.includes(holder.email), JSON.stringify(used));
await rpc(people.owner, 'set_staff', { p_email: holder.email, p_level: 'staff', p_position: '', p_role_only: true, p_from: 'staff' });
check('without the role nothing is open', !(await sees()));
const dropped = await rpc(people.owner, 'delete_staff_role', { p_old: newName });
check('an unused role is deleted', dropped.status === 200 && !db.prepare('SELECT 1 FROM staff_roles WHERE name = ?').get(newName), JSON.stringify(dropped));

// The owner edits a name and phone, sees who accepted, and cannot touch a customer's own details.
const edited = await rpc(people.owner, 'edit_staff', { p_id: people.Visa.id, p_name: ' Ayesha  Khan ', p_phone: '0300 1112233' });
const visaNow = read('profiles', people.Visa.id);
check('an owner edits name and phone', edited.status === 200 && visaNow.full_name === 'Ayesha Khan' && visaNow.phone === '0300 1112233', JSON.stringify(visaNow));
const badPhone = await rpc(people.owner, 'edit_staff', { p_id: people.Visa.id, p_name: 'A', p_phone: 'call me' });
check('a phone with letters is refused', badPhone.status === 400, JSON.stringify(badPhone));
const notStaff = await rpc(people.owner, 'edit_staff', { p_id: customer.id, p_name: 'X', p_phone: '' });
check('a customer cannot be edited as staff', notStaff.status === 409 && read('profiles', customer.id).full_name === 'customer', JSON.stringify(notStaff));
const guest = { id: crypto.randomUUID(), email: `guest-${stamp}@example.test` };
db.prepare("INSERT INTO users (id, email, password_hash) VALUES (?, ?, '!')").run(guest.id, guest.email);
db.prepare('INSERT INTO profiles (id) VALUES (?)').run(guest.id);
const invite = db.prepare('INSERT OR REPLACE INTO staff_invites (user_id, level, position, invited_by, expires) VALUES (?, ?, ?, ?, ?)');
invite.run(guest.id, 'staff', 'Visa', people.owner.id, Date.now() + 86400000);
invite.run(customer.id, 'staff', 'Visa', people.owner.id, Date.now() - 1000);
await rpc(people.owner, 'edit_staff', { p_id: guest.id, p_name: 'Guest Name', p_phone: '' });
await rpc(people.owner, 'edit_staff', { p_id: customer.id, p_name: 'Taken', p_phone: '' });
check('an invited customer keeps their own name', read('profiles', customer.id).full_name === 'customer');
db.prepare("INSERT INTO staff_activity (id, actor, action) VALUES (?, ?, 'accepted the invite (staff)')").run(crypto.randomUUID(), people.Visa.email);
const list = (await rpc(people.owner, 'staff_list')).data;
const inList = (id) => list.find((r) => r.id === id) || {};
check('an open invite shows as waiting, with its name', inList(guest.id).invite === 'open' && inList(guest.id).full_name === 'Guest Name' && Boolean(inList(guest.id).sent_at), JSON.stringify(inList(guest.id)));
check('an old invite shows as ended, without the customer name', inList(customer.id).invite === 'expired' && inList(customer.id).full_name === null && !inList(customer.id).can_edit, JSON.stringify(inList(customer.id)));
check('an accepted invite shows its day', inList(people.Visa.id).invite === null && Boolean(inList(people.Visa.id).accepted_at), JSON.stringify(inList(people.Visa.id)));
db.prepare('DELETE FROM staff_invites WHERE user_id IN (?, ?)').run(guest.id, customer.id);

// A package needs a name and a price in whole rupees.
const plain = hiddenPackage();
for (const [label, body] of [['no name', { title: null }], ['an empty name', { title: ' ' }], ['no price', { price: null }], ['a price with paisa', { price: 99.5 }]]) {
  const r = await call(people.owner, `/rest/v1/products/?id=eq.${plain}`, 'PATCH', body);
  check(`a package with ${label} is refused`, r.status === 400, JSON.stringify(r));
}

// A customer cannot delete the account while staff still work on a refund. Afterwards everything goes, its tasks too.
const leaver = await person('customer', 99);
const askDelete = () => call(leaver, '/rest/v1/rpc/delete_my_account/', 'POST', {});
const refundRef = ref();
// Straight into the database: the site takes only so many requests an hour from one address.
db.prepare("INSERT INTO quote_requests (id, ref, status, service, name, email, phone, details, created_at) VALUES (?, ?, 'new', 'Refund', 'L', ?, '03001112233', 'x', ?)").run(
  crypto.randomUUID(), refundRef, leaver.email, new Date().toISOString(),
);
db.prepare("INSERT INTO staff_tasks (id, title, ref, created_by) VALUES (?, ?, ?, 'automatic')").run(crypto.randomUUID(), `Contact customer: ${refundRef}`, refundRef);
const tasks = () => db.prepare('SELECT COUNT(*) AS n FROM staff_tasks WHERE ref = ?').get(refundRef).n;
const early = await askDelete();
check('an open refund stops account deletion', early.status === 400 && /refund request in progress/.test(early.data?.message), JSON.stringify(early));
check('the refund request is still there', Boolean(db.prepare('SELECT 1 FROM quote_requests WHERE ref = ?').get(refundRef)));
db.prepare("UPDATE quote_requests SET status = 'completed' WHERE ref = ?").run(refundRef);
const gone = await askDelete();
check('the account can be deleted after the refund', gone.status === 200 && !read('users', leaver.id), JSON.stringify(gone));
check('its tasks are gone too', tasks() === 0);

console.log(failed ? `\n${failed} role check(s) failed, ${passed} passed` : `\nAll ${passed} role checks passed`);
process.exit(failed ? 1 : 0);
