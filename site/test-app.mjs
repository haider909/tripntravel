// Tests trip rules and that a visitor (not signed in) can only do what is intended.
// Writes nothing to the database. Run: npm test
import assert from 'node:assert/strict';
import { readTrip } from './src/trip.js';
import { SITE } from './src/content.mjs';

const good = { from: 'Karachi', to: 'Dubai', trip: 'return', depart: '2099-01-10', back: '2099-01-20', adults: 2 };
assert.equal(readTrip(good).error, undefined);
assert.equal(readTrip({ ...good, trip: 'oneway' }).back, '', 'one way has no return date');
assert.equal(readTrip({ ...good, to: 'karachi' }).field, 'to');
assert.equal(readTrip({ ...good, back: '2099-01-01' }).field, 'back');
assert.equal(readTrip({ ...good, depart: '2000-01-01' }).field, 'depart');
assert.equal(readTrip({ ...good, infants: 3 }).field, 'travellers');

const call = async (path, body) => {
  const res = await fetch(SITE.supabaseUrl + path, {
    method: body ? 'POST' : 'GET',
    headers: { apikey: SITE.supabaseKey, 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, data: text ? JSON.parse(text) : null };
};

for (const table of ['quote_requests', 'bookings', 'profiles', 'documents', 'staff_tasks', 'staff_messages', 'staff_activity', 'staff_presence']) {
  const r = await call(`/rest/v1/${table}?select=*&limit=5`);
  assert.ok(r.status >= 400 || r.data.length === 0, `visitor must not read ${table}`);
}
const products = await call('/rest/v1/products?select=active');
assert.equal(products.status, 200);
assert.ok(products.data.every((p) => p.active), 'visitor sees only active packages');

const tracked = await call('/rest/v1/rpc/track_request', { p_ref: 'TT-ZZZZZZ', p_phone: '03000000000' });
assert.equal(tracked.status, 200);
assert.deepEqual(tracked.data, []);

// A badly formed reference is refused by the table rule (23514). Reaching that rule shows
// visitors are allowed to send requests, and nothing is stored.
const refused = await call('/rest/v1/quote_requests', { ref: 'BAD', phone: '03000000000', details: 'test' });
assert.equal(refused.data.code, '23514');

const staffWrite = await call('/rest/v1/staff_tasks', { title: 'should be refused' });
assert.ok(staffWrite.status === 401 || staffWrite.status === 403, 'visitor must not add tasks');

const visitorBooking = await call('/rest/v1/bookings', { ref: 'TT-ZZZZZZ', product_type: 'flight', product_title: 'x', lead_name: 'x', phone: '03000000000', amount: 0 });
assert.ok(visitorBooking.status >= 400, 'visitor must not create account bookings');

console.log('All tests passed');
