import { getLocalDb } from './local-db';
import { emailCustomer, mailReady, sendMail } from './mail.server';
import { newsletterTop } from './newsletter.server';
import { todayIso } from './site';

const MONTHS: Record<string, number> = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
const dayMs = 24 * 60 * 60 * 1000;
const asIso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const isoMs = (iso: string) => Date.parse(`${iso}T00:00:00Z`);

/** Packages whose departure dates have all passed stop showing (every evening). */
export function hideExpiredPackages(): number {
  const db = getLocalDb();
  const today = todayIso();
  const rows = db.prepare("SELECT id, departures FROM products WHERE active = 1 AND departures <> '[]'").all() as Array<{ id: string; departures: string }>;
  const hide = db.prepare('UPDATE products SET active = 0 WHERE id = ?');
  let n = 0;
  for (const r of rows) {
    const dates = JSON.parse(r.departures || '[]') as string[];
    if (dates.length > 0 && !dates.some((d) => d >= today)) {
      hide.run(r.id);
      n += 1;
    }
  }
  return n;
}

/** The last day of a trip: the return or end date written in the booking lines, else the start plus the package length. */
export function tripEndDate(details: Record<string, unknown>, travelDate: string | null): string | null {
  const lines = Array.isArray(details.lines) ? details.lines.map(String) : [];
  for (const line of lines) {
    if (/^Return: /.test(line) || /^(Holiday|Umrah): .* to /.test(line)) {
      const found = [...line.replace(' Sept ', ' Sep ').matchAll(/(\d{1,2}) ([A-Z][a-z]{2,8}) (\d{4})/g)];
      const last = found[found.length - 1];
      const month = last ? MONTHS[last[2].slice(0, 3).toLowerCase()] : undefined;
      if (last && month !== undefined) return asIso(Date.UTC(Number(last[3]), month, Number(last[1])));
    }
  }
  if (!travelDate || !/^\d{4}-\d{2}-\d{2}$/.test(travelDate)) return null;
  const product = getLocalDb().prepare('SELECT duration FROM products WHERE id = ?').get(String(details.product_id || '')) as { duration: string } | undefined;
  const days = Number(/(\d+)\s*[Dd]ay/.exec(product?.duration || '')?.[1]) || 1;
  return asIso(isoMs(travelDate) + Math.max(days - 1, 0) * dayMs);
}

/** Two days to a month after a trip ended, ask the customer for a review (once per booking). */
export async function sendDueReviewMails(): Promise<number> {
  if (!mailReady()) return 0;
  const db = getLocalDb();
  const today = isoMs(todayIso());
  const rows = db
    .prepare(
      `SELECT b.id, b.ref, b.travel_date, b.details, u.email FROM bookings b JOIN users u ON u.id = b.user_id
       WHERE b.status = 'confirmed'
         AND NOT EXISTS (SELECT 1 FROM reviews v WHERE v.booking_id = b.id)
         AND NOT EXISTS (SELECT 1 FROM review_mails s WHERE s.booking_id = b.id)`,
    )
    .all() as Array<{ id: string; ref: string; travel_date: string | null; details: string; email: string }>;
  let n = 0;
  for (const r of rows) {
    let details: Record<string, unknown> = {};
    try { details = JSON.parse(r.details || '{}') as Record<string, unknown>; } catch { details = {}; }
    const end = tripEndDate(details, r.travel_date);
    if (!end) continue;
    const age = (today - isoMs(end)) / dayMs;
    if (age < 2 || age > 30) continue;
    db.prepare('INSERT INTO review_mails (booking_id) VALUES (?)').run(r.id);
    await emailCustomer(r.email, 'review_request', r.ref);
    n += 1;
  }
  return n;
}

/** The weekly "trips leaving soon" email to everyone who confirmed (up to 500). */
export async function sendWeeklyNewsletter(): Promise<number> {
  if (!mailReady()) return 0;
  const db = getLocalDb();
  const picks = newsletterTop(db);
  if (!picks.length) return 0;
  const site = (process.env.SITE_URL || 'https://tripntravel.pk').replace(/\/$/, '');
  const nice = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
  const lines = picks
    .map((p) => `- ${p.title}\n  ${[p.location, p.duration, `departs ${nice(p.next_departure)}`, `from PKR ${p.price.toLocaleString('en-US')}`].filter(Boolean).join(' | ')}`)
    .join('\n');
  const ids = picks.map((p) => p.id).join(',');
  const people = db.prepare('SELECT email, token FROM newsletter_subscribers WHERE confirmed = 1 AND active = 1 ORDER BY created_at LIMIT 500').all() as Array<{ email: string; token: string }>;
  for (const p of people) {
    await sendMail({
      to: p.email, subject: 'Trips leaving soon from TripnTravel', headline: 'Popular trips leaving soon', message: lines,
      button: 'View these packages', url: `${site}/newsletter/?p=${ids}`, ref: 'OFFERS',
      footer: `You subscribed on tripntravel.pk. Unsubscribe: ${site}/newsletter/?u=${p.token}`,
    });
  }
  return people.length;
}
