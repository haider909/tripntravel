import { addMessage, roomRule } from '@/lib/staff-chat.server';
import crypto from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { NextRequest, NextResponse } from 'next/server';
import { isTicketPath, MAX_TICKET_FILES } from '@/lib/tickets';
import { getAuthFromRequest } from '@/lib/local-auth';
import { addAutoTask, fillPaymentDetails, getLocalDb, syncPublicPhotos, syncSeats } from '@/lib/local-db';
import { emailCustomer, notifyBankChange, notifyStaff, sendReceipt, sendTasksDigest, unsentMail, type CustomerEvent } from '@/lib/mail.server';
import { bookableDates, canBuy, cityPricesNow, isRealDate, type PackageType } from '@/lib/packages';
import { PAY_FIELDS, payEndings, payProblem, payText, type PayFields } from '@/lib/pay-details';
import { clientIp, rateLimit } from '@/lib/rate-limit';
import { isEmail } from '@/lib/email';
import { todayIso } from '@/lib/site';
import { bookingChangeProblem, BOOKING_STATUSES, can, requestStatusProblem, statusProblem, type Right, type StaffPerson } from '@/lib/staff-roles';

const ALLOWED_TABLES = new Set([
  'products',
  'quote_requests',
  'bookings',
  'booking_offers',
  'profiles',
  'staff_tasks',
  'staff_messages',
  'staff_presence',
  'staff_activity',
  'documents',
  'coupons',
  'reviews',
  'business_settings',
  'payment_settings',
  'pos_sales',
  'saved_travellers',
  'site_content',
]);

// Columns kept as 1/0 and as JSON text in SQLite, shown to the pages as true/false and real lists/objects.
const BOOL_COLS: Record<string, string[]> = {
  products: ['active'],
  profiles: ['is_admin', 'is_owner'],
  coupons: ['active'],
  reviews: ['approved', 'show_photo'],
  pos_sales: ['voided'],
};
const JSON_COLS: Record<string, { cols: string[]; fallback: unknown }[]> = {
  products: [{ cols: ['departures', 'highlights', 'includes'], fallback: [] }],
  profiles: [{ cols: ['details'], fallback: {} }],
  bookings: [{ cols: ['details'], fallback: {} }],
  booking_offers: [{ cols: ['options', 'ticket_files'], fallback: [] }],
  payment_settings: [{ cols: ['fields'], fallback: {} }],
  site_content: [{ cols: ['value'], fallback: null }],
  staff_messages: [{ cols: ['reactions'], fallback: {} }],
  pos_sales: [{ cols: ['items', 'payments'], fallback: [] }],
};

/** The roles that may change a table: any one of these rights is enough. Tables not named here are open to all staff. */
const WRITE_RIGHTS: Record<string, Right[]> = {
  products: ['packages'],
  site_content: ['packages'],
  coupons: ['coupons'],
  reviews: ['reviews'],
  // What exactly each role may change on a booking or request is checked again, field by field, when saving.
  bookings: ['bookings', 'payments', 'cancel'],
  quote_requests: ['bookings', 'payments'],
  booking_offers: ['bookings'],
};
const mayWrite = (auth: StaffPerson, table: string) =>
  auth.isAdmin && (!WRITE_RIGHTS[table] || WRITE_RIGHTS[table].some((right) => can(auth, right)));
const roleRefusal = (message = 'Your role cannot do this') => NextResponse.json({ message }, { status: 403 });

/** Which rows of a table the signed-in person may change, as the database rules said before. */
function writeRule(
  table: string,
  auth: ({ id: string } & StaffPerson) | null,
): { ok: true; clauses: string[]; values: string[] } | { ok: false; status: number; message: string } {
  if (!auth) return { ok: false, status: 401, message: 'Unauthorized' };
  // Profiles change only through their own functions, so staff cannot make themselves the owner here.
  // The activity log is never edited or deleted.
  if (table === 'profiles' || table === 'staff_activity') return { ok: false, status: 403, message: 'Forbidden' };
  if (table === 'saved_travellers') return { ok: true, clauses: ['user_id = ?'], values: [auth.id] };
  // Saved with POST only, which checks the account, tells the owners and corrects the waiting orders.
  if (table === 'payment_settings') return { ok: false, status: 403, message: 'Forbidden' };
  if (table === 'business_settings') {
    return auth.isOwner ? { ok: true, clauses: [], values: [] } : { ok: false, status: 403, message: 'Forbidden' };
  }
  if (table === 'staff_messages') return { ok: false, status: 403, message: 'Forbidden' }; // changed only through the chat functions
  if (table === 'pos_sales') return { ok: false, status: 403, message: 'Forbidden' }; // changed only through the sale functions
  // Saved with POST only, which checks the ticket files and keeps the owner's payment details.
  if (table === 'booking_offers') return { ok: false, status: 403, message: 'Forbidden' };
  if (mayWrite(auth, table)) return { ok: true, clauses: [], values: [] };
  return { ok: false, status: 403, message: auth.isAdmin ? 'Your role cannot do this' : 'Forbidden' };
}

/** What the portal deletes. Bookings, requests, reviews and coupons are records: only the owner could remove those. */
const STAFF_MAY_DELETE = new Set(['products', 'staff_tasks', 'saved_travellers']);
/** Set once when the row is made. */
const FIXED_COLS: Record<string, string[]> = {
  // The seats are counted by the server only. The receipt and how it was paid come from the customer.
  bookings: ['id', 'user_id', 'ref', 'created_at', 'seats_taken', 'receipt_path', 'payment_method', 'payment_ref', 'receipt_hash', 'payment_problem'],
  quote_requests: ['id', 'ref', 'created_at'],
  products: ['updated_at'],
  reviews: ['id', 'user_id', 'booking_id', 'rating', 'body', 'created_at'], // staff approve a review, they do not rewrite it
  saved_travellers: ['id', 'user_id'],
};

const columnCache = new Map<string, Set<string>>();
function columnsOf(db: ReturnType<typeof getLocalDb>, table: string): Set<string> {
  let cols = columnCache.get(table);
  if (!cols) {
    cols = new Set((db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>).map((c) => c.name));
    columnCache.set(table, cols);
  }
  return cols;
}

