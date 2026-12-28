// Tests trip rules and local SQLite database / Supabase access rules.
// Writes nothing permanent to the database. Run: npm test
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { readTrip, samePlace } from './src/lib/trip.ts';
import { SITE } from './src/lib/site.ts';
import { aboutTrip, searchTitle, sortDetails, tripPlaces } from './src/lib/tour-facts.ts';

// Load .env.local then .env when running directly via `node` (matching Next.js precedence)
for (const file of ['.env.local', '.env']) {
  const envPath = path.join(process.cwd(), file);
  if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*"?(.*?)"?\s*$/);
      if (m && !(m[1] in process.env)) process.env[m[1]] = m[2];
    }
  }
}

// Tour facts are read from what staff typed, and never guessed.
{
  const three = {
    title: '1 Journey 3 Destinations', location: 'Malaysia, Singapore, Thailand', duration: '11 nights hotel stay',
    highlights: ['From Karachi: PKR 499,000', 'From Lahore: PKR 525,000', 'Malaysia', '11 nights hotel stay', 'Group tour', 'Coral Island Tour', 'Based on twin sharing'],
  };
  assert.equal(searchTitle(three), '3 Country Tour from Pakistan: Malaysia, Singapore, Thailand');
  assert.equal(
    aboutTrip(three, { price: 'PKR 499,000', date: '21 Mar 2027' }),
    '3 country tour package to Malaysia, Singapore and Thailand from Karachi or Lahore, 11 nights. The next group leaves on 21 Mar 2027. The price is PKR 499,000 per person on twin sharing.',
  );
  assert.deepEqual(sortDetails(three, three.highlights.slice(2)), { days: [], sights: ['Coral Island Tour'], rest: ['Group tour', 'Based on twin sharing'] });
  assert.deepEqual(tripPlaces({ title: 'Baku + Dubai Promo Package', location: 'Karachi special' }), ['Baku', 'Dubai']);
  assert.equal(searchTitle({ ...three, title: 'Bali + Malaysia Promo Package', location: 'Karachi special' }), 'Bali + Malaysia Promo Package');
  assert.equal(aboutTrip({ ...three, title: 'Surprise trip', location: null }, {}), '');
  assert.equal(tripPlaces({ title: 'Malaysia, Singapore and Cambodia', location: null }).length, 3);
}

const good = { from: 'Karachi', to: 'Dubai', trip: 'return', depart: '2099-01-10', back: '2099-01-20', adults: 2 };
assert.equal(readTrip(good).error, undefined);
assert.equal(readTrip({ ...good, trip: 'oneway' }).back, '', 'one way has no return date');
assert.equal(readTrip({ ...good, to: 'karachi' }).field, 'to');
assert.equal(readTrip({ ...good, back: '2099-01-01' }).field, 'back');
assert.equal(readTrip({ ...good, depart: '2000-01-01' }).field, 'depart');
assert.equal(readTrip({ ...good, infants: 3 }).field, 'travellers');
assert.ok(samePlace('Lahore (LHE)', 'lahore') && samePlace('LHE', 'Lahore (LHE)'), 'same city however it is typed');
assert.ok(!samePlace('Lahore (LHE)', 'Karachi (KHI)'));

const mode = process.env.NEXT_PUBLIC_APP_MODE || 'local';

if (mode === 'local' && !process.env.TEST_BASE_URL) {
  const { getLocalDb } = await import('./src/lib/local-db.ts');
  const db = getLocalDb();
  const activeProducts = db.prepare('SELECT active FROM products WHERE active = 1').all();
  assert.ok(activeProducts.length > 0, 'local DB has seeded active packages');
  assert.ok(activeProducts.every((p) => p.active === 1), 'active packages flag valid');
  const staff = db.prepare('SELECT is_admin FROM profiles JOIN users ON users.id = profiles.id WHERE email = ?').get('staff@tripntravel.pk');
  assert.equal(staff?.is_admin, 1, 'seeded staff account has admin access');
  console.log('All local tests passed');
} else {
  const baseUrl = process.env.TEST_BASE_URL || SITE.supabaseUrl;
  // Supabase (PostgREST) answers 404 for "/products/", while the local API (trailingSlash) needs it.
  const isCloud = !process.env.TEST_BASE_URL;
  const call = async (rawPath, body) => {
    const urlPath = isCloud ? rawPath.replace(/\/(\?|$)/, '$1') : rawPath;
    const res = await fetch(baseUrl + urlPath, {
      method: body ? 'POST' : 'GET',
      headers: { apikey: SITE.supabaseKey, 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    });
    const text = await res.text();
    return { status: res.status, data: text ? JSON.parse(text) : null };
  };

  for (const table of ['quote_requests', 'bookings', 'profiles', 'documents', 'staff_tasks', 'staff_messages', 'staff_activity', 'staff_presence']) {
    const r = await call(`/rest/v1/${table}/?select=*&limit=5`);
    assert.ok(r.status === 200 && r.data.length === 0 || r.status === 401 || r.status === 403, `visitor must not read ${table} (got ${r.status})`);
  }
  const products = await call('/rest/v1/products/?select=active');
  assert.equal(products.status, 200);
  assert.ok(products.data.every((p) => p.active), 'visitor sees only active packages');

  const tracked = await call('/rest/v1/rpc/track_request/', { p_ref: 'TT-ZZZZZZ', p_phone: '03000000000' });
  assert.equal(tracked.status, 200);
  assert.deepEqual(tracked.data, []);

  const refused = await call('/rest/v1/quote_requests/', { ref: 'BAD', phone: '03000000000', details: 'test' });
  assert.equal(refused.data.code, '23514');

  const staffWrite = await call('/rest/v1/staff_tasks/', { title: 'should be refused' });
  assert.ok(staffWrite.status === 401 || staffWrite.status === 403, 'visitor must not add tasks');

  const visitorBooking = await call('/rest/v1/bookings/', { ref: 'TT-ZZZZZZ', product_type: 'flight', product_title: 'x', lead_name: 'x', phone: '03000000000', amount: 0 });
  assert.ok(visitorBooking.status >= 400, 'visitor must not create account bookings');

  console.log('All tests passed');
}
