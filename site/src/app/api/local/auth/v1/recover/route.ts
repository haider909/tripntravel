import { NextRequest, NextResponse } from 'next/server';
import { safeRedirect } from '@/lib/auth-links.server';
import { issueLinkToken } from '@/lib/local-auth';
import { getLocalDb } from '@/lib/local-db';
import { mailReady, sendMail } from '@/lib/mail.server';
import { clientIp, rateLimit } from '@/lib/rate-limit';

/** Password reset: emails a link that only lets the person choose a new password. */
export async function POST(req: NextRequest) {
  const limited = rateLimit(`recover:${clientIp(req)}`, 5, 60 * 60 * 1000);
  if (!limited.ok) {
    return NextResponse.json({ msg: 'Too many requests. Please try again later.' }, { status: 429, headers: { 'Retry-After': String(limited.retryAfter) } });
  }
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const email = String(body.email || '').trim().toLowerCase().slice(0, 254);
  // The answer is always the same, so nobody can use this form to find out who has an account.
  if (email && mailReady()) {
    const user = getLocalDb().prepare('SELECT id, email FROM users WHERE lower(email) = ?').get(email) as { id: string; email: string } | undefined;
    if (user) {
      const token = issueLinkToken(user, 60 * 60, true);
      void sendMail({
        to: user.email,
        subject: 'Reset your TripnTravel password',
        headline: 'Choose a new password',
        message: 'Tap the button to choose a new password. The link works once, for one hour. If you did not ask for this, ignore this email and your password stays the same.',
        button: 'Choose a new password',
        url: `${safeRedirect(req)}#access_token=${token}&type=recovery`,
        ref: 'PASSWORD',
        footer: 'You got this email because someone asked to reset the password on tripntravel.pk.',
      });
    }
  }
  return NextResponse.json({});
}
