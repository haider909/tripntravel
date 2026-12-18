import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { hideExpiredPackages, sendDueReviewMails, sendWeeklyNewsletter } from '@/lib/jobs.server';
import { IS_LOCAL_MODE } from '@/lib/site';

/**
 * Scheduled jobs for own-server mode. In cPanel > Cron Jobs, call for example:
 *   curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://tripntravel.pk/api/cron/hide-expired-packages
 * hide-expired-packages: every evening (19:05 UTC). review-after-trip: every day (06:00 UTC). weekly-newsletter: Mondays (06:00 UTC).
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
  if (job === 'hide-expired-packages') return NextResponse.json({ hidden: hideExpiredPackages() });
  if (job === 'review-after-trip') return NextResponse.json({ sent: await sendDueReviewMails() });
  if (job === 'weekly-newsletter') return NextResponse.json({ sent: await sendWeeklyNewsletter() });
  return NextResponse.json({ message: 'Not found' }, { status: 404 });
}
