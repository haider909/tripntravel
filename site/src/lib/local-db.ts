import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import bcrypt from 'bcryptjs';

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

/** Accounts copied from Supabase keep their bcrypt password. It is replaced by the local format at the next sign-in. */
export function isOldPasswordHash(stored: string): boolean {
  return /^\$2[aby]\$/.test(stored);
}

export function verifyPassword(password: string, stored: string): boolean {
  if (isOldPasswordHash(stored)) {
    try {
      return bcrypt.compareSync(password, stored);
    } catch {
      return false;
    }
  }
  const [salt, expected] = stored.split(':');
  if (!salt || !expected) return false;
  const actual = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expected, 'hex');
  if (actual.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actual, expectedBuf);
}

/** The picture the website shows: only for a published review whose customer photo is switched on. */
export function syncPublicPhotos(db: DatabaseSync) {
  db.exec(`UPDATE reviews SET public_photo = CASE WHEN approved = 1 AND show_photo = 1 THEN photo END
    WHERE public_photo IS NOT (CASE WHEN approved = 1 AND show_photo = 1 THEN photo END)`);
}

/**
 * Seats of a group: a confirmed booking takes its travellers from the seats staff entered, and gives back exactly
 * what it took if it stops being confirmed. Call it after a booking changes. True when a package's seats changed.
 */
