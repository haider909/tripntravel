import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getAuthFromRequest } from '@/lib/local-auth';
import { addAutoTask, getLocalDb } from '@/lib/local-db';
import { todayIso } from '@/lib/site';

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
]);

const RESERVED_PARAMS = new Set(['select', 'order', 'limit', 'on_conflict']);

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

    if (val.startsWith('eq.')) {
      let v: string | number = val.slice(3);
      if (table === 'products' && key === 'active') v = v === 'true' ? 1 : 0;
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
  if (table === 'products') {
    if ('departures' in copy) copy.departures = parseJsonSafe(copy.departures, []);
    if ('highlights' in copy) copy.highlights = parseJsonSafe(copy.highlights, []);
    if ('includes' in copy) copy.includes = parseJsonSafe(copy.includes, []);
    if ('active' in copy) copy.active = copy.active === 1 || copy.active === true;
  } else if (table === 'profiles') {
    if ('details' in copy) copy.details = parseJsonSafe(copy.details, {});
    if ('is_admin' in copy) copy.is_admin = copy.is_admin === 1 || copy.is_admin === true;
  } else if (table === 'bookings') {
    if ('details' in copy) copy.details = parseJsonSafe(copy.details, {});
  } else if (table === 'booking_offers') {
    if ('options' in copy) copy.options = parseJsonSafe(copy.options, []);
  }
  return copy;
}

function orderClause(orderParam: string | null): string {
  if (!orderParam) return '';
  const parts = orderParam.split('.');
  const col = parts[0];
  if (!/^[a-z_]+$/.test(col)) return '';
  const dir = parts[1]?.toLowerCase() === 'desc' ? 'DESC' : 'ASC';
  return `ORDER BY ${col} ${dir}`;
}