/** Insert or update one row by its key, using only the columns that were sent (like an upsert). */
function upsertRow(db: ReturnType<typeof getLocalDb>, table: string, key: string, body: Record<string, unknown>) {
  const cols = columnsOf(db, table);
  const bools = BOOL_COLS[table] || [];
  const data: Record<string, string | number | null> = {};
  for (const [k, v] of Object.entries(body)) {
    if (!cols.has(k)) continue;
    if (v === null || v === undefined) data[k] = null;
    else if (bools.includes(k)) data[k] = v ? 1 : 0;
    else if (typeof v === 'object') data[k] = JSON.stringify(v);
    else if (typeof v === 'boolean') data[k] = v ? 1 : 0;
    else data[k] = v as string | number;
  }
  if (cols.has('updated_at') && !('updated_at' in data)) data.updated_at = new Date().toISOString();
  const names = Object.keys(data);
  if (!names.includes(key)) throw new Error('missing key');
  const update = names.filter((n) => n !== key).map((n) => `${n} = excluded.${n}`).join(', ');
  db.prepare(
    `INSERT INTO ${table} (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')}) ON CONFLICT(${key}) DO ${update ? `UPDATE SET ${update}` : 'NOTHING'}`,
  ).run(...Object.values(data));
}

function emailOf(db: ReturnType<typeof getLocalDb>, userId: string): string | null {
  return (db.prepare('SELECT email FROM users WHERE id = ?').get(userId) as { email: string } | undefined)?.email ?? null;
}

/** References are made in the browser: one that is already used by a booking or a request is refused. */
function refUsed(db: ReturnType<typeof getLocalDb>, ref: string): boolean {
  return Boolean(db.prepare('SELECT 1 FROM bookings WHERE ref = ? UNION ALL SELECT 1 FROM quote_requests WHERE ref = ?').get(ref, ref));
}
const refUsedAnswer = () => NextResponse.json({ code: '23505', message: 'Please press send again' }, { status: 409 });

const RESERVED_PARAMS = new Set(['select', 'order', 'limit', 'offset', 'on_conflict']);