export function syncSeats(db: DatabaseSync, bookingId: string): boolean {
  db.exec('BEGIN IMMEDIATE');
  try {
    const b = db.prepare('SELECT ref, status, travellers, details, seats_taken FROM bookings WHERE id = ?').get(bookingId) as
      | { ref: string; status: string; travellers: number; details: string; seats_taken: number }
      | undefined;
    let productId = '';
    try {
      productId = String((JSON.parse(b?.details || '{}') as { product_id?: unknown } | null)?.product_id || '');
    } catch {
      productId = '';
    }
    const product = productId
      ? (db.prepare('SELECT seats_left FROM products WHERE id = ?').get(productId) as { seats_left: number | null } | undefined)
      : undefined;
    let changed = false;
    if (b && product && product.seats_left !== null) {
      if (b.status === 'confirmed' && b.seats_taken === 0) {
        const wanted = Math.max(0, Math.floor(b.travellers));
        const take = Math.min(wanted, Math.max(0, product.seats_left));
        if (take) {
          db.prepare('UPDATE products SET seats_left = seats_left - ? WHERE id = ?').run(take, productId);
          db.prepare('UPDATE bookings SET seats_taken = ? WHERE id = ?').run(take, bookingId);
          changed = true;
        }
        if (take < wanted) {
          db.prepare('INSERT INTO staff_tasks (id, title, ref, priority, created_by) VALUES (?, ?, ?, ?, ?)').run(
            crypto.randomUUID(), `Group is over its seats by ${wanted - take}: ${b.ref}`, b.ref, 'high', 'automatic',
          );
        }
      } else if (b.status !== 'confirmed' && b.seats_taken > 0) {
        db.prepare('UPDATE products SET seats_left = seats_left + ? WHERE id = ?').run(b.seats_taken, productId);
        db.prepare('UPDATE bookings SET seats_taken = 0 WHERE id = ?').run(bookingId);
        changed = true;
      }
    } else if (b && b.status !== 'confirmed' && b.seats_taken > 0) {
      // Seats are no longer counted for this package: nothing to give back, but a later confirm must count afresh.
      db.prepare('UPDATE bookings SET seats_taken = 0 WHERE id = ?').run(bookingId);
    }
    db.exec('COMMIT');
    return changed;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

/** Makes references unique. If old rows already share one, nothing is changed: it only logs how many. */
function indexRefs(db: DatabaseSync, table: 'bookings' | 'quote_requests') {
  const twice = (db.prepare(`SELECT COUNT(*) AS n FROM (SELECT ref FROM ${table} GROUP BY ref HAVING COUNT(*) > 1)`).get() as { n: number }).n;
  if (twice) {
    console.error(`${table}: ${twice} references are used more than once, so they were not made unique`);
    db.exec(`CREATE INDEX IF NOT EXISTS ${table}_ref ON ${table}(ref)`);
  } else {
    db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS ${table}_ref_unique ON ${table}(ref)`);
  }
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

    CREATE TABLE IF NOT EXISTS staff_reads (
      email TEXT NOT NULL,
      room TEXT NOT NULL,
      read_at TEXT NOT NULL,
      PRIMARY KEY (email, room)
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

    CREATE TABLE IF NOT EXISTS staff_invites (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      level TEXT NOT NULL,
      position TEXT,
      invited_by TEXT NOT NULL,
      expires INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS staff_roles (
      name TEXT PRIMARY KEY COLLATE NOCASE,
      rights TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS coupons (
      code TEXT PRIMARY KEY,
      percent INTEGER NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      expires_on TEXT,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      booking_id TEXT NOT NULL,
      name TEXT NOT NULL,
      product_title TEXT,
      rating INTEGER NOT NULL,
      body TEXT NOT NULL,
      approved INTEGER NOT NULL DEFAULT 0,
      photo TEXT,
      show_photo INTEGER NOT NULL DEFAULT 1,
      public_photo TEXT,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS business_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      phone TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS payment_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      fields TEXT NOT NULL DEFAULT '{}',
      details TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS card_payments (
      tracker TEXT PRIMARY KEY,
      booking_id TEXT NOT NULL,
      amount INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      paid_at TEXT
    );

    CREATE TABLE IF NOT EXISTS pos_sales (
      id TEXT PRIMARY KEY,
      receipt_no TEXT NOT NULL,
      customer_name TEXT,
      customer_phone TEXT,
      items TEXT NOT NULL,
      subtotal INTEGER NOT NULL,
      discount INTEGER NOT NULL DEFAULT 0,
      total INTEGER NOT NULL,
      paid INTEGER NOT NULL DEFAULT 0,
      payments TEXT NOT NULL DEFAULT '[]',
      note TEXT,
      sold_by TEXT,
      voided INTEGER NOT NULL DEFAULT 0,
      void_reason TEXT,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS saved_travellers (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      passport_expiry TEXT,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS site_content (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS newsletter_subscribers (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      token TEXT NOT NULL,
      confirmed INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1,
      last_confirm_sent TEXT,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      confirmed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS review_mails (
      booking_id TEXT PRIMARY KEY,
      sent_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    -- Emails about bookings and requests: one that failed keeps its words here until it is sent.
    CREATE TABLE IF NOT EXISTS mail_log (
      id TEXT PRIMARY KEY,
      ref TEXT NOT NULL,
      email TEXT NOT NULL,
      subject TEXT NOT NULL,
      letter TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL,
      tries INTEGER NOT NULL DEFAULT 0,
      error TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS mail_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS flight_searches (
      id INTEGER PRIMARY KEY,
      at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS fare_cache (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );
  `);
  // Columns the live site added after the first version: added to databases made earlier.
  const addColumn = (table: string, column: string, type: string) => {
    const have = (db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>).some((c) => c.name === column);
    if (!have) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
  };
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS reviews_one_per_booking ON reviews(booking_id)');
  addColumn('users', 'confirmed_at', 'TEXT');
  addColumn('products', 'old_price', 'INTEGER');
  addColumn('products', 'seats_left', 'INTEGER');
  addColumn('products', 'haram_distance', 'TEXT');
  addColumn('products', 'source', 'TEXT');
  // When staff last saved the package, for the sitemap.
  addColumn('products', 'updated_at', 'TEXT');
  addColumn('profiles', 'is_owner', 'INTEGER NOT NULL DEFAULT 0');
  addColumn('staff_messages', 'reply_to', 'TEXT');
  addColumn('staff_messages', 'edited_at', 'TEXT');
  addColumn('staff_messages', 'deleted_at', 'TEXT');
  addColumn('staff_messages', 'pinned_at', 'TEXT');
  addColumn('staff_messages', 'reactions', "TEXT NOT NULL DEFAULT '{}'");
  addColumn('staff_tasks', 'notes', "TEXT DEFAULT ''");
  addColumn('staff_tasks', 'position', 'REAL NOT NULL DEFAULT 0');
  // How many seats this booking took from its group (0 for bookings confirmed before seats were counted).
  addColumn('bookings', 'seats_taken', 'INTEGER NOT NULL DEFAULT 0');
  // The payment proof: the bank's own number, a fingerprint of the file, and why it was refused.
  addColumn('bookings', 'payment_ref', 'TEXT');
  addColumn('bookings', 'receipt_hash', 'TEXT');
  addColumn('bookings', 'payment_problem', 'TEXT');
  // Every ticket file of a booking, in order. ticket_path stays the first of them.
  addColumn('booking_offers', 'ticket_files', "TEXT NOT NULL DEFAULT '[]'");
  // When this person was last sent the weekly newsletter.
  addColumn('newsletter_subscribers', 'last_sent', 'TEXT');
  indexRefs(db, 'bookings');
  indexRefs(db, 'quote_requests');
  db.exec('CREATE INDEX IF NOT EXISTS staff_messages_room ON staff_messages(room, created_at)');
  db.exec('CREATE INDEX IF NOT EXISTS mail_log_ref ON mail_log(ref, status)');
  db.exec('CREATE INDEX IF NOT EXISTS bookings_user ON bookings(user_id)');
  db.exec('CREATE INDEX IF NOT EXISTS bookings_created ON bookings(created_at)');
  db.exec('CREATE INDEX IF NOT EXISTS quote_requests_created ON quote_requests(created_at)');
  syncPublicPhotos(db);
}

function seedIfNeeded(db: DatabaseSync) {
  const productCount = (db.prepare('SELECT COUNT(*) AS n FROM products').get() as { n: number }).n;
  // The sample packages are for a developer's machine only: a live site starts empty (or with the copied data).
  if (productCount === 0 && process.env.NODE_ENV !== 'production') {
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
  // The demo accounts below have public passwords, so they are only made on a developer's machine.
  if (userCount === 0 && process.env.NODE_ENV !== 'production') {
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
      JSON.stringify({ full_name: 'TripnTravel Staff', phone: '+92 325 9900339' }),
    );
    insertProfile.run(
      staffId,
      'TripnTravel Staff',
      '+92 325 9900339',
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
    // Another program, such as the backup, may be writing: wait a moment instead of failing the customer's save.
    const db = new DatabaseSync(dbPath, { timeout: 5000 });
    initSchema(db);
    seedIfNeeded(db);
    globalForDb.__ttLocalDb = db;
  }
  return globalForDb.__ttLocalDb;
}

/** Gives a booking that has to be paid the bank details to pay into (the saved ones, or the ones used last), unless it has some already. */
export function fillPaymentDetails(db: DatabaseSync, bookingId: string) {
  // Details the owner has emptied stay empty: an old account must not come back from an earlier order.
  const row = (db.prepare('SELECT details FROM payment_settings').get()
    ?? db.prepare("SELECT payment_instructions AS details FROM booking_offers WHERE payment_instructions <> '' ORDER BY updated_at DESC LIMIT 1").get()) as
    | { details: string }
    | undefined;
  if (!row?.details) return;
  db.prepare(
    `INSERT INTO booking_offers (booking_id, payment_instructions) VALUES (?, ?)
     ON CONFLICT(booking_id) DO UPDATE SET payment_instructions = excluded.payment_instructions WHERE payment_instructions = ''`,
  ).run(bookingId, row.details);
  // The customer sees the details on the booking now, so nobody has to send them by hand.
  db.prepare(
    `UPDATE staff_tasks SET status = 'done' WHERE status <> 'done' AND created_by = 'automatic'
     AND title = (SELECT 'Send bank details: ' || ref FROM bookings WHERE id = ?)`,
  ).run(bookingId);
}

export function addAutoTask(
  db: DatabaseSync,
  kind: 'enquiry' | 'booking' | 'receipt',
  ref: string,
  status?: string,
) {
  if (!ref) return;
  let what = '';
  if (kind === 'enquiry') what = 'Contact customer';
  else if (kind === 'receipt' || status === 'payment_review') what = 'Check payment';
  else if (status === 'quote_requested') what = 'Send price';
  else if (status === 'pending_payment') what = 'Send bank details';
  // A confirmed or cancelled booking has nothing waiting for staff.
  if (!what) return;

  db.prepare(
    'INSERT INTO staff_tasks (id, title, ref, priority, created_by) VALUES (?, ?, ?, ?, ?)',
  ).run(
    crypto.randomUUID(),
    `${what}: ${ref}`,
    ref,
    what === 'Check payment' ? 'high' : 'normal',
    'automatic',
  );
}
