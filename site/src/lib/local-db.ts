import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

interface SeedProduct {
  id: string;
  type: string;
  title: string;
  location?: string;
  duration?: string;
  price: number;
  departures?: string[];
  highlights?: string[];
  includes?: string[];
  image_url?: string | null;
  active?: boolean;
  created_at?: string;
}

function resolveDbPath(): string {
  const raw = process.env.DATABASE_URL || 'file:./data/tripntravel.db';
  const stripped = raw.startsWith('file:') ? raw.slice(5) : raw;
  return path.isAbsolute(stripped)
    ? stripped
    : path.resolve(/*turbopackIgnore: true*/ process.cwd(), stripped);
}

export function resolveUploadDir(): string {
  const raw = process.env.UPLOAD_DIR || './data/uploads';
  return path.isAbsolute(raw)
    ? raw
    : path.resolve(/*turbopackIgnore: true*/ process.cwd(), raw);
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, expected] = stored.split(':');
  if (!salt || !expected) return false;
  const actual = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expected, 'hex');
  if (actual.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actual, expectedBuf);
}

function initSchema(db: DatabaseSync) {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      user_metadata TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS profiles (
      id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      full_name TEXT,
      phone TEXT,
      position TEXT,
      is_admin INTEGER NOT NULL DEFAULT 0,
      details TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      location TEXT NOT NULL DEFAULT '',
      duration TEXT NOT NULL DEFAULT '',
      price INTEGER NOT NULL,
      departures TEXT NOT NULL DEFAULT '[]',
      highlights TEXT NOT NULL DEFAULT '[]',
      includes TEXT NOT NULL DEFAULT '[]',
      image_url TEXT,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS quote_requests (
      id TEXT PRIMARY KEY,
      ref TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'new',
      service TEXT,
      name TEXT,
      phone TEXT NOT NULL,
      email TEXT,
      company TEXT,
      details TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS bookings (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      ref TEXT NOT NULL,
      product_type TEXT NOT NULL,
      product_title TEXT NOT NULL,
      travel_date TEXT,
      travellers INTEGER NOT NULL DEFAULT 1,
      lead_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      amount INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'quote_requested',
      receipt_path TEXT,
      payment_method TEXT,
      details TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS booking_offers (
      booking_id TEXT PRIMARY KEY REFERENCES bookings(id) ON DELETE CASCADE,
      options TEXT NOT NULL DEFAULT '[]',
      payment_instructions TEXT NOT NULL DEFAULT '',
      chosen INTEGER,
      ticket_path TEXT,
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS staff_tasks (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'todo',
      priority TEXT NOT NULL DEFAULT 'normal',
      assignee TEXT,
      due TEXT,
      ref TEXT,
      created_by TEXT,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS staff_messages (
      id TEXT PRIMARY KEY,
      room TEXT NOT NULL,
      sender TEXT NOT NULL,
      body TEXT NOT NULL DEFAULT '',
      kind TEXT NOT NULL DEFAULT 'text',
      media TEXT,
      name TEXT,
      size INTEGER,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS staff_presence (
      email TEXT PRIMARY KEY,
      last_seen TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS staff_activity (
      id TEXT PRIMARY KEY,
      actor TEXT NOT NULL,
      action TEXT NOT NULL,
      ref TEXT,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );
  `);
}

function seedIfNeeded(db: DatabaseSync) {
  const productCount = (db.prepare('SELECT COUNT(*) AS n FROM products').get() as { n: number }).n;
  if (productCount === 0) {
    const seedPath = path.join(process.cwd(), 'src', 'lib', 'seed-products.json');
    const seedProducts = JSON.parse(fs.readFileSync(seedPath, 'utf8')) as SeedProduct[];
    const insertProduct = db.prepare(`
      INSERT INTO products (id, type, title, location, duration, price, departures, highlights, includes, image_url, active, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const p of seedProducts) {
      insertProduct.run(
        p.id,
        p.type,
        p.title,
        p.location || '',
        p.duration || '',
        Number(p.price) || 0,
        JSON.stringify(p.departures || []),
        JSON.stringify(p.highlights || []),
        JSON.stringify(p.includes || []),
        p.image_url || null,
        p.active ? 1 : 0,
        p.created_at || new Date().toISOString(),
      );
    }
  }

  const userCount = (db.prepare('SELECT COUNT(*) AS n FROM users').get() as { n: number }).n;
  if (userCount === 0) {
    const insertUser = db.prepare(
      'INSERT INTO users (id, email, password_hash, user_metadata) VALUES (?, ?, ?, ?)',
    );
    const insertProfile = db.prepare(
      'INSERT INTO profiles (id, full_name, phone, position, is_admin, details) VALUES (?, ?, ?, ?, ?, ?)',
    );

    const staffId = crypto.randomUUID();
    insertUser.run(
      staffId,
      'staff@tripntravel.pk',
      hashPassword('staff12345'),
      JSON.stringify({ full_name: 'TripnTravel Staff', phone: '+92 333 2990779' }),
    );
    insertProfile.run(
      staffId,
      'TripnTravel Staff',
      '+92 333 2990779',
      'Manager',
      1,
      JSON.stringify({ city: 'Karachi' }),
    );

    const customerId = crypto.randomUUID();
    insertUser.run(
      customerId,
      'customer@tripntravel.pk',
      hashPassword('customer123'),
      JSON.stringify({ full_name: 'Demo Customer', phone: '03001234567' }),
    );
    insertProfile.run(
      customerId,
      'Demo Customer',
      '03001234567',
      null,
      0,
      JSON.stringify({ city: 'Karachi', contact_by: 'WhatsApp', language: 'English' }),
    );
  }
}

const globalForDb = globalThis as unknown as { __ttLocalDb?: DatabaseSync };

export function getLocalDb(): DatabaseSync {
  if (!globalForDb.__ttLocalDb) {
    const dbPath = resolveDbPath();
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    fs.mkdirSync(resolveUploadDir(), { recursive: true });
    const db = new DatabaseSync(dbPath);
    initSchema(db);
    seedIfNeeded(db);
    globalForDb.__ttLocalDb = db;
  }
  return globalForDb.__ttLocalDb;
}

export function addAutoTask(
  db: DatabaseSync,
  kind: 'enquiry' | 'booking' | 'receipt',
  ref: string,
  status?: string,
) {
  if (!ref) return;
  let what = 'Send bank details';
  if (kind === 'enquiry') what = 'Contact customer';
  else if (kind === 'receipt') what = 'Check payment';
  else if (status === 'quote_requested') what = 'Send price';

  db.prepare(
    'INSERT INTO staff_tasks (id, title, ref, priority, created_by) VALUES (?, ?, ?, ?, ?)',
  ).run(
    crypto.randomUUID(),
    `${what}: ${ref}`,
    ref,
    kind === 'receipt' ? 'high' : 'normal',
    'automatic',
  );
}