function parseInValues(raw: string): string[] {
  const inner = raw.slice(4, -1); // strip in.( and )
  const out: string[] = [];
  let cur = '';
  let inQuote = false;
  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i];
    if (ch === '"') {
      inQuote = !inQuote;
    } else if (ch === ',' && !inQuote) {
      if (cur.trim()) out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

/** or=(ref.ilike.*abc*,name.ilike.*abc*): the staff search. Other forms are not known here (null). */
function parseOr(val: string): Array<{ col: string; text: string }> | null {
  if (!val.startsWith('(') || !val.endsWith(')')) return null;
  const parts = val.slice(1, -1).split(',').map((p) => /^([a-z_]+)\.ilike\.(.+)$/.exec(p));
  return parts.every((p) => p) ? parts.map((p) => ({ col: p![1], text: p![2].replace(/\*/g, '%') })) : null;
}

function buildWhere(
  table: string,
  params: URLSearchParams,
  extraClauses: string[] = [],
  extraValues: (string | number | null)[] = [],
) {
  const clauses = [...extraClauses];
  const values: (string | number | null)[] = [...extraValues];

  for (const [key, val] of params.entries()) {
    if (RESERVED_PARAMS.has(key)) continue;
    if (!/^[a-z_]+$/.test(key)) continue;

    if (key === 'or') {
      const any = parseOr(val);
      clauses.push(any ? `(${any.map((p) => `${p.col} LIKE ?`).join(' OR ')})` : '1 = 0');
      if (any) values.push(...any.map((p) => p.text));
    } else if (val.startsWith('eq.')) {
      let v: string | number = val.slice(3);
      if ((BOOL_COLS[table] || []).includes(key) && (v === 'true' || v === 'false')) v = v === 'true' ? 1 : 0;
      clauses.push(`${key} = ?`);
      values.push(v);
    } else if (val.startsWith('neq.')) {
      clauses.push(`${key} != ?`);
      values.push(val.slice(4));
    } else if (val.startsWith('gt.')) {
      clauses.push(`${key} > ?`);
      values.push(val.slice(3));
    } else if (val.startsWith('lt.')) {
      clauses.push(`${key} < ?`);
      values.push(val.slice(3));
    } else if (val.startsWith('like.')) {
      clauses.push(`${key} LIKE ?`);
      values.push(val.slice(5).replace(/\*/g, '%'));
    } else if (val.startsWith('in.(') && val.endsWith(')')) {
      const items = parseInValues(val);
      if (items.length) {
        clauses.push(`${key} IN (${items.map(() => '?').join(',')})`);
        values.push(...items);
      } else {
        clauses.push('1 = 0');
      }
    } else {
      // A filter this server does not know must match nothing, never everything.
      clauses.push('1 = 0');
    }
  }

  const sql = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  return { sql, values };
}

function parseJsonSafe(raw: unknown, fallback: unknown) {
  if (typeof raw !== 'string') return raw ?? fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function hydrateRow(table: string, row: Record<string, unknown>): Record<string, unknown> {
  const copy = { ...row };
  for (const group of JSON_COLS[table] || []) {
    for (const col of group.cols) if (col in copy) copy[col] = parseJsonSafe(copy[col], group.fallback);
  }
  for (const col of BOOL_COLS[table] || []) if (col in copy) copy[col] = copy[col] === 1 || copy[col] === true;
  return copy;
}

function orderClause(orderParam: string | null): string {
  const parts = (orderParam || '')
    .split(',')
    .map((part) => part.split('.'))
    .filter(([col]) => /^[a-z_]+$/.test(col))
    .map(([col, dir]) => `${col} ${dir?.toLowerCase() === 'desc' ? 'DESC' : 'ASC'}`);
  return parts.length ? `ORDER BY ${parts.join(', ')}` : '';
}

// What people who are not staff may read from reviews (as the database grants said before).
const PUBLIC_REVIEW_COLS = ['id', 'name', 'product_title', 'rating', 'body', 'approved', 'created_at', 'show_photo', 'public_photo'];

function selectColumns(selectParam: string | null): string {
  if (!selectParam || selectParam === '*') return '*';
  const cols = selectParam
    .split(',')
    .map((s) => s.trim())
    .map((s) => (/^[a-z_]+:[a-z_]+$/.test(s) ? `${s.split(':')[1]} AS ${s.split(':')[0]}` : s))
    .filter((s) => /^[a-z_]+( AS [a-z_]+)?$/.test(s));
  return cols.length ? cols.join(', ') : '*';
}

/** A filter, column or sort name the table does not have (or the visitor may not use). Null when all are fine. */
function unknownColumn(
  db: ReturnType<typeof getLocalDb>,
  table: string,
  params: URLSearchParams,
  allowed: Set<string> = columnsOf(db, table),
): string | null {
  for (const [key, val] of params.entries()) {
    if (key === 'or') {
      const wrong = parseOr(val)?.find((p) => !allowed.has(p.col));
      if (wrong) return wrong.col;
      continue;
    }
    if (!RESERVED_PARAMS.has(key) && !allowed.has(key)) return key;
  }
  for (const part of (params.get('select') || '*').split(',')) {
    const col = part.trim().split(':').pop() || '';
    if (!col || col === '*' || (table === 'reviews' && col === 'bookings(ref)')) continue;
    if (!allowed.has(col)) return col;
  }
  for (const part of (params.get('order') || '').split(',')) {
    const col = part.split('.')[0].trim();
    if (col && !allowed.has(col)) return col;
  }
  return null;
}

const MAX_PRICE = 100_000_000;

/** Checks the numbers staff save, so a wrong one can never reach a customer's price. Null when all are fine. */
function badNumber(table: string, body: Record<string, unknown>): string | null {
  const inRange = (key: string, min: number, max: number, whole = false) => {
    if (!(key in body)) return true;
    const raw = body[key];
    if (typeof raw !== 'number' && (typeof raw !== 'string' || !raw.trim())) return false;
    const n = Number(raw);
    return Number.isFinite(n) && n >= min && n <= max && (!whole || Number.isInteger(n));
  };
  const orEmpty = (key: string, min: number, max: number, whole = false) =>
    body[key] === null || body[key] === undefined || inRange(key, min, max, whole);
  if (table === 'coupons' && !inRange('percent', 1, 90, true)) return 'Enter a discount from 1 to 90 percent';
  if (table === 'products') {
    if (!inRange('price', 0, MAX_PRICE, true) || !orEmpty('old_price', 0, MAX_PRICE, true)) return 'Enter a correct price';
    if ('title' in body && !String(body.title ?? '').trim()) return 'Enter the name of the package';
    if (!orEmpty('seats_left', 0, 100_000, true)) return 'Enter a correct number of seats';
    if ('departures' in body) {
      const dates = body.departures || [];
      if (!Array.isArray(dates) || dates.some((d) => !isRealDate(d))) return 'One of the departure dates is not a real date';
      body.departures = [...new Set(dates as string[])].sort();
    }
  }
  if (table === 'bookings') {
    if (!inRange('amount', 0, MAX_PRICE, true)) return 'Enter a correct amount';
    if (!inRange('travellers', 1, 1000, true)) return 'Enter a correct number of travellers';
  }
  return null;
}

/** What a role needs to read a table that only staff read. The chat, tasks and presence are for all staff. */
const READ_RIGHTS: Record<string, Right> = {
  quote_requests: 'seeBookings',
  payment_settings: 'seeBookings',
  staff_activity: 'seeBookings',
  coupons: 'coupons',
  pos_sales: 'makeReceipts',
};

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ table: string }> },
) {
  const { table } = await context.params;
  if (!ALLOWED_TABLES.has(table)) {
    return NextResponse.json({ message: 'Table not found' }, { status: 404 });
  }

  const auth = getAuthFromRequest(req);
  const db = getLocalDb();
  const params = req.nextUrl.searchParams;

  if (table === 'documents') {
    return NextResponse.json({ message: 'Forbidden' }, { status: 401 });
  }

  const extraClauses: string[] = [];
  const extraValues: (string | number | null)[] = [];
  const seesReviews = can(auth, 'reviews');

  if (table === 'products') {
    if (!can(auth, 'packages')) {
      extraClauses.push('active = 1');
    }
  } else if (table === 'bookings') {
    if (!auth) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    // Staff whose role does not include bookings still see their own trips, as any customer does.
    if (!can(auth, 'seeBookings')) {
      extraClauses.push('user_id = ?');
      extraValues.push(auth.id);
    }
  } else if (table === 'booking_offers') {
    if (!auth) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    if (!can(auth, 'seeBookings')) {
      extraClauses.push('booking_id IN (SELECT id FROM bookings WHERE user_id = ?)');
      extraValues.push(auth.id);
    }
  } else if (table === 'profiles') {
    if (!auth) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    // Profiles hold passport numbers: only for those who make the bookings.
    if (!can(auth, 'bookings')) {
      extraClauses.push('id = ?');
      extraValues.push(auth.id);
    }
  } else if (table === 'reviews') {
    // Approved reviews are public; a customer also sees their own; staff who handle reviews see all.
    if (!auth) extraClauses.push('approved = 1');
    else if (!seesReviews) {
      extraClauses.push('(approved = 1 OR user_id = ?)');
      extraValues.push(auth.id);
    }
  } else if (table === 'business_settings' || table === 'site_content') {
    // readable by everyone
  } else if (table === 'saved_travellers') {
    if (!auth) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    extraClauses.push('user_id = ?');
    extraValues.push(auth.id);
  } else {
    // quote_requests, staff_tasks, staff_messages, staff_presence, staff_activity, coupons, payment_settings, pos_sales
    if (!auth) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    if (!auth.isAdmin) return NextResponse.json({ message: 'Forbidden' }, { status: 403 });
    const needs = READ_RIGHTS[table];
    if (needs && !can(auth, needs)) return roleRefusal();
    if (table === 'pos_sales' && !can(auth, 'receipts')) {
      extraClauses.push('sold_by = ?');
      extraValues.push(auth.email);
    }
    if (table === 'staff_messages') {
      // Direct messages are only for the two people in them.
      const rule = roomRule(auth.email);
      extraClauses.push(rule.clause);
      extraValues.push(rule.value);
    }
  }

  let readable = columnsOf(db, table);
  if (table === 'reviews' && !seesReviews) {
    readable = new Set(PUBLIC_REVIEW_COLS);
    if (auth) {
      // Which booking a review belongs to is only for the person who wrote it.
      readable.add('booking_id');
      const asksBooking = params.has('booking_id') || `${params.get('select')},${params.get('order')}`.includes('booking_id');
      if (asksBooking) {
        extraClauses.push('user_id = ?');
        extraValues.push(auth.id);
      }
    }
  }
  const unknown = unknownColumn(db, table, params, readable);
  if (unknown) return NextResponse.json({ message: `Unknown column ${unknown.slice(0, 40)}` }, { status: 400 });

  const { sql, values } = buildWhere(table, params, extraClauses, extraValues);
  let cols = selectColumns(params.get('select'));
  const wantsBookingRef = table === 'reviews' && seesReviews && Boolean(params.get('select')?.includes('bookings(ref)'));
  if (wantsBookingRef) cols += ', (SELECT ref FROM bookings WHERE bookings.id = reviews.booking_id) AS booking_ref';
  if (table === 'reviews' && !seesReviews) {
    if (cols === '*') cols = PUBLIC_REVIEW_COLS.join(', ');
  }
  const order = orderClause(params.get('order'));
  const limitNum = Number.parseInt(params.get('limit') || '', 10);
  const offsetNum = Number.parseInt(params.get('offset') || '', 10);
  const offset = Number.isFinite(offsetNum) && offsetNum > 0 ? ` OFFSET ${offsetNum}` : '';
  const max = Number.isFinite(limitNum) && limitNum > 0 ? Math.min(limitNum, 1000) : offset ? 1000 : 0;
  const limit = max ? `LIMIT ${max}${offset}` : '';

  const rows = db
    .prepare(`SELECT ${cols} FROM ${table} ${sql} ${order} ${limit}`)
    .all(...values) as Array<Record<string, unknown>>;

  if (wantsBookingRef) {
    for (const row of rows) {
      row.bookings = row.booking_ref ? { ref: row.booking_ref } : null;
      delete row.booking_ref;
    }
  }

  // The portal asks who is signed in: a role the owner added brings along what it opens.
  if (table === 'profiles' && auth?.roleRights && params.get('id') === `eq.${auth.id}` && rows[0]) rows[0].role_rights = auth.roleRights;

  // Staff see when an email about a booking or request did not go out.
  if (can(auth, 'seeBookings') && (table === 'bookings' || table === 'quote_requests')) {
    const unsent = unsentMail(rows.map((r) => String(r.ref || '')).filter(Boolean));
    for (const row of rows) if (unsent.has(String(row.ref))) row.mail_unsent = unsent.get(String(row.ref));
    // The same receipt, or the same bank number, sent for two bookings: whoever checks the payment has to see that.
    if (table === 'bookings') {
      const twin = db.prepare(
        "SELECT ref FROM bookings WHERE id <> ? AND ((receipt_hash = ? AND receipt_hash <> '') OR (payment_ref = ? AND payment_ref <> '')) ORDER BY created_at LIMIT 1",
      );
      for (const row of rows) {
        if (row.status !== 'payment_review' || !(row.receipt_hash || row.payment_ref)) continue;
        const other = twin.get(String(row.id), String(row.receipt_hash || ''), String(row.payment_ref || '')) as { ref: string } | undefined;
        if (other) row.receipt_twin = other.ref;
      }
    }
  }

  return NextResponse.json(rows.map((r) => hydrateRow(table, r)));
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ table: string }> },
) {
  const { table } = await context.params;
  if (!ALLOWED_TABLES.has(table)) {
    return NextResponse.json({ message: 'Table not found' }, { status: 404 });
  }

  const auth = getAuthFromRequest(req);
  const db = getLocalDb();
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const prefer = req.headers.get('prefer') || '';
  const returnRep = prefer.includes('return=representation');

  if (table === 'quote_requests') {
    const ref = String(body.ref || '');
    const phone = String(body.phone || '');
    const details = String(body.details || '');
    const company = body.company ? String(body.company) : null;

    if (!/^TT-[A-Z0-9]{6}$/.test(ref)) {
      return NextResponse.json(
        { code: '23514', message: 'new row violates check constraint' },
        { status: 400 },
      );
    }
    if (refUsed(db, ref)) return refUsedAnswer();
    if (details.length > 4000 || phone.length > 30 || (company && company.length > 200)) {
      return NextResponse.json({ message: 'That request is too long' }, { status: 400 });
    }
    const email = String(body.email || '').trim();
    if (email && (!isEmail(email) || email.length > 200)) {
      return NextResponse.json({ message: 'Enter a valid email address' }, { status: 400 });
    }
    if (!auth?.isAdmin) {
      const since = new Date(Date.now() - 10 * 60 * 1000).toISOString();
      const recentRows = db
        .prepare('SELECT phone FROM quote_requests WHERE created_at > ?')
        .all(since) as Array<{ phone: string }>;
      const digits = phone.replace(/\D/g, '').slice(-10);
      const sameDigits = digits
        ? recentRows.filter((r) => r.phone.replace(/\D/g, '').slice(-10) === digits).length
        : 0;
      // Counted per visitor, so one sender cannot block the form for everyone; the overall cap is only a safety net.
      const perVisitor = rateLimit(`quote:${clientIp(req)}`, 8, 10 * 60 * 1000);
      if (!perVisitor.ok || recentRows.length >= 300 || sameDigits >= 3) {
        return NextResponse.json(
          {
            message:
              'Too many requests. Please try again later or message us on WhatsApp',
          },
          { status: 429 },
        );
      }
    }

    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    db.prepare(
      `INSERT INTO quote_requests (id, ref, status, service, name, phone, email, company, details, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      ref,
      'new',
      body.service ? String(body.service).slice(0, 40) : null,
      body.name ? String(body.name).slice(0, 100) : null,
      phone,
      email || null,
      company,
      details,
      createdAt,
    );
    addAutoTask(db, 'enquiry', ref);
    if (email) void emailCustomer(email, body.service === 'Refund' ? 'refund_received' : 'received', ref);
    void notifyStaff('New request', ref);

    if (!returnRep) return new NextResponse(null, { status: 201 });
    const row = db.prepare('SELECT * FROM quote_requests WHERE id = ?').get(id) as Record<
      string,
      unknown
    >;
    return NextResponse.json([row], { status: 201 });
  }

  if (table === 'bookings') {
    if (!auth) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    const id = crypto.randomUUID();
    const ref = String(body.ref || '');
    if (!/^TT-[A-Z0-9]{6}$/.test(ref)) {
      return NextResponse.json(
        { code: '23514', message: 'Invalid booking reference' },
        { status: 400 },
      );
    }
    if (refUsed(db, ref)) return refUsedAnswer();
    const travellers = body.travellers === undefined || body.travellers === null ? 1 : Number(body.travellers);
    if (!Number.isInteger(travellers) || travellers < 1 || travellers > 50) {
      return NextResponse.json({ message: 'Choose between 1 and 50 travellers' }, { status: 400 });
    }
    if (
      String(body.lead_name || '').length > 150 ||
      String(body.phone || '').length > 30 ||
      String(body.product_title || '').length > 300 ||
      String(body.product_type || '').length > 40 ||
      String(body.travel_date || '').length > 40 ||
      JSON.stringify(body.details || {}).length > 12000
    ) {
      return NextResponse.json({ message: 'That request is too long' }, { status: 400 });
    }
    // Staff who do not work on bookings order for themselves as any customer does, at the website's price.
    const works = can(auth, 'bookings');
    const wrong = works && body.amount ? badNumber('bookings', { amount: body.amount }) : null;
    if (wrong) return NextResponse.json({ message: wrong }, { status: 400 });
    let status = works && body.status ? String(body.status) : 'quote_requested';
    if (!(BOOKING_STATUSES as readonly string[]).includes(status)) return NextResponse.json({ message: 'Choose a status from the list' }, { status: 400 });
    const early = works ? statusProblem(auth, 'quote_requested', status) : null;
    if (early) return roleRefusal(early);
    let amount = works && body.amount ? Number(body.amount) : 0;
    // Buying a package: the price comes from the package, never from the browser (as in price_booking).
    const buys = !works && !['flight', 'hotel', 'transport', 'custom'].includes(String(body.product_type || 'custom'));
    if (buys) {
      const productId = String((body.details as { product_id?: unknown } | undefined)?.product_id || '');
      const product = db
        .prepare('SELECT title, price, old_price, type, departures, highlights, seats_left FROM products WHERE id = ? AND active = 1')
        .get(productId) as
        | { title: string; price: number; old_price: number | null; type: string; departures: string | null; highlights: string | null; seats_left: number | null }
        | undefined;
      if (!product) {
        return NextResponse.json({ message: 'Package not available' }, { status: 400 });
      }
      body.product_title = product.title;
      body.product_type = product.type;
      if (product.type === 'hotel' || product.type === 'transport') {
        // Priced by staff: the customer only asks for a quote.
        amount = 0;
        status = 'quote_requested';
      } else {
        const departures = JSON.parse(product.departures || '[]') as string[];
        const date = String(body.travel_date || '');
        if (departures.length && !bookableDates(departures, todayIso()).includes(date)) {
          return NextResponse.json({ message: 'That departure date is not available' }, { status: 400 });
        }
        const people = travellers;
        if (product.seats_left !== null && people > product.seats_left) {
          const message =
            product.seats_left === 0
              ? 'This group is fully booked'
              : `Only ${product.seats_left} ${product.seats_left === 1 ? 'seat' : 'seats'} left in this group`;
          return NextResponse.json({ message }, { status: 400 });
        }
        const highlights = parseJsonSafe(product.highlights, []) as string[];
        // Family prices, minimum numbers and "ask us" packages are priced by staff first, as on the website.
        if (!canBuy({ type: product.type as PackageType, price: product.price, seats_left: null, highlights, departures }, todayIso())) {
          return NextResponse.json({ message: 'This package needs a price from us first' }, { status: 400 });
        }
        // The online price is for a sharing room only.
        const details = (body.details || {}) as { lines?: unknown; coupon?: unknown; city?: unknown };
        // Some packages cost more from one city than from another: the price follows the city the customer chose.
        let each = product.price;
        const cities = cityPricesNow({
          price: product.price,
          old_price: product.old_price,
          highlights,
        });
        if (cities.length) {
          const chosen = cities.find((c) => c.city === details.city);
          if (!chosen) return NextResponse.json({ message: 'Choose the city you leave from' }, { status: 400 });
          each = chosen.price;
        }
        if (product.type === 'umrah' && Array.isArray(details.lines)) {
          details.lines = [...details.lines.filter((l) => !String(l).startsWith('Room:')), 'Room: Sharing'];
        }
        amount = each * people;
        status = 'pending_payment';
        // Coupon (as price_coupon): old "Coupon ..." lines are dropped, then the code is checked again here.
        const lines = Array.isArray(details.lines) ? details.lines.filter((l) => !String(l).startsWith('Coupon ')) : [];
        const code = String(details.coupon || '').trim().toUpperCase();
        delete details.coupon;
        if (code) {
          const coupon = db
            .prepare('SELECT percent FROM coupons WHERE code = ? AND active = 1 AND (expires_on IS NULL OR expires_on >= ?)')
            .get(code, todayIso()) as { percent: number } | undefined;
          if (!coupon) return NextResponse.json({ message: 'That coupon code is not valid' }, { status: 400 });
          const off = Math.min(amount, Math.max(0, Math.round((amount * coupon.percent) / 100)));
          amount -= off;
          lines.push(`Coupon ${code}: PKR ${off.toLocaleString('en-US')} off (${coupon.percent}%)`);
          details.coupon = code;
        }
        details.lines = lines;
        body.details = details;
      }
    }
    if (!buys && !works) {
      // A coupon only applies to a package order (as price_coupon did): drop any coupon the browser sent.
      const details = (body.details || {}) as { lines?: unknown; coupon?: unknown };
      delete details.coupon;
      if (Array.isArray(details.lines)) details.lines = details.lines.filter((l) => !String(l).startsWith('Coupon '));
      body.details = details;
    }
    // Every booking emails the customer and the office, so one account cannot send them without end.
    if (!works && (!rateLimit(`booking:${auth.id}`, 6, 10 * 60 * 1000).ok || !rateLimit(`booking-day:${auth.id}`, 25, 24 * 60 * 60 * 1000).ok)) {
      return NextResponse.json({ message: 'Too many requests. Please try again later or message us on WhatsApp' }, { status: 429 });
    }
    const createdAt = new Date().toISOString();

    db.prepare(
      `INSERT INTO bookings (id, user_id, ref, product_type, product_title, travel_date, travellers, lead_name, phone, amount, status, details, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      auth.id,
      ref,
      String(body.product_type || 'custom'),
      String(body.product_title || ''),
      body.travel_date ? String(body.travel_date) : null,
      travellers,
      String(body.lead_name || ''),
      String(body.phone || ''),
      amount,
      status,
      JSON.stringify(body.details || {}),
      createdAt,
    );
    if (status === 'pending_payment') fillPaymentDetails(db, id);
    // No reminder to send the bank details when the booking already shows them.
    const canPay = db.prepare("SELECT 1 FROM booking_offers WHERE booking_id = ? AND payment_instructions <> ''").get(id);
    if (!canPay) addAutoTask(db, 'booking', ref, status);
    if (status === 'confirmed' && syncSeats(db, id)) revalidatePath('/', 'layout');
    void emailCustomer(auth.email, status === 'pending_payment' ? 'order_placed' : 'received', ref);
    void notifyStaff('New booking', ref);

    if (!returnRep) return new NextResponse(null, { status: 201 });
    const row = db.prepare('SELECT * FROM bookings WHERE id = ?').get(id) as Record<
      string,
      unknown
    >;
    return NextResponse.json([hydrateRow('bookings', row)], { status: 201 });
  }

  if (table === 'saved_travellers') {
    if (!auth) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    const count = (db.prepare('SELECT COUNT(*) AS n FROM saved_travellers WHERE user_id = ?').get(auth.id) as { n: number }).n;
    if (count >= 20) return NextResponse.json({ message: 'You can save up to 20 travellers' }, { status: 400 });
    const id = crypto.randomUUID();
    db.prepare('INSERT INTO saved_travellers (id, user_id, name, passport_expiry) VALUES (?, ?, ?, ?)').run(
      id,
      auth.id,
      String(body.name || '').slice(0, 100),
      body.passport_expiry ? String(body.passport_expiry) : null,
    );
    if (!returnRep) return new NextResponse(null, { status: 201 });
    return NextResponse.json([db.prepare('SELECT * FROM saved_travellers WHERE id = ?').get(id)], { status: 201 });
  }

  // Remaining inserts/upserts require staff admin
  if (!auth) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  if (!auth.isAdmin) return NextResponse.json({ message: 'Forbidden' }, { status: 403 });
  if (!mayWrite(auth, table)) return roleRefusal();

  // Settings and shop-wide content: one row per key, saved with only the columns that were sent.
  const keyed: Record<string, string> = { coupons: 'code', site_content: 'key', business_settings: 'id', payment_settings: 'id' };
  if (keyed[table]) {
    if ((table === 'business_settings' || table === 'payment_settings') && !auth.isOwner) {
      return NextResponse.json({ message: 'Forbidden' }, { status: 403 });
    }
    const row: Record<string, unknown> = { ...body };
    if (table === 'business_settings' || table === 'payment_settings') row.id = 1;
    if (table === 'coupons') row.code = String(row.code || '').trim().toUpperCase();
    let payBefore = '';
    if (table === 'payment_settings') {
      const sent = (body.fields && typeof body.fields === 'object' ? body.fields : {}) as Record<string, unknown>;
      const fields: PayFields = {};
      for (const [key] of PAY_FIELDS) if (sent[key]) fields[key] = String(sent[key]).trim().slice(0, 80);
      const problem = payProblem(fields);
      if (problem) return NextResponse.json({ message: problem }, { status: 400 });
      row.fields = fields;
      row.details = payText(fields);
      payBefore = (db.prepare('SELECT details FROM payment_settings').get() as { details: string } | undefined)?.details || '';
    }
    const wrong = badNumber(table, row);
    if (wrong) return NextResponse.json({ message: wrong }, { status: 400 });
    try {
      upsertRow(db, table, keyed[table], row);
    } catch {
      return NextResponse.json({ message: 'Missing value' }, { status: 400 });
    }
    if (table === 'payment_settings') {
      // A corrected account also reaches customers who have not paid yet: nobody may pay into the old one.
      if (payBefore) {
        db.prepare(
          `UPDATE booking_offers SET payment_instructions = ? WHERE payment_instructions = ?
           AND booking_id IN (SELECT id FROM bookings WHERE status IN ('quote_requested', 'pending_payment'))`,
        ).run(String(row.details), payBefore);
      }
      // Customers already waiting to pay, with nowhere to pay into, get the details as soon as they are saved.
      const waiting = db.prepare("SELECT id FROM bookings WHERE status = 'pending_payment'").all() as Array<{ id: string }>;
      for (const b of waiting) fillPaymentDetails(db, b.id);
      if (row.details !== payBefore) {
        // Written and emailed by the server itself, so a browser cannot leave it out.
        db.prepare('INSERT INTO staff_activity (id, actor, action, ref) VALUES (?, ?, ?, NULL)').run(crypto.randomUUID(), auth.email, 'payment details changed');
        void notifyBankChange(auth.email, payEndings(row.fields as PayFields));
        // The footer and the questions name the ways to pay.
        revalidatePath('/', 'layout');
      }
    }
    const where = table === 'coupons' ? ['code', row.code] : table === 'site_content' ? ['key', row.key] : ['id', 1];
    if (!returnRep) return new NextResponse(null, { status: 201 });
    const saved = db.prepare(`SELECT * FROM ${table} WHERE ${where[0]} = ?`).get(where[1] as string | number) as Record<string, unknown>;
    return NextResponse.json([hydrateRow(table, saved)], { status: 201 });
  }

  if (table === 'products') {
    const wrong = badNumber(table, body);
    if (wrong) return NextResponse.json({ message: wrong }, { status: 400 });
    const id = crypto.randomUUID();
    // Every column the form sends is saved (old price, seats left and so on); unknown keys are dropped.
    upsertRow(db, table, 'id', {
      ...body,
      id,
      type: String(body.type || 'tour'),
      title: String(body.title || ''),
      location: String(body.location || ''),
      duration: String(body.duration || ''),
      price: Number(body.price) || 0,
      departures: body.departures || [],
      highlights: body.highlights || [],
      includes: body.includes || [],
      image_url: body.image_url ? String(body.image_url) : null,
      active: Boolean(body.active),
      created_at: new Date().toISOString(),
    });
    const row = db.prepare('SELECT * FROM products WHERE id = ?').get(id) as Record<
      string,
      unknown
    >;
    return NextResponse.json(returnRep ? [hydrateRow('products', row)] : null, { status: 201 });
  }

  if (table === 'booking_offers') {
    const bookingId = String(body.booking_id || '');
    const existing = db
      .prepare('SELECT * FROM booking_offers WHERE booking_id = ?')
      .get(bookingId) as Record<string, unknown> | undefined;

    const optionsJson =
      'options' in body ? JSON.stringify(body.options || []) : String(existing?.options || '[]');
    let instructions =
      'payment_instructions' in body
        ? String(body.payment_instructions || '')
        : String(existing?.payment_instructions || '');
    if (!auth.isOwner) {
      // Only the owner changes how customers pay: staff keep the saved details (as keep_owner_payment_details did).
      const saved = (db.prepare("SELECT details FROM payment_settings WHERE details <> ''").get() as { details: string } | undefined)?.details;
      instructions = saved ?? String(existing?.payment_instructions || '');
    }
    const chosen =
      'chosen' in body
        ? body.chosen === null
          ? null
          : Number(body.chosen)
        : (existing?.chosen as number | null) ?? null;
    const ticketPath =
      'ticket_path' in body
        ? (body.ticket_path ? String(body.ticket_path) : null)
        : (existing?.ticket_path as string | null) ?? null;
    const customer = db.prepare('SELECT user_id, status FROM bookings WHERE id = ?').get(bookingId) as { user_id: string; status: string } | undefined;
    if (!customer) return NextResponse.json({ message: 'That booking was not found' }, { status: 404 });
    let ticketFiles = String(existing?.ticket_files || '[]');
    if ('ticket_path' in body || 'ticket_files' in body) {
      if (customer.status !== 'confirmed' && !can(auth, 'payments')) {
        return roleRefusal('The payment is not confirmed yet, so the ticket cannot be sent');
      }
      const files = Array.isArray(body.ticket_files) ? body.ticket_files : ticketPath ? [ticketPath] : [];
      // Only this customer's own ticket files: a wrong path would send one customer's papers to another.
      if (files.length > MAX_TICKET_FILES || files.some((f) => !isTicketPath(f, customer.user_id)) || (files[0] ?? null) !== ticketPath) {
        return NextResponse.json({ message: 'Those ticket files are not valid' }, { status: 400 });
      }
      ticketFiles = JSON.stringify(files);
    }
    const updatedAt = String(body.updated_at || new Date().toISOString());

    db.prepare(
      `INSERT INTO booking_offers (booking_id, options, payment_instructions, chosen, ticket_path, ticket_files, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(booking_id) DO UPDATE SET
         options = excluded.options,
         payment_instructions = excluded.payment_instructions,
         chosen = excluded.chosen,
         ticket_path = excluded.ticket_path,
         ticket_files = excluded.ticket_files,
         updated_at = excluded.updated_at`,
    ).run(bookingId, optionsJson, instructions, chosen, ticketPath, ticketFiles, updatedAt);

    if (Array.isArray(body.options) && body.options.length > 0 && chosen === null && optionsJson !== String(existing?.options ?? '')) {
      const owner = db.prepare('SELECT user_id, ref FROM bookings WHERE id = ?').get(bookingId) as { user_id: string; ref: string } | undefined;
      if (owner) void emailCustomer(emailOf(db, owner.user_id), 'price_ready', owner.ref);
    }
    if (!returnRep) return new NextResponse(null, { status: 201 });
    const row = db
      .prepare('SELECT * FROM booking_offers WHERE booking_id = ?')
      .get(bookingId) as Record<string, unknown>;
    return NextResponse.json([hydrateRow('booking_offers', row)], { status: 201 });
  }

  if (table === 'staff_tasks') {
    const id = crypto.randomUUID();
    db.prepare(
      `INSERT INTO staff_tasks (id, title, status, priority, assignee, due, ref, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      String(body.title || ''),
      String(body.status || 'todo'),
      String(body.priority || 'normal'),
      body.assignee ? String(body.assignee) : null,
      body.due ? String(body.due) : null,
      body.ref ? String(body.ref) : null,
      auth.email,
    );
    if (!returnRep) return new NextResponse(null, { status: 201 });
    const row = db.prepare('SELECT * FROM staff_tasks WHERE id = ?').get(id) as Record<
      string,
      unknown
    >;
    return NextResponse.json([row], { status: 201 });
  }

  if (table === 'staff_messages') {
    const saved = addMessage(db, auth.email, body);
    if (saved.status === 201 && !returnRep) return new NextResponse(null, { status: 201 });
    return NextResponse.json(saved.status === 201 ? [hydrateRow(table, saved.data as Record<string, unknown>)] : saved.data, { status: saved.status });
  }

  if (table === 'staff_presence') {
    const email = auth.email;
    const lastSeen = new Date().toISOString();
    db.prepare(
      `INSERT INTO staff_presence (email, last_seen) VALUES (?, ?)
       ON CONFLICT(email) DO UPDATE SET last_seen = excluded.last_seen`,
    ).run(email, lastSeen);
    return new NextResponse(null, { status: 201 });
  }

  if (table === 'staff_activity') {
    const id = crypto.randomUUID();
    db.prepare('INSERT INTO staff_activity (id, actor, action, ref) VALUES (?, ?, ?, ?)').run(
      id,
      auth.email, // never a name from the browser: nobody can write as somebody else
      String(body.action || ''),
      body.ref ? String(body.ref) : null,
    );
    return new NextResponse(null, { status: 201 });
  }

  return NextResponse.json({ message: 'Unsupported table' }, { status: 400 });
}

/** Staff only move a request along: what the customer wrote is never rewritten. */
function requestChangeProblem(auth: StaffPerson | null, row: Record<string, unknown>, body: Record<string, unknown>): string | null {
  if (Object.keys(body).some((k) => k !== 'status')) return 'Only the status of a request can be changed';
  return requestStatusProblem(auth, row.service, row.status, body.status);
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ table: string }> },
) {
  const { table } = await context.params;
  if (!ALLOWED_TABLES.has(table)) {
    return NextResponse.json({ message: 'Table not found' }, { status: 404 });
  }
  const auth = getAuthFromRequest(req);
  const rule = writeRule(table, auth);
  if (!rule.ok) return NextResponse.json({ message: rule.message }, { status: rule.status });

  const db = getLocalDb();
  const params = req.nextUrl.searchParams;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const prefer = req.headers.get('prefer') || '';
  const returnRep = prefer.includes('return=representation');

  const unknown = unknownColumn(db, table, params);
  if (unknown) return NextResponse.json({ message: `Unknown column ${unknown.slice(0, 40)}` }, { status: 400 });
  const { sql, values } = buildWhere(table, params, rule.clauses, rule.values);
  if (![...params.keys()].some((k) => !RESERVED_PARAMS.has(k))) {
    return NextResponse.json({ message: 'Missing filter' }, { status: 400 });
  }

  const existing = db.prepare(`SELECT * FROM ${table} ${sql}`).all(...values) as Array<
    Record<string, unknown>
  >;
  if (!existing.length) {
    return NextResponse.json(returnRep ? [] : null);
  }

  const wrong = badNumber(table, body);
  if (wrong) return NextResponse.json({ message: wrong }, { status: 400 });
  if (table === 'bookings' || table === 'quote_requests') {
    for (const row of existing) {
      const problem = table === 'bookings' ? bookingChangeProblem(auth, row, body) : requestChangeProblem(auth, row, body);
      if (problem) return roleRefusal(problem);
    }
  }

  const sets: string[] = [];
  const setVals: (string | number | null)[] = [];
  const known = columnsOf(db, table);
  for (const [k, v] of Object.entries(body)) {
    // A field the table does not have is ignored, so a save never fails on it.
    if (!/^[a-z_]+$/.test(k) || !known.has(k)) continue;
    if (FIXED_COLS[table]?.includes(k)) continue;
    sets.push(`${k} = ?`);
    if (table === 'products' && ['departures', 'highlights', 'includes'].includes(k)) {
      setVals.push(JSON.stringify(v || []));
    } else if ((BOOL_COLS[table] || []).includes(k)) {
      setVals.push(v ? 1 : 0);
    } else if (v === null || v === undefined) {
      setVals.push(null);
    } else if (typeof v === 'object') {
      setVals.push(JSON.stringify(v));
    } else {
      setVals.push(v as string | number);
    }
  }

  if (!sets.length) {
    return NextResponse.json(returnRep ? existing.map((r) => hydrateRow(table, r)) : null);
  }

  if (table === 'products') {
    sets.push('updated_at = ?');
    setVals.push(new Date().toISOString());
  }
  // Why an earlier payment was refused no longer counts once the booking moves on.
  if (table === 'bookings' && 'status' in body && body.status !== 'pending_payment') sets.push('payment_problem = NULL');
  db.prepare(`UPDATE ${table} SET ${sets.join(', ')} ${sql}`).run(...setVals, ...values);
  if (table === 'reviews') syncPublicPhotos(db);
  if (table === 'bookings' && 'status' in body) {
    let seatsChanged = false;
    for (const row of existing) if (row.status !== body.status && syncSeats(db, String(row.id))) seatsChanged = true;
    // The website shows the seats left, so its saved pages are made again.
    if (seatsChanged) revalidatePath('/', 'layout');
  }

  if (table === 'bookings' && body.status === 'pending_payment') {
    for (const row of existing) fillPaymentDetails(db, String(row.id));
  }
  if (table === 'bookings' && body.status === 'payment_review') {
    for (const row of existing) {
      if (row.status !== 'payment_review' && typeof row.ref === 'string') {
        addAutoTask(db, 'receipt', row.ref);
        void notifyStaff('Payment receipt', row.ref);
      }
    }
  }
  if (table === 'bookings') {
    // What the customer is emailed when staff change a booking (as the database triggers did).
    const ids = existing.map((r) => String(r.id));
    const after = db
      .prepare(`SELECT * FROM bookings WHERE id IN (${ids.map(() => '?').join(',')})`)
      .all(...ids) as Array<Record<string, unknown>>;
    const detailsOf = (r: Record<string, unknown>) => parseJsonSafe(r.details, {}) as Record<string, unknown>;
    const linkOf = (d: Record<string, unknown>) => {
      const t = d.ticket_link as { url?: string; page?: string } | undefined;
      // The ticket page first: it shows the ticket, prints it and has the PDF button.
      return t?.page || t?.url || null;
    };
    for (const row of after) {
      const before = existing.find((r) => r.id === row.id);
      if (!before) continue;
      const to = emailOf(db, String(row.user_id));
      const ref = String(row.ref);
      const d = detailsOf(row);
      const prev = detailsOf(before);
      if (row.status !== before.status) {
        if (row.status === 'payment_review') void emailCustomer(to, 'payment_received', ref);
        else if (row.status === 'confirmed') void emailCustomer(to, 'confirmed', ref, null, linkOf(d));
        else if (row.status === 'cancelled') void emailCustomer(to, 'cancelled', ref);
        if (row.status === 'confirmed' && Number(row.amount) > 0) {
          void sendReceipt(to, {
            ref, lead_name: String(row.lead_name), phone: String(row.phone), travel_date: (row.travel_date as string | null) ?? null,
            travellers: Number(row.travellers), amount: Number(row.amount), payment_method: (row.payment_method as string | null) ?? null,
            product_title: String(row.product_title), details: d,
          });
        }
      } else if (row.status === 'confirmed' && linkOf(d) && JSON.stringify(d.ticket_link) !== JSON.stringify(prev.ticket_link)) {
        void emailCustomer(to, 'ticket_ready', ref, null, linkOf(d));
      }
      const notice = d.notice as { kind?: string; message?: string } | undefined;
      if (notice && JSON.stringify(notice) !== JSON.stringify(prev.notice)) {
        void emailCustomer(to, String(notice.kind || '') as CustomerEvent, ref, notice.message ?? null);
      }
    }
  }
  if (table === 'quote_requests' && 'status' in body) {
    for (const row of existing) {
      if (row.service === 'Refund' && row.status !== body.status && typeof row.ref === 'string') {
        if (body.status === 'completed') void emailCustomer(row.email as string | null, 'refund_done', row.ref);
        else if (body.status === 'cancelled') void emailCustomer(row.email as string | null, 'refund_declined', row.ref);
      }
    }
  }
  if (table === 'staff_tasks' && body.status === 'done' && existing.some((r) => r.status !== 'done')) {
    void sendTasksDigest();
  }

  if (!returnRep) return new NextResponse(null, { status: 204 });
  // Found again by id: a filter on the old value (such as the status before this change) no longer matches.
  const updated = (known.has('id')
    ? db.prepare(`SELECT * FROM ${table} WHERE id IN (${existing.map(() => '?').join(',')})`).all(...existing.map((r) => String(r.id)))
    : db.prepare(`SELECT * FROM ${table} ${sql}`).all(...values)) as Array<Record<string, unknown>>;
  return NextResponse.json(updated.map((r) => hydrateRow(table, r)));
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ table: string }> },
) {
  const { table } = await context.params;
  if (!ALLOWED_TABLES.has(table)) {
    return NextResponse.json({ message: 'Table not found' }, { status: 404 });
  }
  const auth = getAuthFromRequest(req);
  const rule = writeRule(table, auth);
  if (!rule.ok) return NextResponse.json({ message: rule.message }, { status: rule.status });
  if (!STAFF_MAY_DELETE.has(table) && !auth?.isOwner) return NextResponse.json({ message: 'Only the owner can delete this' }, { status: 403 });

  const db = getLocalDb();
  const params = req.nextUrl.searchParams;
  const prefer = req.headers.get('prefer') || '';
  const returnRep = prefer.includes('return=representation');

  const unknown = unknownColumn(db, table, params);
  if (unknown) return NextResponse.json({ message: `Unknown column ${unknown.slice(0, 40)}` }, { status: 400 });
  const { sql, values } = buildWhere(table, params, rule.clauses, rule.values);
  if (![...params.keys()].some((k) => !RESERVED_PARAMS.has(k))) {
    return NextResponse.json({ message: 'Missing filter' }, { status: 400 });
  }

  const existing = db.prepare(`SELECT * FROM ${table} ${sql}`).all(...values) as Array<
    Record<string, unknown>
  >;
  if (existing.length) {
    db.prepare(`DELETE FROM ${table} ${sql}`).run(...values);
  }
  return NextResponse.json(returnRep ? existing.map((r) => hydrateRow(table, r)) : null);
}
