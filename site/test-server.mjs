// Runs every test that needs a running site, each with its own server and its own empty database, all at once.
// Needs a build first. Nothing leaves this computer: emails go to a closed port. Run: npm run build && npm run test:server
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

// The server would read the live keys from it.
if (['.env', '.env.local', '.env.production'].some((f) => fs.existsSync(f))) {
  console.log('This folder has an .env file with real keys. Use a copy of the site without it. Nothing was tested.');
  process.exit(1);
}
const SUITES = [
  { title: 'App tests', port: 3471, file: 'test-app.mjs', api: '/api/local' },
  { title: 'Security tests', port: 3472, file: 'test-security.mjs', api: '' },
  { title: 'Staff role tests', port: 3473, file: 'test-roles.mjs', api: '' },
  { title: 'Booking tests', port: 3474, file: 'test-booking.mjs', api: '' },
];
const next = path.join('node_modules', 'next', 'dist', 'bin', 'next');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'tripntravel-test-'));
let failed = 0;

const run = (args, env) =>
  new Promise((done) => {
    const p = spawn(process.execPath, args, { env, windowsHide: true });
    let out = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (out += d));
    p.on('close', (code) => done({ ok: code === 0, lines: out.split(/\r?\n/).filter(Boolean) }));
  });
const free = (port) =>
  new Promise((done) => {
    const s = net.createServer().once('error', () => done(false)).once('listening', () => s.close(() => done(true))).listen(port);
  });

async function suite(s) {
  if (!(await free(s.port))) return [`port ${s.port} is in use, so this did not run`];
  const url = `http://localhost:${s.port}`;
  const dir = path.join(temp, String(s.port));
  const env = {
    ...process.env, NEXT_PUBLIC_APP_MODE: 'local', AUTH_SECRET: crypto.randomBytes(32).toString('hex'),
    DATABASE_URL: `file:${path.join(dir, 'test.db')}`, UPLOAD_DIR: path.join(dir, 'up'), SITE_URL: url,
    SMTP_HOST: '127.0.0.1', SMTP_PORT: '2526', SMTP_USER: 'test', SMTP_PASS: 'test', MAIL_FROM: 'TripnTravel <test@example.test>',
  };
  fs.mkdirSync(dir);
  const made = await run(['scripts/init-db.mjs'], env);
  if (!made.ok) return made.lines.slice(-15);
  const server = spawn(process.execPath, [next, 'start', '-p', String(s.port)], { env, stdio: 'ignore', windowsHide: true });
  try {
    let up = false;
    for (let i = 0; i < 80 && !up; i++) {
      up = await fetch(`${url}/api/health/`).then((r) => r.ok, () => false);
      if (!up) await new Promise((r) => setTimeout(r, 500));
    }
    if (!up) return ['the test server did not start, so this did not run'];
    const r = await run([s.file], { ...env, TEST_BASE_URL: url + s.api, TEST_DB: path.join(dir, 'test.db') });
    if (r.ok) return console.log(`PASS  ${s.title}: ${r.lines.at(-1)}`);
    const bad = r.lines.filter((l) => l.startsWith('FAIL'));
    return bad.length ? bad.slice(0, 30) : r.lines.slice(-25);
  } finally {
    const closed = new Promise((done) => server.once('close', done));
    if (server.kill()) await closed;
  }
}

await Promise.all(SUITES.map(async (s) => {
  const problem = await suite(s);
  if (!problem) return;
  failed++;
  console.log(`FAIL  ${s.title}\n      ${problem.join('\n      ')}`);
}));
fs.rmSync(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
process.exitCode = failed ? 1 : 0;
