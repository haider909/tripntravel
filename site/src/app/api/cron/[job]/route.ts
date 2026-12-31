import crypto from 'node:crypto';
import { after, NextRequest, NextResponse } from 'next/server';
import { cleanCallRows, continueNewsletter, hideExpiredPackages, sendDueReviewMails, startWeeklyNewsletter } from '@/lib/jobs.server';
import { retryMail } from '@/lib/mail.server';
import { IS_LOCAL_MODE } from '@/lib/site';

/**
 * Scheduled jobs for own-server mode. In cPanel > Cron Jobs, call for example:
 *   curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://tripntravel.pk/api/cron/hide-expired-packages
 * hide-expired-packages: every evening (19:05 UTC). review-after-trip: every day (06:00 UTC). weekly-newsletter: Mondays (06:00 UTC).
 * The newsletter is sent after the answer, so the caller's time limit cannot cut it off. The two daily jobs also
 * finish a newsletter that was stopped half way, and send again the emails that failed.
 */
export async function GET(req: NextRequest, context: { params: Promise<{ job: string }> }) {
  const secret = process.env.CRON_SECRET || '';
  const given = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const a = Buffer.from(given);
  const b = Buffer.from(secret);
  if (!IS_LOCAL_MODE || !secret || a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return NextResponse.json({ message: 'Not found' }, { status: 404 });
  }
  const { job } = await context.params;
  // Booking emails first: they matter more than the newsletter.
  const sendRest = () =>
    after(async () => {
      await retryMail();
      await continueNewsletter().catch((e) => console.error('newsletter failed:', (e as Error).message));
    });
  if (job === 'weekly-newsletter') {
    const started = startWeeklyNewsletter();
    sendRest();
    return NextResponse.json({ started });
  }
  if (job === 'hide-expired-packages' || job === 'review-after-trip') sendRest();
  if (job === 'hide-expired-packages') {
    cleanCallRows();
    return NextResponse.json({ hidden: hideExpiredPackages() });
  }
  if (job === 'review-after-trip') return NextResponse.json({ sent: await sendDueReviewMails() });
  return NextResponse.json({ message: 'Not found' }, { status: 404 });
}
