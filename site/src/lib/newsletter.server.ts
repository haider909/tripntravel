import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { getLocalDb } from './local-db';
import { todayIso } from './site';

/** Stops the newsletter for the person this link belongs to. The link itself stops working too. */
export function stopNewsletter(token: string): boolean {
  const res = getLocalDb()
    .prepare('UPDATE newsletter_subscribers SET active = 0, confirmed = 0, token = ? WHERE token = ?')
    .run(crypto.randomUUID(), token);
  return res.changes > 0;
}

export interface NewsletterPick {
  id: string;
  title: string;
  location: string;
  duration: string;
  price: number;
  next_departure: string;
}

/** The four packages shown in the newsletter: leaving soon with seats left, most booked in the last 30 days first. */
export function newsletterTop(db: DatabaseSync): NewsletterPick[] {
  const today = todayIso();
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const rows = db.prepare('SELECT id, title, location, duration, price, departures FROM products WHERE active = 1 AND (seats_left IS NULL OR seats_left > 0)').all() as Array<{
    id: string; title: string; location: string; duration: string; price: number; departures: string;
  }>;
  const popular = db.prepare("SELECT COUNT(*) AS n FROM bookings WHERE product_title = ? AND status <> 'cancelled' AND created_at > ?");
  const picks: Array<NewsletterPick & { booked: number }> = [];
  for (const p of rows) {
    const next = (JSON.parse(p.departures || '[]') as string[]).filter((d) => d > today).sort()[0];
    if (!next) continue;
    picks.push({
      id: p.id, title: p.title, location: p.location, duration: p.duration, price: p.price, next_departure: next,
      booked: (popular.get(p.title, since) as { n: number }).n,
    });
  }
  picks.sort((a, b) => b.booked - a.booked || a.next_departure.localeCompare(b.next_departure) || a.title.localeCompare(b.title));
  return picks.slice(0, 4).map((p) => ({
    id: p.id, title: p.title, location: p.location, duration: p.duration, price: p.price, next_departure: p.next_departure,
  }));
}
