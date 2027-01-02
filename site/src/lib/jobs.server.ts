import { getLocalDb } from './local-db';
import { emailCustomer, mailReady, sendMail } from './mail.server';
import { newsletterRoom, newsletterTop } from './newsletter.server';
import { bookableDates, packageHref, smallPicture, tripDays } from './packages';
import { todayIso } from './site';

const MONTHS: Record<string, number> = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
const dayMs = 24 * 60 * 60 * 1000;
const asIso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const isoMs = (iso: string) => Date.parse(`${iso}T00:00:00Z`);

/** Packages with no departure date left to book stop showing (every evening). */
export function hideExpiredPackages(): number {
  const db = getLocalDb();
  const today = todayIso();
  const rows = db.prepare("SELECT id, departures FROM products WHERE active = 1 AND departures <> '[]'").all() as Array<{ id: string; departures: string }>;
  const hide = db.prepare('UPDATE products SET active = 0 WHERE id = ?');
  let n = 0;
  for (const r of rows) {
    const dates = JSON.parse(r.departures || '[]') as string[];
    if (dates.length > 0 && !bookableDates(dates, today).length) {
      hide.run(r.id);
      n += 1;
    }
  }
  return n;
}

/**
 * Calls and the voice room pass their messages through hidden chat rows. A day later they are of no use, so they go.
 * The offer of a call between two people stays, because the chat shows it as "Voice call", but without its connection details.
 */
export function cleanCallRows(): number {
  const db = getLocalDb();
  const before = new Date(Date.now() - dayMs).toISOString();
  const isCall = "json_valid(body) AND json_extract(body, '$.t') = 'offer'";
  const gone = db.prepare(`DELETE FROM staff_messages WHERE kind = 'call' AND created_at < ? AND NOT (${isCall})`).run(before);
  db.prepare(`UPDATE staff_messages SET body = json_remove(body, '$.sdp') WHERE kind = 'call' AND created_at < ? AND ${isCall} AND json_extract(body, '$.sdp') IS NOT NULL`).run(before);
  return Number(gone.changes);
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
  const days = tripDays(product?.duration || null) || 1; // also reads "11 nights"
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

const NEWSLETTER_KEY = 'newsletter_started';
const newsletterStarted = () =>
  (getLocalDb().prepare('SELECT value FROM mail_settings WHERE key = ?').get(NEWSLETTER_KEY) as { value: string } | undefined)?.value;

/** Starts this week's "trips leaving soon" email. False when it already went out in the last 5 days or cannot be sent. */
export function startWeeklyNewsletter(): boolean {
  const db = getLocalDb();
  const last = newsletterStarted();
  if (!mailReady() || !newsletterTop(db).length || (last && Date.parse(last) > Date.now() - 5 * dayMs)) return false;
  db.prepare('INSERT INTO mail_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(NEWSLETTER_KEY, new Date().toISOString());
  return true;
}

let newsletterRunning = false;

/**
 * Sends the started newsletter to everyone who confirmed and has not had it yet, a few at a time. Who got it is
 * written down as it goes, so a stopped run is finished by the next daily job (up to 6 days, so a daily limit can spread it over the week) and nobody gets it twice.
 */
export async function continueNewsletter(maxMs = 10 * 60 * 1000): Promise<number> {
  const started = newsletterStarted();
  if (newsletterRunning || !mailReady() || !started || Date.parse(started) < Date.now() - 6 * dayMs) return 0;
  const db = getLocalDb();
  const picks = newsletterTop(db);
  if (!picks.length) return 0;
  newsletterRunning = true;
  try {
    const site = (process.env.SITE_URL || 'https://tripntravel.pk').replace(/\/$/, '');
    const nice = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
    const full = (url: string) => (url.startsWith('/') ? site + url : url);
    const cards = picks.map((p) => ({
      title: p.title,
      line: [p.location, p.duration, `departs ${nice(p.next_departure)}`].filter(Boolean).join(' | '),
      price: p.price > 0 ? `From PKR ${p.price.toLocaleString('en-US')}${p.group ? '' : ' per person'}` : 'Price on request',
      url: site + packageHref(p),
      image: p.image_url ? full(smallPicture(p.image_url)) : undefined,
    }));
    const ids = picks.map((p) => p.id).join(',');
    const people = db
      .prepare('SELECT id, email, token, last_sent FROM newsletter_subscribers WHERE confirmed = 1 AND active = 1 AND (last_sent IS NULL OR last_sent < ?) ORDER BY last_sent, created_at LIMIT ?')
      .all(started, Math.min(newsletterRoom(db), 100000)) as Array<{ id: string; email: string; token: string; last_sent: string | null }>;
    const mark = db.prepare('UPDATE newsletter_subscribers SET last_sent = ? WHERE id = ?');
    const until = Date.now() + maxMs;
    let sent = 0;
    for (let i = 0; i < people.length && Date.now() < until; i += 3) {
      const group = people.slice(i, i + 3);
      const results = await Promise.all(
        group.map(async (p) => {
          // Someone may have unsubscribed since the list was read.
          if (!db.prepare('SELECT 1 FROM newsletter_subscribers WHERE id = ? AND active = 1 AND token = ?').get(p.id, p.token)) return false;
          mark.run(new Date().toISOString(), p.id);
          const ok = await sendMail({
            to: p.email, subject: 'Trips leaving soon from TripnTravel', headline: 'Popular trips leaving soon',
            message: 'These trips leave soon. Open one to see the dates and what is included.',
            cards, button: 'View all of these', url: `${site}/newsletter/?p=${ids}`,
            footer: 'You get this once a week because you subscribed on tripntravel.pk.',
            unsubscribe: { oneClick: `${site}/api/newsletter/unsubscribe/?u=${p.token}`, page: `${site}/newsletter/?u=${p.token}` },
          });
          if (!ok) mark.run(p.last_sent, p.id); // tried again by the next daily job
          return ok;
        }),
      );
      sent += results.filter(Boolean).length;
    }
    return sent;
  } finally {
    newsletterRunning = false;
  }
}
