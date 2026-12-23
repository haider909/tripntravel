import { after, NextRequest, NextResponse } from 'next/server';
import { countSearch, saveFares, savedFares, searchesInLast } from '@/lib/fare-cache.server';
import type { Fare, FareReply } from '@/lib/flights';
import { clientIp, rateLimit } from '@/lib/rate-limit';
import { CABINS } from '@/lib/trip';

// Live fares from Google Flights, through SerpApi. The key stays on the server (SERPAPI_KEY).
// Without a key this answers "not enabled" and the booking page shows no prices.

const CACHE_MS = 30 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
// New paid searches allowed in 24 hours, so a bot cannot use up the month's allowance in one day.
const DAILY_LIMIT = 25;
const cache = new Map<string, { at: number; fares: Fare[] }>();
// Trips whose last search found nothing, and when.
const emptyAt = new Map<string, number>();

interface Segment {
  departure_airport?: { time?: string };
  arrival_airport?: { time?: string };
  airline?: string;
  airline_logo?: string;
  flight_number?: string;
}
interface Itinerary {
  flights?: Segment[];
  total_duration?: number;
  price?: number;
  layovers?: Array<{ id?: string; name?: string; duration?: number }>;
}

function toFare(item: Itinerary): Fare | null {
  const legs = item.flights ?? [];
  const departs = legs[0]?.departure_airport?.time;
  const arrives = legs[legs.length - 1]?.arrival_airport?.time;
  if (!departs || !arrives || !item.price) return null;
  return {
    airline: [...new Set(legs.map((l) => l.airline).filter(Boolean))].join(' + '),
    flightNumbers: legs.map((l) => l.flight_number).filter(Boolean).join(', '),
    departs,
    arrives,
    minutes: item.total_duration ?? 0,
    stops: legs.length - 1,
    price: item.price,
    via: (item.layovers ?? [])
      .filter((l) => typeof l.id === 'string' && /^[A-Z]{3}$/.test(l.id))
      .map((l) => ({ code: l.id!, name: String(l.name ?? '').slice(0, 80), minutes: Math.max(0, Number(l.duration) || 0) })),
    logo: legs[0]?.airline_logo,
  };
}

const reply = (body: FareReply, status = 200) => NextResponse.json(body, { status });

export async function GET(req: NextRequest) {
  const key = process.env.SERPAPI_KEY?.trim();
  if (!key) return reply({ enabled: false });

  const q = req.nextUrl.searchParams;
  const from = q.get('from') ?? '';
  const to = q.get('to') ?? '';
  const depart = q.get('depart') ?? '';
  const back = q.get('back') ?? '';
  const count = (name: string, min: number) => Math.min(9, Math.max(min, Number.parseInt(q.get(name) ?? '', 10) || min));
  const isDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d);
  if (!/^[A-Z]{3}$/.test(from) || !/^[A-Z]{3}$/.test(to) || from === to || !isDate(depart) || (back && !isDate(back))) {
    return reply({ enabled: true }, 400);
  }
  // Trips that cannot exist never reach the paid search: dates in the past or too far ahead, a return before the
  // departure, or more babies than adults.
  const day = (d: string) => Date.parse(`${d}T00:00:00Z`) / 864e5;
  const today = Math.floor(Date.now() / 864e5) - 1;
  if (
    !(day(depart) >= today && day(depart) - today <= 331) ||
    (back && !(day(back) >= day(depart) && day(back) - today <= 331)) ||
    count('infants', 0) > count('adults', 1)
  ) {
    return reply({ enabled: true }, 400);
  }

  const search = new URLSearchParams({
    engine: 'google_flights',
    departure_id: from,
    arrival_id: to,
    outbound_date: depart,
    type: back ? '1' : '2',
    adults: String(count('adults', 1)),
    children: String(count('children', 0)),
    infants_on_lap: String(count('infants', 0)),
    travel_class: String(Math.max(0, (CABINS as readonly string[]).indexOf(q.get('cabin') ?? '')) + 1),
    currency: 'PKR',
    gl: 'pk',
    hl: 'en',
    // Without this Google Flights often answers "no results" for routes that do have flights (seen on Karachi to Dubai).
    deep_search: 'true',
  });
  if (back) search.set('return_date', back);

  const id = search.toString();
  const saved = cache.get(id);
  if (saved?.fares.length && Date.now() - saved.at < CACHE_MS) return reply({ enabled: true, fares: saved.fares });
  // Another server copy may already have asked. The day's count is read at the same time, so a new search does not wait twice.
  const [shared, usedToday] = await Promise.all([savedFares(id, CACHE_MS), searchesInLast(DAY_MS)]);
  if (shared?.length) return reply({ enabled: true, fares: shared });

  // The free plan has a monthly allowance, so one visitor (or a bot) must not use it all up.
  if (
    !rateLimit(`flights:${clientIp(req)}`, 15, 10 * 60 * 1000).ok ||
    !rateLimit('flights:all', DAILY_LIMIT, DAY_MS).ok ||
    usedToday >= DAILY_LIMIT
  ) {
    return reply({ enabled: true }, 429);
  }

  try {
    search.set('api_key', key);
    // One search for one request. If the last answer for this trip was empty, SerpApi would hand back the same
    // empty answer for an hour, so a customer who tries again gets a fresh look.
    if (Date.now() - (emptyAt.get(id) ?? 0) < HOUR_MS) search.set('no_cache', 'true');
    await countSearch();
    const res = await fetch(`https://serpapi.com/search.json?${search}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(30000), // Deep search is slower; 5 to 15 seconds is normal.
    });
    const data = (await res.json()) as { best_flights?: Itinerary[]; other_flights?: Itinerary[]; error?: string };
    // "No results" also arrives as an error message; anything else (bad key, allowance used up) is a failure.
    if (!res.ok || (data.error && !/any results/i.test(data.error))) {
      console.error('Flight price search failed:', res.status, data.error);
      return reply({ enabled: true }, 502);
    }
    const fares = [...(data.best_flights ?? []), ...(data.other_flights ?? [])]
      .map(toFare)
      .filter((f): f is Fare => f !== null)
      .sort((a, b) => a.price - b.price)
      .slice(0, 30);
    if (emptyAt.size > 200) emptyAt.clear();
    if (fares.length) emptyAt.delete(id);
    else emptyAt.set(id, Date.now());
    // An empty answer is never saved, or every customer would see "no flights" for half an hour.
    if (fares.length) {
      if (cache.size > 200) cache.clear();
      cache.set(id, { at: Date.now(), fares });
      // Saved once the customer already has their prices.
      after(() => saveFares(id, fares));
    }
    return reply({ enabled: true, fares });
  } catch {
    return reply({ enabled: true }, 502);
  }
}
