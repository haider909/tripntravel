import type { DbFn } from './types';

/** Which of these bookings already have a price. Asked for by booking, so it stays right however many there are. */
export async function pricedBookings(db: DbFn, ids: string[]): Promise<Set<string>> {
  const groups: string[][] = [];
  for (let i = 0; i < ids.length; i += 80) groups.push(ids.slice(i, i + 80));
  const lists = await Promise.all(
    groups.map((g) =>
      db<Array<{ booking_id: string; options: unknown[] | null }>>(`booking_offers?select=booking_id,options&booking_id=in.(${g.join(',')})`).catch(() => []),
    ),
  );
  return new Set(lists.flat().filter((o) => o.options?.length).map((o) => o.booking_id));
}
