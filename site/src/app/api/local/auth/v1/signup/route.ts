import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getLocalDb, hashPassword } from '@/lib/local-db';
import { safeRedirect } from '@/lib/auth-links.server';
import { endEarlierLinks, issueLinkToken, issueSessionTokens } from '@/lib/local-auth';
import { sendMail } from '@/lib/mail.server';
import { clientIp, rateLimit } from '@/lib/rate-limit';
import { resendOpenInvite } from '@/lib/staff-accounts.server';

function sendConfirmLink(req: NextRequest, user: { id: string; email: string }) {
  const token = issueLinkToken(user, 60 * 60 * 24);
  void sendMail({
    to: user.email,
    subject: 'Confirm your TripnTravel account',
    headline: 'Confirm your email',
    message: 'Tap the button to confirm your email address. Then you can sign in and see your bookings.',
    button: 'Confirm email',
    url: `${safeRedirect(req)}#access_token=${token}&type=signup`,
    footer: 'You got this email because someone created an account on tripntravel.pk with this address.',
  });
}

export async function POST(req: NextRequest) {
  // Stops one address from creating accounts in bulk.
  const limited = rateLimit(`signup:${clientIp(req)}`, 10, 60 * 60 * 1000);
  if (!limited.ok) {
    return NextResponse.json(
      { msg: 'Too many sign-ups from this address. Please try again later.' },
      { status: 429, headers: { 'Retry-After': String(limited.retryAfter) } },
    );
  }

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');
  // Only the name and phone are kept from the sign-up form, each cut to a sensible length.
  const given = (body.data as Record<string, unknown> | undefined) || {};
  const meta: Record<string, string> = {};
  if (typeof given.full_name === 'string') meta.full_name = given.full_name.slice(0, 100);
  if (typeof given.phone === 'string') meta.phone = given.phone.slice(0, 30);

  if (!email || !email.includes('@')) {
    return NextResponse.json({ msg: 'Enter a valid email address.' }, { status: 400 });
  }
  if (email.length > 254) {
    return NextResponse.json({ msg: 'Enter a valid email address.' }, { status: 400 });
  }
  if (password.length < 8) {
    return NextResponse.json(
      { msg: 'Password must be at least 8 characters.' },
      { status: 400 },
    );
  }
  if (password.length > 128) {
    return NextResponse.json(
      { msg: 'Password must be 128 characters or fewer.' },
      { status: 400 },
    );
  }

  const db = getLocalDb();
  const existing = db
    .prepare('SELECT id, confirmed_at FROM users WHERE lower(email) = ?')
    .get(email) as { id: string; confirmed_at: string | null } | undefined;
  const mustConfirm = process.env.REQUIRE_EMAIL_CONFIRM === '1';
  if (existing && !mustConfirm) {
    return NextResponse.json({ msg: 'User already registered.' }, { status: 400 });
  }
  const metaJson = JSON.stringify(meta);
  const fullName = typeof meta.full_name === 'string' ? meta.full_name.trim().slice(0, 100) : null;
  const phone = typeof meta.phone === 'string' ? meta.phone.trim().slice(0, 30) : null;

  if (existing) {
    // Never confirmed (the email was lost or its link ran out): what was typed now counts, and a new link is sent.
    if (!existing.confirmed_at && rateLimit(`confirm:${email}`, 4, 60 * 60 * 1000).ok && !resendOpenInvite(req, { id: existing.id, email })) {
      db.prepare('UPDATE users SET password_hash = ?, user_metadata = ? WHERE id = ?').run(hashPassword(password), metaJson, existing.id);
      db.prepare('UPDATE profiles SET full_name = ?, phone = ? WHERE id = ?').run(fullName, phone, existing.id);
      endEarlierLinks(existing.id);
      sendConfirmLink(req, { id: existing.id, email });
    }
    // The answer is the same for new and old addresses.
    return NextResponse.json({});
  }

  const id = crypto.randomUUID();
  db.prepare('INSERT INTO users (id, email, password_hash, user_metadata) VALUES (?, ?, ?, ?)').run(
    id,
    email,
    hashPassword(password),
    metaJson,
  );
  db.prepare('INSERT INTO profiles (id, full_name, phone, is_admin) VALUES (?, ?, ?, 0)').run(
    id,
    fullName,
    phone,
  );

  if (mustConfirm) {
    // No sign-in yet: the address is confirmed when the person opens the link we email.
    sendConfirmLink(req, { id, email });
    return NextResponse.json({});
  }
  db.prepare("UPDATE users SET confirmed_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?").run(id);
  return NextResponse.json(issueSessionTokens({ id, email, user_metadata: metaJson }));
}
