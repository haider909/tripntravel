// One-time copy of the live Supabase data into the own-server database (SQLite file + uploads folder).
//
//   1. (Optional but recommended) In Supabase > SQL editor run:
//        select id, email, encrypted_password, raw_user_meta_data, created_at, email_confirmed_at from auth.users;
//      and save the result as JSON in  backups/auth-users.json  (array of rows). That keeps every
//      customer's password working. Without it, people are copied without a password and use "Forgot password".
//   2. Put SUPABASE_SERVICE_ROLE_KEY in site/.env (never commit it). Set DATABASE_URL and UPLOAD_DIR to where
//      the copy should be written (default ./data/...).
//   3. Run:  node scripts/import-from-supabase.mjs
//
// Read-only on Supabase. Safe to run again: it refuses to overwrite a database that already has data
// unless you pass --force. Prints counts per table so they can be compared with the live site.
import fs from 'node:fs';
import path from 'node:path';

for (const file of ['.env.local', '.env']) {
  const envPath = path.join(process.cwd(), file);
  if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*"?(.*?)"?\s*$/);
      if (m && !(m[1] in process.env)) process.env[m[1]] = m[2];
    }
  }
}

const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!key) {
  console.error('Set SUPABASE_SERVICE_ROLE_KEY in site/.env first (Supabase > Project Settings > API > service_role).');
  process.exit(1);
}
const url = (process.env.SUPABASE_URL || 'https://cjaezuvibjehyokogiwk.supabase.co').replace(/\/$/, '');
const headers = { apikey: key, Authorization: `Bearer ${key}` };
const force = process.argv.includes('--force');

// A copy of the live data must never contain the demo accounts and sample packages of a development database.
process.env.NODE_ENV = 'production';
const { getLocalDb, resolveUploadDir } = await import('../src/lib/local-db.ts');
const db = getLocalDb();

const existing = db.prepare('SELECT COUNT(*) AS n FROM users').get().n + db.prepare('SELECT COUNT(*) AS n FROM bookings').get().n;
if (existing > 0 && !force) {
  console.error('The target database already has users or bookings. Use an empty database, or pass --force to add on top.');
  process.exit(1);
}

async function getJson(p, init = {}) {
  const res = await fetch(url + p, { ...init, headers: { ...headers, ...(init.headers || {}) } });
  if (!res.ok) throw new Error(`${p} -> ${res.status}`);
  return res.json();
}

const OLD_PUBLIC = `${url}/storage/v1/object/public/`;
const NEW_PUBLIC = '/api/local/storage/v1/object/public/';
const fix = (s) => s.split(OLD_PUBLIC).join(NEW_PUBLIC);

function toSql(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v === 'object') return fix(JSON.stringify(v));
  if (typeof v === 'string') return fix(v);
  return v;
}

const counts = {};
db.exec('PRAGMA foreign_keys = OFF');

// 1. People (auth users) -> users
let authRows = [];
const authFile = path.resolve('backups', 'auth-users.json');
if (fs.existsSync(authFile)) {
  authRows = JSON.parse(fs.readFileSync(authFile, 'utf8'));
  console.log(`Using password hashes from ${authFile}`);
} else {
  const out = await getJson('/auth/v1/admin/users?per_page=1000');
  authRows = (out.users || []).map((u) => ({
    id: u.id, email: u.email, encrypted_password: '', raw_user_meta_data: u.user_metadata || {},
    created_at: u.created_at, email_confirmed_at: u.email_confirmed_at || u.created_at,
  }));
  console.log('No backups/auth-users.json: people are copied WITHOUT passwords (they must use "Forgot password").');
}
const insUser = db.prepare(
  'INSERT OR REPLACE INTO users (id, email, password_hash, user_metadata, created_at, confirmed_at) VALUES (?, ?, ?, ?, ?, ?)',
);
for (const u of authRows) {
  if (!u.email) continue;
  const meta = typeof u.raw_user_meta_data === 'string' ? u.raw_user_meta_data : JSON.stringify(u.raw_user_meta_data || {});
  // An empty hash can never match a password, so the account waits for a reset.
  insUser.run(u.id, String(u.email).toLowerCase(), u.encrypted_password || '!', meta, u.created_at || new Date().toISOString(), u.email_confirmed_at || u.created_at || new Date().toISOString());
}
counts.users = authRows.length;

// 2. Every table the REST API shows that also exists locally (profiles first).
const spec = await getJson('/rest/v1/');
const remote = Object.keys(spec.definitions || {}).sort((a, b) => (a === 'profiles' ? -1 : b === 'profiles' ? 1 : a.localeCompare(b)));
const local = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map((r) => r.name));
const skipped = [];
for (const table of remote) {
  if (!local.has(table)) { skipped.push(table); continue; }
  if (table === 'users') continue;
  const cols = db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const page = await getJson(`/rest/v1/${table}?select=*`, { headers: { Range: `${from}-${from + 999}`, 'Range-Unit': 'items' } });
    rows.push(...page);
    if (page.length < 1000) break;
  }
  let n = 0;
  for (const row of rows) {
    const use = cols.filter((c) => c in row);
    if (!use.length) continue;
    db.prepare(`INSERT OR REPLACE INTO ${table} (${use.join(',')}) VALUES (${use.map(() => '?').join(',')})`).run(...use.map((c) => toSql(row[c])));
    n++;
  }
  counts[table] = `${n}/${rows.length}`;
}
db.exec('PRAGMA foreign_keys = ON');

// 3. Files in the storage buckets -> uploads folder.
const uploadRoot = resolveUploadDir();
let files = 0;
const failed = [];
async function walk(bucket, prefix) {
  const items = await getJson(`/storage/v1/object/list/${bucket}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ prefix, limit: 1000, offset: 0 }),
  });
  for (const it of items) {
    const rel = prefix ? `${prefix}/${it.name}` : it.name;
    if (it.id === null || it.id === undefined) { await walk(bucket, rel); continue; }
    try {
      const res = await fetch(`${url}/storage/v1/object/${bucket}/${rel.split('/').map(encodeURIComponent).join('/')}`, { headers });
      if (!res.ok) throw new Error(String(res.status));
      const dest = path.join(uploadRoot, bucket, ...rel.split('/'));
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
      files++;
    } catch (e) {
      failed.push(`${bucket}/${rel}: ${e.message}`);
    }
  }
}
for (const bucket of ['documents', 'media', 'staff-chat']) await walk(bucket, '');

console.log('\nRows copied (copied/found):');
for (const [t, n] of Object.entries(counts)) console.log(`  ${t}: ${n}`);
if (skipped.length) console.log(`Not copied (no matching local table): ${skipped.join(', ')}`);
console.log(`Files copied: ${files} -> ${uploadRoot}`);
if (failed.length) console.log(`Files that failed:\n  ${failed.join('\n  ')}`);
console.log('\nCompare these numbers with the live site before switching over.');
