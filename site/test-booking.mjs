// The buying rules: price, seats, dates, coupons and email addresses, tried straight on the server.
// Only for a private copy: it makes test packages, people and bookings. Run all server tests with: npm run test:server
import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';

const base = process.env.TEST_BASE_URL || '';
if (!process.env.TEST_DB || !/^http:\/\/(localhost|127\.0\.0\.1)(:|$)/.test(base)) {
  console.log('Set TEST_DB and TEST_BASE_URL to a private copy on this computer. Nothing was tested.');
  process.exit(1);
}
const db = new DatabaseSync(process.env.TEST_DB, { timeout: 5000 });
let failed = 0;
let passed = 0;
const check = (name, ok, got) => {
  if (ok) passed++;
  else {
    failed++;
    console.log(`FAIL  ${name}  -> ${JSON.stringify(got)}`);
  }
};
const call = async (token, path, method = 'GET', body = undefined) => {
  const res = await fetch(`${base}/api/local${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', Prefer: 'return=representation', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, data: await res.json().catch(() => null) };
};
const ref = () => `TT-${Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[crypto.randomInt(32)]).join('')}`;
// The date in Pakistan, as on the site.
const day = (n) => new Date(Date.now() + n * 86_400_000).toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });
const stamp = Date.now();
const password = crypto.randomBytes(12).toString('base64url');

const signUp = (email) => call(null, '/auth/v1/signup/', 'POST', { email, password });
async function person(name) {
  const email = `${name}-${stamp}@example.test`;
  await signUp(email);
  const { id } = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (name === 'owner') db.prepare('UPDATE profiles SET is_admin = 1, is_owner = 1 WHERE id = ?').run(id);
  const signed = await call(null, '/auth/v1/token/?grant_type=password', 'POST', { email, password });
  return { id, email, token: signed.data?.access_token };
}
const [buyer, buyer2, other, owner] = [await person('buyer'), await person('buyer2'), await person('other'), await person('owner')];
check('test people sign in', [buyer, buyer2, other, owner].every((p) => p.token));

const good = day(30);
const past = day(-3);
const pack = (extra = {}) => {
  const p = { id: `test-${crypto.randomUUID()}`, type: 'tour', title: 'Test trip', price: 1000, departures: [past, day(0), day(1), good], highlights: [], active: 1, seats: null, old: null, ...extra };
  db.prepare('INSERT INTO products (id, type, title, price, departures, highlights, active, seats_left, old_price) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
    p.id, p.type, p.title, p.price, JSON.stringify(p.departures), JSON.stringify(p.highlights), p.active, p.seats, p.old,
  );
  return p.id;
};
const buy = (who, id, { details = {}, ...extra } = {}) =>
  call(who.token, '/rest/v1/bookings/', 'POST', {
    ref: ref(), product_type: 'tour', product_title: 'x', lead_name: 'Test', phone: '03001112233', travellers: 2, travel_date: good,
    ...extra, details: { product_id: id, ...details },
  });
const refused = async (name, who, id, extra) => {
  const r = await buy(who, id, extra);
  check(`${name} is refused`, r.status === 400, r);
};

// The price and status come from the server, whatever the browser says.
const trip = pack();
const first = await buy(buyer, trip, { amount: 1, status: 'confirmed', product_title: 'Free trip' });
const row = first.data?.[0];
check('two people pay twice the package price', row?.amount === 2000, first);
check('a browser cannot confirm its own booking', row?.status === 'pending_payment', first);
check('the package name comes from the package', row?.product_title === 'Test trip', first);
await call(buyer.token, `/rest/v1/bookings/?id=eq.${row?.id}`, 'PATCH', { amount: 1, status: 'confirmed' });
const kept = db.prepare('SELECT amount, status FROM bookings WHERE id = ?').get(row?.id);
check('a customer cannot change the price or status later', kept?.amount === 2000 && kept?.status === 'pending_payment', kept);
check('another customer cannot see the booking', (await call(other.token, `/rest/v1/bookings/?id=eq.${row?.id}&select=*`)).data?.length === 0);

// Dates, numbers and hidden packages.
await refused('a date that has passed', buyer, trip, { travel_date: past });
await refused('a group that leaves today', buyer, trip, { travel_date: day(0) });
const tomorrow = await buy(other, trip, { travel_date: day(1) });
check('a group that leaves tomorrow can still be booked', tomorrow.data?.[0]?.amount === 2000, tomorrow);
await refused('a date the group does not have', buyer, trip, { travel_date: day(31) });
for (const travellers of [0, -2, 1.5, 51]) await refused(`${travellers} travellers`, buyer, trip, { travellers });
await refused('a hidden package', buyer, pack({ active: 0 }));
await refused('a family price without a quote', buyer, pack({ highlights: ['For 2 adults, not per person'] }));
const hotel = await buy(buyer, pack({ type: 'hotel' }));
check('a hotel is priced by staff first', hotel.data?.[0]?.amount === 0 && hotel.data?.[0]?.status === 'quote_requested', hotel);

// The price follows the city, with the discount.
const cities = pack({ price: 900, old: 1000, highlights: ['From Karachi: PKR 1,000', 'From Lahore: PKR 2,000'] });
await refused('a trip with city prices and no city', buyer, cities);
const lahore = await buy(buyer, cities, { details: { city: 'Lahore' } });
check('the city price counts, with the discount', lahore.data?.[0]?.amount === 3600, lahore);

// Coupons.
const coupon = (active, expires) => {
  const code = `T${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
  db.prepare('INSERT INTO coupons (code, percent, active, expires_on) VALUES (?, 10, ?, ?)').run(code, active, expires);
  return code;
};
const cheaper = await buy(buyer2, trip, { details: { coupon: coupon(1, good) } });
check('a 10% coupon takes 10% off', cheaper.data?.[0]?.amount === 1800, cheaper);
await refused('a coupon that ran out', buyer2, trip, { details: { coupon: coupon(1, past) } });
await refused('a coupon that is switched off', buyer2, trip, { details: { coupon: coupon(0, null) } });

// Seats: taken when confirmed, given back when cancelled.
const group = pack({ seats: 3 });
const seats = () => db.prepare('SELECT seats_left FROM products WHERE id = ?').get(group).seats_left;
await refused('more people than seats', buyer2, group, { travellers: 4 });
const seated = (await buy(buyer2, group)).data?.[0];
check('an unpaid booking takes no seat', seats() === 3, seats());
const move = (status) => call(owner.token, `/rest/v1/bookings/?id=eq.${seated?.id}`, 'PATCH', { status });
await move('confirmed');
check('a confirmed booking takes its seats', seats() === 1, seats());
await move('confirmed');
check('confirming twice takes them once', seats() === 1, seats());
await refused('two people for the last seat', other, group);
await move('cancelled');
check('a cancelled booking gives its seats back', seats() === 3, seats());
await refused('a full group', other, pack({ seats: 0 }));

// One ordinary email address, everywhere.
for (const bad of ['a@example.test,b.test', 'x<a@example.test>', 'no-dot@example', 'a b@example.test']) {
  check(`sign-up refuses ${bad}`, (await signUp(bad)).status === 400);
  const r = await call(null, '/rest/v1/quote_requests/', 'POST', { ref: ref(), phone: '03001112233', details: 'x', email: bad });
  check(`a request refuses ${bad}`, r.status === 400, r);
}
const noEmail = await call(null, '/rest/v1/quote_requests/', 'POST', { ref: ref(), phone: '03001112233', details: 'x' });
check('a request without an email still works', noEmail.status === 201, noEmail);

console.log(failed ? `\n${failed} booking check(s) failed, ${passed} passed` : `\nAll ${passed} booking checks passed`);
process.exit(failed ? 1 : 0);
