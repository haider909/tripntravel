import { NextRequest, NextResponse } from 'next/server';
import { getAuthFromRequest } from '@/lib/local-auth';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { isEmail } from '@/lib/email';
import { addAutoTask, fillPaymentDetails, getLocalDb, resolveUploadDir } from '@/lib/local-db';
import { emailCustomer, notifyStaff, retryMail, sendMail, unsentMail } from '@/lib/mail.server';
import { newsletterTop, stopNewsletter } from '@/lib/newsletter.server';
import { tripEndDate } from '@/lib/jobs.server';
import { clientIp, rateLimit } from '@/lib/rate-limit';
import { todayIso } from '@/lib/site';
import { staffRoles } from '@/lib/staff-role-store.server';
import { staffAccounts } from '@/lib/staff-accounts.server';
import { chatAction } from '@/lib/staff-chat.server';
import { PAY_METHODS, PAY_PROBLEMS, payMethodsIn } from '@/lib/pay-details';
import { can } from '@/lib/staff-roles';
import { DETAIL_KEYS } from '@/lib/supabase';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ fn: string }> },
) {
  const { fn } = await context.params;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const db = getLocalDb();

  if (fn === 'track_request') {
    const pRef = String(body.p_ref || '').trim().toUpperCase();
    const digits = String(body.p_phone || '').replace(/\D/g, '').slice(-10);
    if (!pRef || !digits) return NextResponse.json([]);
    if (!rateLimit(`track:${clientIp(req)}`, 20, 10 * 60 * 1000).ok) {
      return NextResponse.json({ message: 'Too many tries. Please wait a few minutes' }, { status: 429 });
    }

    const rows = db
      .prepare(
        `SELECT ref, status, phone, created_at FROM quote_requests WHERE upper(ref) = ?
         UNION ALL SELECT ref, status, phone, created_at FROM bookings WHERE upper(ref) = ?`,
      )
      .all(pRef, pRef) as Array<{ ref: string; status: string; phone: string; created_at: string }>;

    const matched = rows.filter((r) => digits.length >= 10 && r.phone.replace(/\D/g, '').slice(-10) === digits);
    return NextResponse.json(
      matched.slice(0, 1).map((r) => ({ ref: r.ref, status: r.status, created_at: r.created_at })),
    );
  }

  // Open to everyone: only the names of the ways to pay, never the account itself.
  if (fn === 'pay_methods') {
    const row = db.prepare("SELECT details FROM payment_settings WHERE details <> ''").get() as { details: string } | undefined;
    return NextResponse.json(row ? payMethodsIn(row.details, PAY_METHODS) : []);
  }

  // Newsletter: open to everyone (the person is not signed in).
  if (fn === 'subscribe_newsletter') {
    const email = String(body.p_email || '').trim().toLowerCase();
    if (!isEmail(email) || email.length > 200) {
      return NextResponse.json({ message: 'Enter a valid email address' }, { status: 400 });
    }
    const since = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    const recent = (db.prepare('SELECT COUNT(*) AS n FROM newsletter_subscribers WHERE created_at > ?').get(since) as { n: number }).n;
    const perVisitor = rateLimit(`newsletter:${clientIp(req)}`, 5, 10 * 60 * 1000);
    if (!perVisitor.ok || recent >= 600) return NextResponse.json({ message: 'Too many requests. Please try again later' }, { status: 400 });
    const row = db.prepare('SELECT id, token, confirmed, active, last_confirm_sent FROM newsletter_subscribers WHERE lower(email) = ?').get(email) as
      | { id: string; token: string; confirmed: number; active: number; last_confirm_sent: string | null }
      | undefined;
    let token: string;
    const now = new Date().toISOString();
    if (!row) {
      token = crypto.randomUUID();
      db.prepare('INSERT INTO newsletter_subscribers (id, email, token, last_confirm_sent) VALUES (?, ?, ?, ?)').run(crypto.randomUUID(), email, token, now);
    } else if (row.confirmed && row.active) {
      return NextResponse.json(null);
    } else if (row.last_confirm_sent && Date.parse(row.last_confirm_sent) > Date.now() - 60 * 60 * 1000) {
      return NextResponse.json(null);
    } else {
      token = row.token;
      db.prepare('UPDATE newsletter_subscribers SET active = 1, last_confirm_sent = ? WHERE id = ?').run(now, row.id);
    }
    void sendMail({
      to: email,
      subject: 'Confirm your TripnTravel subscription',
      headline: 'One more step',
      message: 'Tap the button to confirm that you want featured Umrah, tour and travel packages from TripnTravel by email. You can unsubscribe at any time.',
      button: 'Confirm subscription',
      url: `${(process.env.SITE_URL || 'https://tripntravel.pk').replace(/\/$/, '')}/newsletter/?c=${token}`,
      footer: 'If you did not ask for this, ignore this email and nothing will be sent.',
    });
    return NextResponse.json(null);
  }
  if (fn === 'confirm_newsletter') {
    const res = db
      .prepare("UPDATE newsletter_subscribers SET confirmed = 1, active = 1, confirmed_at = COALESCE(confirmed_at, ?) WHERE token = ?")
      .run(new Date().toISOString(), String(body.p_token || ''));
    return NextResponse.json(res.changes > 0);
  }
  if (fn === 'unsubscribe_newsletter') {
    return NextResponse.json(stopNewsletter(String(body.p_token || '')));
  }

  const auth = getAuthFromRequest(req);
  if (!auth) {
    return NextResponse.json(
      { error_code: 'bad_jwt', msg: 'Please sign in again.' },
      { status: 401 },
    );
  }

  if (fn === 'update_my_profile') {
    const fullName = String(body.p_full_name ?? '').trim().slice(0, 100) || null;
    const phone = String(body.p_phone ?? '').trim().slice(0, 30) || null;
    const res = db
      .prepare('UPDATE profiles SET full_name = ?, phone = ? WHERE id = ?')
      .run(fullName, phone, auth.id);
    if (!res.changes) {
      return NextResponse.json({ message: 'Profile not found' }, { status: 404 });
    }
    return NextResponse.json(null);
  }

  if (fn === 'update_my_profile_details') {
    const incoming = (body.p_details as Record<string, unknown> | undefined) || {};
    const cleaned: Record<string, string> = {};
    for (const key of DETAIL_KEYS) {
      const val = typeof incoming[key] === 'string' ? incoming[key].trim().slice(0, 200) : '';
      if (val) cleaned[key] = val;
    }
    const res = db
      .prepare('UPDATE profiles SET details = ? WHERE id = ?')
      .run(JSON.stringify(cleaned), auth.id);
    if (!res.changes) {
      return NextResponse.json({ message: 'Profile not found' }, { status: 404 });
    }
    return NextResponse.json(null);
  }

  if (fn === 'choose_option') {
    const bookingId = String(body.p_booking || '');
    const index = Number(body.p_index);
    const booking = db
      .prepare('SELECT id, user_id, status FROM bookings WHERE id = ?')
      .get(bookingId) as { id: string; user_id: string; status: string } | undefined;

    if (
      !booking ||
      booking.user_id !== auth.id ||
      !['quote_requested', 'pending_payment'].includes(booking.status)
    ) {
      return NextResponse.json({ message: 'This booking cannot be changed' }, { status: 400 });
    }

    if (db.prepare('SELECT 1 FROM card_payments WHERE booking_id = ? AND paid_at IS NOT NULL').get(bookingId)) {
      return NextResponse.json(
        { message: 'This booking already has a card payment. Please message us to change it' },
        { status: 400 },
      );
    }
    const offer = db
      .prepare('SELECT options FROM booking_offers WHERE booking_id = ?')
      .get(bookingId) as { options: string } | undefined;
    let options: Array<{ price?: number }> = [];
    try {
      options = offer ? (JSON.parse(offer.options) as Array<{ price?: number }>) : [];
    } catch {
      options = [];
    }
    const chosenPrice = Number(options[index]?.price);
    if (!Number.isInteger(index) || index < 0 || !Number.isFinite(chosenPrice) || chosenPrice <= 0) {
      return NextResponse.json({ message: 'That option is not available' }, { status: 400 });
    }

    db.prepare('UPDATE bookings SET amount = ?, status = ? WHERE id = ?').run(
      Math.round(chosenPrice),
      'pending_payment',
      bookingId,
    );
    db.prepare(
      'UPDATE booking_offers SET chosen = ?, updated_at = ? WHERE booking_id = ?',
    ).run(index, new Date().toISOString(), bookingId);
    fillPaymentDetails(db, bookingId);

    return NextResponse.json(null);
  }

  if (fn === 'submit_receipt') {
    const bookingId = String(body.p_booking || '');
    const receiptPath = String(body.p_path || '').trim();
    const method = String(body.p_method || '').trim();
    if (!(PAY_METHODS as readonly string[]).includes(method)) {
      return NextResponse.json({ message: 'Choose a way to pay from the list' }, { status: 400 });
    }
    const booking = db
      .prepare('SELECT id, ref, user_id, status FROM bookings WHERE id = ?')
      .get(bookingId) as { id: string; ref: string; user_id: string; status: string } | undefined;

    if (!booking || booking.user_id !== auth.id || booking.status !== 'pending_payment') {
      return NextResponse.json({ message: 'This booking cannot be changed' }, { status: 400 });
    }
    // A receipt must be a file that was really uploaded to the customer's own receipts folder.
    const file = receiptPath.startsWith(`${auth.id}/receipts/`) ? receiptPath.slice(`${auth.id}/receipts/`.length) : '';
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(file)) {
      return NextResponse.json({ message: 'Booking cannot take a receipt' }, { status: 400 });
    }
    const stored = await fs.readFile(path.join(resolveUploadDir(), 'documents', auth.id, 'receipts', file)).catch(() => null);
    if (!stored?.length) {
      return NextResponse.json({ message: 'The receipt did not arrive. Please upload it again' }, { status: 400 });
    }

    const bankNumber = String(body.p_ref || '').replace(/\s+/g, ' ').trim().slice(0, 60) || null;
    const saved = db.prepare(
      `UPDATE bookings SET receipt_path = ?, payment_method = ?, payment_ref = ?, receipt_hash = ?, payment_problem = NULL, status = 'payment_review'
       WHERE id = ? AND status = 'pending_payment'`,
    ).run(receiptPath, method, bankNumber, crypto.createHash('sha256').update(stored).digest('hex'), bookingId);
    if (!saved.changes) return NextResponse.json({ message: 'This booking cannot be changed' }, { status: 400 });
    addAutoTask(db, 'receipt', booking.ref);
    void emailCustomer(auth.email, 'payment_received', booking.ref);
    void notifyStaff('Payment receipt', booking.ref);
    return NextResponse.json(null);
  }

  // The payment is not in the account: the booking waits for payment again and the customer is told why.
  if (fn === 'refuse_payment') {
    if (!can(auth, 'payments')) return NextResponse.json({ message: 'Your role cannot do this' }, { status: 403 });
    const reason = PAY_PROBLEMS.find((p) => p.value === body.p_reason);
    if (!reason) return NextResponse.json({ message: 'Choose what is wrong with the payment' }, { status: 400 });
    const why = [reason.text, String(body.p_note || '').trim().slice(0, 300)].filter(Boolean).join(' ');
    const id = String(body.p_booking || '');
    const saved = db.prepare("UPDATE bookings SET status = 'pending_payment', payment_problem = ? WHERE id = ? AND status = 'payment_review'").run(why, id);
    if (!saved.changes) return NextResponse.json({ message: 'This booking changed a moment ago, so nothing was saved' }, { status: 409 });
    fillPaymentDetails(db, id);
    const row = db.prepare('SELECT b.ref, u.email FROM bookings b JOIN users u ON u.id = b.user_id WHERE b.id = ?').get(id) as { ref: string; email: string };
    db.prepare('INSERT INTO staff_activity (id, actor, action, ref) VALUES (?, ?, ?, ?)').run(crypto.randomUUID(), auth.email, `payment not confirmed: ${reason.label.toLowerCase()}`, row.ref);
    void emailCustomer(row.email, 'payment_problem', row.ref, why);
    return NextResponse.json(null);
  }

  // Staff press "Send again" on a booking whose email did not go out. True when nothing is left to send.
  if (fn === 'retry_mail') {
    if (!can(auth, 'bookings') && !can(auth, 'payments')) return NextResponse.json({ message: 'Your role cannot do this' }, { status: 403 });
    const ref = String(body.p_ref || '');
    await retryMail(ref);
    return NextResponse.json(!unsentMail([ref]).size);
  }

  if (fn === 'is_admin') {
    return NextResponse.json(auth.isAdmin);
  }

  if (fn === 'delete_my_account') {
    if (auth.isAdmin) {
      return NextResponse.json(
        { message: 'Staff accounts cannot be deleted here. Ask the owner to remove your staff access first.' },
        { status: 403 },
      );
    }
    const today = todayIso();
    const open = db
      .prepare("SELECT status, travel_date, details, created_at FROM bookings WHERE user_id = ? AND status IN ('payment_review', 'confirmed')")
      .all(auth.id) as Array<{ status: string; travel_date: string | null; details: string; created_at: string }>;
    const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();
    // A confirmed trip counts until its last day, not only until the day it starts. One without a date counts for 90 days.
    const busy = open.some((b) => {
      if (b.status === 'payment_review' || (b.travel_date || '') >= today) return true;
      let details: Record<string, unknown> = {};
      try {
        details = (JSON.parse(b.details || '{}') as Record<string, unknown> | null) || {};
      } catch {
        details = {};
      }
      const end = tripEndDate(details, b.travel_date);
      return end ? end >= today : b.created_at > ninetyDaysAgo;
    });
    if (busy) return NextResponse.json({ message: 'You have a booking in progress' }, { status: 400 });
    // Deleting the account also deletes its requests, so a refund staff are still working on would be lost.
    const refund = db
      .prepare("SELECT 1 FROM quote_requests WHERE lower(email) = ? AND service = 'Refund' AND status NOT IN ('completed', 'cancelled')")
      .get(auth.email.toLowerCase());
    if (refund) return NextResponse.json({ message: 'You have a refund request in progress' }, { status: 400 });
    // All of it goes or none of it: an account must never be left half deleted.
    db.exec('BEGIN IMMEDIATE');
    try {
      // The tasks the site made for these bookings and requests have nothing left to open.
      db.prepare(
        `DELETE FROM staff_tasks WHERE created_by = 'automatic' AND ref IN (
           SELECT ref FROM bookings WHERE user_id = ? UNION SELECT ref FROM quote_requests WHERE lower(email) = ?)`,
      ).run(auth.id, auth.email.toLowerCase());
      db.prepare('DELETE FROM saved_travellers WHERE user_id = ?').run(auth.id);
      db.prepare('DELETE FROM reviews WHERE user_id = ?').run(auth.id);
      db.prepare('DELETE FROM review_mails WHERE booking_id IN (SELECT id FROM bookings WHERE user_id = ?)').run(auth.id);
      db.prepare('DELETE FROM bookings WHERE user_id = ?').run(auth.id);
      db.prepare('DELETE FROM newsletter_subscribers WHERE lower(email) = ?').run(auth.email.toLowerCase());
      db.prepare('DELETE FROM quote_requests WHERE lower(email) = ?').run(auth.email.toLowerCase());
      db.prepare('DELETE FROM mail_log WHERE lower(email) = ?').run(auth.email.toLowerCase());
      db.prepare('DELETE FROM users WHERE id = ?').run(auth.id);
      db.prepare('DELETE FROM password_changes WHERE user_id = ?').run(auth.id);
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
    // Their uploaded files (photo, receipts, tickets). The id is one of our own, never text from the browser.
    if (/^[0-9a-f-]{36}$/i.test(auth.id)) {
      await fs
        .rm(path.join(resolveUploadDir(), 'documents', auth.id), { recursive: true, force: true })
        .catch((e) => console.error('files of a deleted account were not removed:', (e as Error).message));
    }
    return NextResponse.json(null);
  }

  if (fn === 'is_owner') {
    return NextResponse.json(auth.isOwner);
  }

  if (fn === 'staff_list' || fn === 'set_staff' || fn === 'edit_staff') return staffAccounts(req, fn, body, auth);
  if (fn === 'staff_roles' || fn === 'save_staff_role' || fn === 'delete_staff_role') {
    if (!auth.isOwner) return NextResponse.json({ message: 'Only the owner can do this' }, { status: 403 });
    return staffRoles(fn, body, auth.email);
  }

  if (fn === 'check_coupon') {
    const code = String(body.p_code || '').trim().toUpperCase();
    const row = db
      .prepare('SELECT percent FROM coupons WHERE code = ? AND active = 1 AND (expires_on IS NULL OR expires_on >= ?)')
      .get(code, todayIso()) as { percent: number } | undefined;
    return NextResponse.json(row ? row.percent : null);
  }

  if (fn === 'submit_review') {
    const booking = db
      .prepare("SELECT id, ref, lead_name, product_title FROM bookings WHERE id = ? AND user_id = ? AND status = 'confirmed'")
      .get(String(body.p_booking || ''), auth.id) as { id: string; ref: string; lead_name: string; product_title: string } | undefined;
    if (!booking) return NextResponse.json({ message: 'You can review a booking after it is confirmed' }, { status: 400 });
    const rating = Number(body.p_rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) return NextResponse.json({ message: 'Choose 1 to 5 stars' }, { status: 400 });
    const text = String(body.p_body ?? '').trim();
    if (text.length < 10 || text.length > 600) return NextResponse.json({ message: 'Write between 10 and 600 characters' }, { status: 400 });
    // The photo is the small square picture the review form makes: nothing else is stored.
    const photo = body.p_photo ? String(body.p_photo) : null;
    if (photo && (photo.length > 60000 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(photo))) {
      return NextResponse.json({ message: 'That photo could not be used. Please choose another' }, { status: 400 });
    }
    // Only the first name is published.
    const first = booking.lead_name.trim().split(' ')[0] || 'Customer';
    try {
      db.prepare('INSERT INTO reviews (id, user_id, booking_id, name, product_title, rating, body, photo) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
        crypto.randomUUID(), auth.id, booking.id, first.slice(0, 40), booking.product_title, rating, text, photo,
      );
    } catch {
      return NextResponse.json({ message: 'You have already reviewed this booking' }, { status: 400 });
    }
    db.prepare('INSERT INTO staff_tasks (id, title, ref, priority, created_by) VALUES (?, ?, ?, ?, ?)').run(
      crypto.randomUUID(), `Publish or hide review: ${booking.ref}`, booking.ref, 'normal', 'automatic',
    );
    return NextResponse.json(null);
  }

  // Staff: newsletter numbers.
  if (fn === 'newsletter_stats' || fn === 'newsletter_preview' || fn === 'newsletter_top') {
    if (!can(auth, 'packages')) return NextResponse.json({ message: 'Your role cannot do this' }, { status: 403 });
    if (fn === 'newsletter_stats') {
      return NextResponse.json((db.prepare('SELECT COUNT(*) AS n FROM newsletter_subscribers WHERE confirmed = 1 AND active = 1').get() as { n: number }).n);
    }
    return NextResponse.json(newsletterTop(db));
  }

  // Point of sale (staff only).
  if (fn.startsWith('chat_')) {
    if (!auth.isAdmin) return NextResponse.json({ message: 'Not allowed' }, { status: 403 });
    const done = await chatAction(db, fn, auth.email, body);
    return NextResponse.json(done.data, { status: done.status });
  }

  if (fn === 'pos_create_sale' || fn === 'pos_receive_payment' || fn === 'pos_void_sale') {
    const right = fn === 'pos_create_sale' ? 'makeReceipts' : fn === 'pos_receive_payment' ? 'receipts' : 'cancel';
    if (!can(auth, right)) return NextResponse.json({ message: 'Your role cannot do this' }, { status: 403 });
    const METHODS = ['Cash', 'Card', 'Bank transfer', 'JazzCash', 'Easypaisa'];
    const bad = (message: string) => NextResponse.json({ message }, { status: 400 });
    const asSale = (r: Record<string, unknown>) => ({
      ...r,
      items: JSON.parse(String(r.items || '[]')),
      payments: JSON.parse(String(r.payments || '[]')),
      voided: r.voided === 1,
    });

    if (fn === 'pos_create_sale') {
      const items = body.p_items;
      if (!Array.isArray(items) || items.length < 1 || items.length > 30) return bad('Add between 1 and 30 items');
      const clean: Array<{ title: string; qty: number; price: number }> = [];
      for (const raw of items as Array<Record<string, unknown>>) {
        const title = String(raw?.title ?? '').trim();
        const qty = Number(raw?.qty);
        const price = Number(raw?.price);
        if (!title || !Number.isInteger(qty) || qty < 1 || qty > 100 || !Number.isInteger(price) || price < 0 || price > 100000000) {
          return bad('Every item needs a name, a quantity and a price');
        }
        clean.push({ title: title.slice(0, 150), qty, price });
      }
      const subtotal = clean.reduce((n, i) => n + i.qty * i.price, 0);
      const discount = Number(body.p_discount ?? 0);
      const paid = Number(body.p_paid ?? 0);
      if (!Number.isInteger(discount) || !Number.isInteger(paid)) return bad('Enter whole rupees, without paisa');
      if (discount < 0 || discount > subtotal) return bad('The discount cannot be more than the subtotal');
      if (paid < 0 || paid > subtotal - discount) return bad('The amount received cannot be more than the total');
      const method = String(body.p_method || '');
      if (!METHODS.includes(method)) return bad('Choose how they paid');
      const last = (db.prepare("SELECT MAX(CAST(SUBSTR(receipt_no, 5) AS INTEGER)) AS n FROM pos_sales").get() as { n: number | null }).n || 0;
      const id = crypto.randomUUID();
      const nz = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max) || null;
      db.prepare(
        `INSERT INTO pos_sales (id, receipt_no, customer_name, customer_phone, items, subtotal, discount, total, paid, payments, note, sold_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        id, `TT-S${String(last + 1).padStart(5, '0')}`, nz(body.p_name, 100), nz(body.p_phone, 30), JSON.stringify(clean),
        subtotal, discount, subtotal - discount, paid,
        JSON.stringify(paid > 0 ? [{ amount: paid, method, at: new Date().toISOString() }] : []),
        nz(body.p_note, 300), auth.email,
      );
      return NextResponse.json(asSale(db.prepare('SELECT * FROM pos_sales WHERE id = ?').get(id) as Record<string, unknown>));
    }

    if (fn === 'pos_receive_payment') {
      const method = String(body.p_method || '');
      if (!METHODS.includes(method)) return bad('Choose how they paid');
      const amount = Number(body.p_amount);
      const sale = db.prepare('SELECT * FROM pos_sales WHERE id = ? AND voided = 0').get(String(body.p_id || '')) as Record<string, unknown> | undefined;
      if (!sale || !Number.isInteger(amount) || amount <= 0 || Number(sale.paid) + amount > Number(sale.total)) return bad('Enter an amount up to the balance');
      const payments = JSON.parse(String(sale.payments || '[]')) as unknown[];
      payments.push({ amount, method, at: new Date().toISOString() });
      db.prepare('UPDATE pos_sales SET paid = paid + ?, payments = ? WHERE id = ?').run(amount, JSON.stringify(payments), String(sale.id));
      return NextResponse.json(asSale(db.prepare('SELECT * FROM pos_sales WHERE id = ?').get(String(sale.id)) as Record<string, unknown>));
    }

    const reason = String(body.p_reason ?? '').trim();
    if (reason.length < 3) return bad('Write why this sale is cancelled');
    const res = db.prepare('UPDATE pos_sales SET voided = 1, void_reason = ? WHERE id = ? AND voided = 0').run(reason.slice(0, 200), String(body.p_id || ''));
    if (!res.changes) return bad('Sale not found');
    return NextResponse.json(null);
  }

  return NextResponse.json({ message: `Unknown RPC ${fn}` }, { status: 404 });
}
