import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { getLocalDb } from './local-db';
import { bookableDates, isGroupPrice } from './packages';
import { todayIso } from './site';

/** Stops the newsletter for the person this link belongs to. The link itself stops working too. */
export function stopNewsletter(token: string): boolean {
  const res = getLocalDb()
    .prepare('UPDATE newsletter_subscribers SET active = 0, confirmed = 0, token = ? WHERE token = ?')
    .run(crypto.randomUUID(), token);
  return res.changes > 0;
}

/** How many newsletters may go out in 24 hours (NEWSLETTER_DAILY_LIMIT), so booking emails always have room. 0 or empty: no limit. */
export function newsletterRoom(db: DatabaseSync): number {
  const limit = Number(process.env.NEWSLETTER_DAILY_LIMIT) || 0;
  if (limit <= 0) return Infinity;
  const since = new Date(Date.now() - 23 * 60 * 60 * 1000).toISOString();
  const sent = (db.prepare('SELECT COUNT(*) AS n FROM newsletter_subscribers WHERE last_sent > ?').get(since) as { n: number }).n;
  return Math.max(0, limit - sent);
}

export interface NewsletterPick {
  id: string;
  title: string;
  location: string;
  duration: string;
  price: number;
  /** The price is for a family or group, not for one person. */
  group: boolean;
  next_departure: string;
  image_url: string | null;
}

/** The four packages shown in the newsletter: leaving soon with seats left, most booked in the last 30 days first. */
export function newsletterTop(db: DatabaseSync): NewsletterPick[] {
  const today = todayIso();
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const rows = db.prepare('SELECT id, title, location, duration, price, departures, highlights, image_url FROM products WHERE active = 1 AND (seats_left IS NULL OR seats_left > 0)').all() as Array<{
    id: string; title: string; location: string; duration: string; price: number; departures: string; highlights: string; image_url: string | null;
  }>;
  const popular = db.prepare("SELECT COUNT(*) AS n FROM bookings WHERE product_title = ? AND status <> 'cancelled' AND created_at > ?");
  const picks: Array<NewsletterPick & { booked: number }> = [];
  for (const p of rows) {
    const next = bookableDates(JSON.parse(p.departures || '[]') as string[], today)[0];
    if (!next) continue;
    picks.push({
      id: p.id, title: p.title, location: p.location, duration: p.duration, price: p.price,
      group: isGroupPrice({ highlights: JSON.parse(p.highlights || '[]') as string[] }), next_departure: next, image_url: p.image_url,
      booked: (popular.get(p.title, since) as { n: number }).n,
    });
  }
  picks.sort((a, b) => b.booked - a.booked || a.next_departure.localeCompare(b.next_departure) || a.title.localeCompare(b.title));
  return picks.slice(0, 4).map((p) => ({
    id: p.id, title: p.title, location: p.location, duration: p.duration, price: p.price, group: p.group, next_departure: p.next_departure, image_url: p.image_url,
  }));
}