function selectColumns(selectParam: string | null): string {
  if (!selectParam || selectParam === '*') return '*';
  const cols = selectParam
    .split(',')
    .map((s) => s.trim())
    .filter((s) => /^[a-z_]+$/.test(s));
  return cols.length ? cols.join(', ') : '*';
}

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

  if (table === 'products') {
    if (!auth?.isAdmin) {
      extraClauses.push('active = 1');
    }
  } else if (table === 'bookings') {
    if (!auth) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    if (!auth.isAdmin) {
      extraClauses.push('user_id = ?');
      extraValues.push(auth.id);
    }
  } else if (table === 'booking_offers') {
    if (!auth) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    if (!auth.isAdmin) {
      extraClauses.push('booking_id IN (SELECT id FROM bookings WHERE user_id = ?)');
      extraValues.push(auth.id);
    }
  } else if (table === 'profiles') {
    if (!auth) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    if (!auth.isAdmin) {
      extraClauses.push('id = ?');
      extraValues.push(auth.id);
    }
  } else {
    // quote_requests, staff_tasks, staff_messages, staff_presence, staff_activity
    if (!auth) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    if (!auth.isAdmin) return NextResponse.json({ message: 'Forbidden' }, { status: 403 });
  }

  const { sql, values } = buildWhere(table, params, extraClauses, extraValues);
  const cols = selectColumns(params.get('select'));
  const order = orderClause(params.get('order'));
  const limitNum = Number.parseInt(params.get('limit') || '', 10);
  const limit = Number.isFinite(limitNum) && limitNum > 0 ? `LIMIT ${Math.min(limitNum, 1000)}` : '';

  const rows = db
    .prepare(`SELECT ${cols} FROM ${table} ${sql} ${order} ${limit}`)
    .all(...values) as Array<Record<string, unknown>>;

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
    if (details.length > 4000 || phone.length > 30 || (company && company.length > 200)) {
      return NextResponse.json({ message: 'That request is too long' }, { status: 400 });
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
      if (recentRows.length >= 30 || sameDigits >= 3) {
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
      body.email ? String(body.email).slice(0, 200) : null,
      company,
      details,
      createdAt,
    );
    addAutoTask(db, 'enquiry', ref);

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
    let status = auth.isAdmin && body.status ? String(body.status) : 'quote_requested';
    let amount = auth.isAdmin && body.amount ? Number(body.amount) : 0;
    // Buying a package: the price comes from the package, never from the browser (as in price_booking).
    const buys = !auth.isAdmin && !['flight', 'hotel', 'transport', 'custom'].includes(String(body.product_type || 'custom'));
    if (buys) {
      const productId = String((body.details as { product_id?: unknown } | undefined)?.product_id || '');
      const product = db
        .prepare('SELECT title, price, type, departures, seats_left FROM products WHERE id = ? AND active = 1')
        .get(productId) as
        | { title: string; price: number; type: string; departures: string | null; seats_left: number | null }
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
        if (departures.length && (!departures.includes(date) || date < todayIso())) {
          return NextResponse.json({ message: 'That departure date is not available' }, { status: 400 });
        }
        const people = Math.max(Number(body.travellers) || 1, 1);
        if (product.seats_left !== null && people > product.seats_left) {
          const message =
            product.seats_left === 0
              ? 'This group is fully booked'
              : `Only ${product.seats_left} ${product.seats_left === 1 ? 'seat' : 'seats'} left in this group`;
          return NextResponse.json({ message }, { status: 400 });
        }
        // The online price is for a sharing room only.
        const details = (body.details || {}) as { lines?: unknown; coupon?: unknown };
        if (product.type === 'umrah' && Array.isArray(details.lines)) {
          details.lines = [...details.lines.filter((l) => !String(l).startsWith('Room:')), 'Room: Sharing'];
        }
        amount = product.price * people;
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
          const off = Math.round((amount * coupon.percent) / 100);
          amount -= off;
          lines.push(`Coupon ${code}: PKR ${off.toLocaleString('en-US')} off (${coupon.percent}%)`);
          details.coupon = code;
        }
        details.lines = lines;
        body.details = details;
      }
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
      Number(body.travellers) || 1,
      String(body.lead_name || ''),
      String(body.phone || ''),
      amount,
      status,
      JSON.stringify(body.details || {}),
      createdAt,
    );
    addAutoTask(db, 'booking', ref, status);

    if (!returnRep) return new NextResponse(null, { status: 201 });
    const row = db.prepare('SELECT * FROM bookings WHERE id = ?').get(id) as Record<
      string,
      unknown
    >;
    return NextResponse.json([hydrateRow('bookings', row)], { status: 201 });
  }

  // Remaining inserts/upserts require staff admin
  if (!auth) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  if (!auth.isAdmin) return NextResponse.json({ message: 'Forbidden' }, { status: 403 });

  if (table === 'products') {
    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    db.prepare(
      `INSERT INTO products (id, type, title, location, duration, price, departures, highlights, includes, image_url, active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      String(body.type || 'tour'),
      String(body.title || ''),
      String(body.location || ''),
      String(body.duration || ''),
      Number(body.price) || 0,
      JSON.stringify(body.departures || []),
      JSON.stringify(body.highlights || []),
      JSON.stringify(body.includes || []),
      body.image_url ? String(body.image_url) : null,
      body.active ? 1 : 0,
      createdAt,
    );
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
    const instructions =
      'payment_instructions' in body
        ? String(body.payment_instructions || '')
        : String(existing?.payment_instructions || '');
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
    const updatedAt = String(body.updated_at || new Date().toISOString());

    db.prepare(
      `INSERT INTO booking_offers (booking_id, options, payment_instructions, chosen, ticket_path, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(booking_id) DO UPDATE SET
         options = excluded.options,
         payment_instructions = excluded.payment_instructions,
         chosen = excluded.chosen,
         ticket_path = excluded.ticket_path,
         updated_at = excluded.updated_at`,
    ).run(bookingId, optionsJson, instructions, chosen, ticketPath, updatedAt);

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
      body.created_by ? String(body.created_by) : auth.email,
    );
    if (!returnRep) return new NextResponse(null, { status: 201 });
    const row = db.prepare('SELECT * FROM staff_tasks WHERE id = ?').get(id) as Record<
      string,
      unknown
    >;
    return NextResponse.json([row], { status: 201 });
  }

  if (table === 'staff_messages') {
    const id = crypto.randomUUID();
    db.prepare(
      `INSERT INTO staff_messages (id, room, sender, body, kind, media, name, size)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      String(body.room || 'team'),
      String(body.sender || auth.email),
      String(body.body || ''),
      String(body.kind || 'text'),
      body.media ? String(body.media) : null,
      body.name ? String(body.name) : null,
      body.size ? Number(body.size) : null,
    );
    if (!returnRep) return new NextResponse(null, { status: 201 });
    const row = db.prepare('SELECT * FROM staff_messages WHERE id = ?').get(id) as Record<
      string,
      unknown
    >;
    return NextResponse.json([row], { status: 201 });
  }

  if (table === 'staff_presence') {
    const email = String(body.email || auth.email);
    const lastSeen = String(body.last_seen || new Date().toISOString());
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
      String(body.actor || auth.email),
      String(body.action || ''),
      body.ref ? String(body.ref) : null,
    );
    return new NextResponse(null, { status: 201 });
  }

  return NextResponse.json({ message: 'Unsupported table' }, { status: 400 });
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
  if (!auth) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  if (!auth.isAdmin) return NextResponse.json({ message: 'Forbidden' }, { status: 403 });

  const db = getLocalDb();
  const params = req.nextUrl.searchParams;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const prefer = req.headers.get('prefer') || '';
  const returnRep = prefer.includes('return=representation');

  const { sql, values } = buildWhere(table, params);
  if (!sql) return NextResponse.json({ message: 'Missing filter' }, { status: 400 });

  const existing = db.prepare(`SELECT * FROM ${table} ${sql}`).all(...values) as Array<
    Record<string, unknown>
  >;
  if (!existing.length) {
    return NextResponse.json(returnRep ? [] : null);
  }

  const sets: string[] = [];
  const setVals: (string | number | null)[] = [];
  for (const [k, v] of Object.entries(body)) {
    if (!/^[a-z_]+$/.test(k)) continue;
    sets.push(`${k} = ?`);
    if (table === 'products' && ['departures', 'highlights', 'includes'].includes(k)) {
      setVals.push(JSON.stringify(v || []));
    } else if (table === 'products' && k === 'active') {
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

  db.prepare(`UPDATE ${table} SET ${sets.join(', ')} ${sql}`).run(...setVals, ...values);

  if (table === 'bookings' && body.status === 'payment_review') {
    for (const row of existing) {
      if (row.status !== 'payment_review' && typeof row.ref === 'string') {
        addAutoTask(db, 'receipt', row.ref);
      }
    }
  }

  if (!returnRep) return new NextResponse(null, { status: 204 });
  const updated = db.prepare(`SELECT * FROM ${table} ${sql}`).all(...values) as Array<
    Record<string, unknown>
  >;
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
  if (!auth) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  if (!auth.isAdmin) return NextResponse.json({ message: 'Forbidden' }, { status: 403 });

  const db = getLocalDb();
  const params = req.nextUrl.searchParams;
  const prefer = req.headers.get('prefer') || '';
  const returnRep = prefer.includes('return=representation');

  const { sql, values } = buildWhere(table, params);
  if (!sql) return NextResponse.json({ message: 'Missing filter' }, { status: 400 });

  const existing = db.prepare(`SELECT * FROM ${table} ${sql}`).all(...values) as Array<
    Record<string, unknown>
  >;
  if (existing.length) {
    db.prepare(`DELETE FROM ${table} ${sql}`).run(...values);
  }
  return NextResponse.json(returnRep ? existing.map((r) => hydrateRow(table, r)) : null);
}
