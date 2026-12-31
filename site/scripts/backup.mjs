// Full backup of the live site: every table, the sign-up list, and every stored file.
//   Cloud:  SUPABASE_SERVICE_ROLE_KEY=... node scripts/backup.mjs
//   Local:  node scripts/backup.mjs --local        (copies the SQLite database and uploads)
// The key is in Supabase > Project Settings > API (service_role). Never save it in a file or commit it.
// Output goes to backups/<date-time>/. That folder holds customer data and is ignored by Git.
import fs from 'node:fs';
import path from 'node:path';

const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const out = path.resolve('backups', stamp);
fs.mkdirSync(out, { recursive: true });

if (process.argv.includes('--local')) {
  // Own-server mode. Safe to run while the site is live: VACUUM INTO makes a consistent copy of the database.
  // Set DATABASE_URL and UPLOAD_DIR as the site does. Keeps the newest 14 backups (BACKUP_KEEP to change).
  const { DatabaseSync } = await import('node:sqlite');
  const { execFileSync } = await import('node:child_process');
  const abs = (p) => (path.isAbsolute(p) ? p : path.resolve(p));
  const dbRaw = process.env.DATABASE_URL || 'file:./data/tripntravel.db';
  const dbFile = abs(dbRaw.startsWith('file:') ? dbRaw.slice(5) : dbRaw);
  const uploads = abs(process.env.UPLOAD_DIR || './data/uploads');
  if (!fs.existsSync(dbFile)) {
    console.error(`No database at ${dbFile}`);
    process.exit(1);
  }
  const copy = path.join(out, 'tripntravel.db');
  const src = new DatabaseSync(dbFile);
  src.exec(`VACUUM INTO '${copy.replace(/'/g, "''")}'`);
  src.close();
  if (fs.existsSync(uploads)) {
    try {
      // The file name is relative, because tar reads the "C:" of a Windows path as another computer.
      execFileSync('tar', ['-czf', 'uploads.tar.gz', '-C', uploads, '.'], { cwd: out });
    } catch (e) {
      console.error('Could not pack the uploads folder:', e.message);
      process.exit(1);
    }
  }
  const keep = Number(process.env.BACKUP_KEEP || 14);
  // Only folders named like ours, so anything else kept in backups/ is left alone.
  const ours = fs.readdirSync('backups').filter((d) => /^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}$/.test(d)).sort();
  const old = keep > 0 ? ours.slice(0, -keep) : [];
  for (const d of old) fs.rmSync(path.join('backups', d), { recursive: true, force: true });
  console.log(`Backup written to ${out} (removed ${old.length} old)`);
  process.exit(0);
}

const url = (process.env.SUPABASE_URL || 'https://cjaezuvibjehyokogiwk.supabase.co').replace(/\/$/, '');
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!key) {
  console.error('Set SUPABASE_SERVICE_ROLE_KEY first (Supabase > Project Settings > API > service_role).');
  process.exit(1);
}
const headers = { apikey: key, Authorization: `Bearer ${key}` };
const manifest = { taken: new Date().toISOString(), url, tables: {}, authUsers: 0, files: 0, failed: [] };

async function getJson(p, init = {}) {
  const res = await fetch(url + p, { ...init, headers: { ...headers, ...(init.headers || {}) } });
  if (!res.ok) throw new Error(`${p} -> ${res.status}`);
  return res.json();
}

// 1. Every table that the REST API exposes (found automatically, so new tables are included).
const spec = await getJson('/rest/v1/');
const tables = Object.keys(spec.definitions || {}).sort();
for (const table of tables) {
  try {
    const rows = [];
    for (let from = 0; ; from += 1000) {
      const page = await getJson(`/rest/v1/${table}?select=*`, {
        headers: { Range: `${from}-${from + 999}`, 'Range-Unit': 'items' },
      });
      rows.push(...page);
      if (page.length < 1000) break;
    }
    fs.writeFileSync(path.join(out, `${table}.json`), JSON.stringify(rows, null, 2));
    manifest.tables[table] = rows.length;
  } catch (e) {
    manifest.failed.push(`${table}: ${e.message}`);
  }
}

// 2. The sign-up list (emails and names). Password hashes cannot be exported this way:
//    for those, use pg_dump (see README: "If you leave Supabase").
try {
  const users = [];
  for (let page = 1; ; page++) {
    const res = await getJson(`/auth/v1/admin/users?page=${page}&per_page=200`);
    users.push(...(res.users || []));
    if ((res.users || []).length < 200) break;
  }
  fs.writeFileSync(path.join(out, 'auth-users.json'), JSON.stringify(users, null, 2));
  manifest.authUsers = users.length;
} catch (e) {
  manifest.failed.push(`auth users: ${e.message}`);
}

// 3. Every stored file (receipts, e-tickets, avatars, package pictures).
async function listAll(bucket, prefix = '') {
  const found = [];
  for (let offset = 0; ; offset += 100) {
    const items = await getJson(`/storage/v1/object/list/${bucket}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prefix, limit: 100, offset }),
    });
    for (const item of items) {
      if (item.id === null) found.push(...(await listAll(bucket, `${prefix}${item.name}/`)));
      else found.push(`${prefix}${item.name}`);
    }
    if (items.length < 100) break;
  }
  return found;
}
try {
  const buckets = await getJson('/storage/v1/bucket');
  for (const b of buckets) {
    for (const file of await listAll(b.name)) {
      try {
        const res = await fetch(`${url}/storage/v1/object/${b.name}/${file.split('/').map(encodeURIComponent).join('/')}`, { headers });
        if (!res.ok) throw new Error(String(res.status));
        const dest = path.join(out, 'storage', b.name, ...file.split('/'));
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
        manifest.files++;
      } catch (e) {
        manifest.failed.push(`file ${b.name}/${file}: ${e.message}`);
      }
    }
  }
} catch (e) {
  manifest.failed.push(`storage: ${e.message}`);
}

fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify(manifest, null, 2));
console.log(`Backup saved to ${out}`);
console.log(`Tables: ${Object.keys(manifest.tables).length}, sign-ups: ${manifest.authUsers}, files: ${manifest.files}`);
if (manifest.failed.length) {
  console.error('Some parts failed:\n- ' + manifest.failed.join('\n- '));
  process.exitCode = 1;
}
