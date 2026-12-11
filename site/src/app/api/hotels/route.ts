import { NextRequest, NextResponse } from 'next/server';
import { saveFares, savedFares, searchesThisHour } from '@/lib/fare-cache.server';
import type { Hotel, HotelReply } from '@/lib/hotels';
import { clientIp, rateLimit } from '@/lib/rate-limit';
import { todayIso } from '@/lib/site';

// Live hotel prices from Google Hotels, through SerpApi. Same key and same shared cache as flights.

const CACHE_MS = 30 * 60 * 1000;
const cache = new Map<string, { at: number; hotels: Hotel[] }>();

interface Property {
  name?: string;
  extracted_hotel_class?: number;
  overall_rating?: number;
  reviews?: number;
  rate_per_night?: { extracted_lowest?: number };
  total_rate?: { extracted_lowest?: number };
  images?: Array<{ thumbnail?: string }>;
  amenities?: string[];
}

function toHotel(p: Property): Hotel | null {
  const perNight = p.rate_per_night?.extracted_lowest;
  if (!p.name || !perNight) return null;
  return {
    name: p.name,
    stars: p.extracted_hotel_class,
    rating: p.overall_rating,
    reviews: p.reviews,
    perNight,
    total: p.total_rate?.extracted_lowest,
    image: p.images?.[0]?.thumbnail,
    amenities: (p.amenities ?? []).slice(0, 4),
  };
}

const reply = (body: HotelReply, status = 200) => NextResponse.json(body, { status });

export async function GET(req: NextRequest) {
  const key = process.env.SERPAPI_KEY?.trim();
  if (!key) return reply({ enabled: false });

  const q = req.nextUrl.searchParams;
  const city = (q.get('city') ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
  const checkin = q.get('checkin') ?? '';
  const checkout = q.get('checkout') ?? '';
  const adults = Math.min(9, Math.max(1, Number.parseInt(q.get('adults') ?? '', 10) || 2));
  const isDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d);
  if (city.length < 2 || city.length > 60 || !isDate(checkin) || !isDate(checkout) || checkin < todayIso() || checkout <= checkin) {
    return reply({ enabled: true }, 400);
  }

  const search = new URLSearchParams({
    engine: 'google_hotels',
    q: `hotels in ${city}`,
    check_in_date: checkin,
    check_out_date: checkout,
    adults: String(adults),
    currency: 'PKR',
    gl: 'pk',
    hl: 'en',
  });

  const id = search.toString();
  const saved = cache.get(id);
  if (saved && Date.now() - saved.at < CACHE_MS) return reply({ enabled: true, hotels: saved.hotels });
  const shared = await savedFares<Hotel>(id, CACHE_MS);
  if (shared) return reply({ enabled: true, hotels: shared });

  // Flights and hotels use the same monthly allowance.
  if (
    !rateLimit(`hotels:${clientIp(req)}`, 10, 10 * 60 * 1000).ok ||
    !rateLimit('hotels:all', 20, 60 * 60 * 1000).ok ||
    (await searchesThisHour()) >= 40
  ) {
    return reply({ enabled: true }, 429);
  }

  try {
    search.set('api_key', key);
    const res = await fetch(`https://serpapi.com/search.json?${search}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(20000),
    });
    const data = (await res.json()) as { properties?: Property[]; error?: string };
    if (!res.ok || (data.error && !/any results/i.test(data.error))) {
      console.error('Hotel price search failed:', res.status, data.error);
      return reply({ enabled: true }, 502);
    }
    const hotels = (data.properties ?? []).map(toHotel).filter((h): h is Hotel => h !== null);
    if (cache.size > 200) cache.clear();
    cache.set(id, { at: Date.now(), hotels });
    await saveFares(id, hotels);
    return reply({ enabled: true, hotels });
  } catch {
    return reply({ enabled: true }, 502);
  }
}
