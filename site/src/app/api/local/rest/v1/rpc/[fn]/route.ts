import { NextRequest, NextResponse } from 'next/server';
import { getAuthFromRequest } from '@/lib/local-auth';
import { addAutoTask, getLocalDb } from '@/lib/local-db';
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

    const rows = db
      .prepare('SELECT ref, status, phone, created_at FROM quote_requests WHERE upper(ref) = ?')
      .all(pRef) as Array<{ ref: string; status: string; phone: string; created_at: string }>;

    const matched = rows.filter((r) => r.phone.replace(/\D/g, '').slice(-10) === digits);
    return NextResponse.json(
      matched.map((r) => ({ ref: r.ref, status: r.status, created_at: r.created_at })),
    );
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

    return NextResponse.json(null);
  }

  if (fn === 'submit_receipt') {
    const bookingId = String(body.p_booking || '');
    const receiptPath = String(body.p_path || '').trim();
    const method = String(body.p_method || 'Bank transfer').trim();
    const booking = db
      .prepare('SELECT id, ref, user_id, status FROM bookings WHERE id = ?')
      .get(bookingId) as { id: string; ref: string; user_id: string; status: string } | undefined;

    if (!booking || booking.user_id !== auth.id || booking.status !== 'pending_payment') {
      return NextResponse.json({ message: 'This booking cannot be changed' }, { status: 400 });
    }
    if (!receiptPath) {
      return NextResponse.json({ message: 'Missing receipt path' }, { status: 400 });
    }

    db.prepare(
      'UPDATE bookings SET receipt_path = ?, payment_method = ?, status = ? WHERE id = ?',
    ).run(receiptPath, method, 'payment_review', bookingId);
    addAutoTask(db, 'receipt', booking.ref);
    return NextResponse.json(null);
  }

  if (fn === 'is_admin') {
    return NextResponse.json(auth.isAdmin);
  }

  if (fn === 'delete_my_account') {
    if (auth.isAdmin) {
      return NextResponse.json(
        { message: 'Staff accounts are removed in the database.' },
        { status: 403 },
      );
    }
    db.prepare('DELETE FROM users WHERE id = ?').run(auth.id);
    return NextResponse.json(null);
  }

  return NextResponse.json({ message: `Unknown RPC ${fn}` }, { status: 404 });
}
