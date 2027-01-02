import { SITE } from './site';

export type PackageType = 'umrah' | 'tour' | 'visa' | 'hotel' | 'insurance' | 'transport';

export interface PackageRecord {
  id: string;
  type: PackageType;
  title: string;
  location: string | null;
  duration: string | null;
  price: number;
  /** The regular price while a discount is on; `price` is what the customer pays. */
  old_price?: number | null;
  /** Umrah groups, typed by staff. */
  seats_left?: number | null;
  haram_distance?: string | null;
  departures: string[] | null;
  highlights: string[] | null;
  includes: string[] | null;
  image_url: string | null;
  active?: boolean;
  created_at?: string;
  /** When staff last saved it. Empty for packages that were never changed. */
  updated_at?: string | null;
  /** 'poster_reader' when the staff poster reader saved it. Empty when added by hand. */
  source?: string | null;
  posterSize?: { width: number; height: number } | null;
}

export const PACKAGE_PAGES: Record<string, { type: PackageType | 'all'; heading: string }> = {
  '/umrah-packages/': { type: 'umrah', heading: 'Umrah packages and prices' },
  '/tours/': { type: 'tour', heading: 'Tour packages and prices' },
  '/visa-services/': { type: 'visa', heading: 'Visa fees' },
  '/hotels/': { type: 'hotel', heading: 'Hotels and prices' },
  '/transport/': { type: 'transport', heading: 'Transport and prices' },
  '/insurance/': { type: 'insurance', heading: 'Insurance plans and prices' },
  '/packages/': { type: 'all', heading: 'Every package we have open' },
};

/** Words in a package's name that tell what it is. The first rule that matches wins. */
const NAME_RULES: ReadonlyArray<readonly [RegExp, PackageType]> = [
  [/\binsurance\b/i, 'insurance'],
  [/^\s*umrah visa\b/i, 'visa'],
  [/\b(umrah|ziyarat)\b/i, 'umrah'],
  [/\bvisas?\b/i, 'visa'],
  [/\b(transport|transfers?|pick ?up|car rental|rent a car|coaster|bus)\b/i, 'transport'],
  [/\b(tours?|trips?|holidays?|cruise)\b/i, 'tour'],
  [/\b(hotels?|apartments?|resorts?|rooms?)\b/i, 'hotel'],
  [/\bpackages?\b/i, 'tour'],
];

/** The type a name suggests, or null when it gives no clue. */
export const guessPackageType = (title: string): PackageType | null =>
  NAME_RULES.find(([words]) => words.test(title))?.[1] ?? null;

export const PACKAGE_TYPE_LABELS: ReadonlyArray<readonly [PackageType, string]> = [
  ['umrah', 'Umrah'],
  ['tour', 'Tours'],
  ['visa', 'Visas'],
  ['hotel', 'Hotels'],
  ['transport', 'Transport'],
  ['insurance', 'Insurance'],
];

export function discountPercent(p: Pick<PackageRecord, 'price' | 'old_price'>): number {
  const old = Number(p.old_price);
  return old > p.price ? Math.round((1 - p.price / old) * 100) : 0;
}

/** Prices that depend on the departure city, typed as lines in the extra details: "From Lahore: PKR 525,000". */
export function cityPrices(p: Pick<PackageRecord, 'highlights'>): Array<{ city: string; price: number }> {
  const seen = new Set<string>();
  return (p.highlights || []).flatMap((line) => {
    const m = /^from ([^:]{2,40}):\s*(?:PKR|Rs\.?)\s*([\d,]+)/i.exec(line.trim());
    const price = m ? Number(m[2].replace(/,/g, '')) : 0;
    if (!m || !(price > 0) || seen.has(m[1].trim().toLowerCase())) return [];
    seen.add(m[1].trim().toLowerCase());
    return [{ city: m[1].trim(), price }];
  });
}

/**
 * What a customer pays per person from each city, or an empty list when one price fits all.
 * A discount on the package counts for every city, so the city prices drop by the same share.
 */
export function cityPricesNow(p: Pick<PackageRecord, 'highlights' | 'price' | 'old_price'>): Array<{ city: string; price: number }> {
  const prices = cityPrices(p);
  if (prices.length < 2) return [];
  const old = Number(p.old_price);
  const share = old > Number(p.price) ? Number(p.price) / old : 1;
  return prices.map((c) => ({ ...c, price: Math.round(c.price * share) }));
}

/** The extra details without the city price lines, when those already show as their own list. */
export const CITY_PRICE_LINE = /^from [^:]{2,40}:\s*(?:PKR|Rs\.?)\s*[\d,]+/i;

export function otherDetails(p: Pick<PackageRecord, 'highlights'>): string[] {
  const lines = p.highlights || [];
  return cityPrices(p).length > 1 ? lines.filter((l) => !CITY_PRICE_LINE.test(l.trim())) : lines;
}

export function seatsText(p: Pick<PackageRecord, 'seats_left'>): string {
  if (p.seats_left === null || p.seats_left === undefined) return '';
  return p.seats_left === 0 ? 'Fully booked' : `${p.seats_left} ${p.seats_left === 1 ? 'seat' : 'seats'} left`;
}

export interface PackageFilters {
  price: string;
  month: string;
  length: string;
}

export const NO_FILTERS: PackageFilters = { price: '', month: '', length: '' };

/** The departure dates that can still be booked, soonest first. Booking closes the day before the group leaves. */
export const bookableDates = (departures: string[] | null | undefined, today: string): string[] => (departures || []).filter((d) => d > today).sort();

/** "2027-01" values for every month that has an upcoming departure. */
export function departureMonths(packages: PackageRecord[], today: string): string[] {
  const months = packages.flatMap((p) =>
    bookableDates(p.departures, today).map((d) => d.slice(0, 7)),
  );
  return [...new Set(months)].sort();
}

export function monthLabel(month: string): string {
  return new Date(month + '-01T00:00').toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
}

/** Days from text like "6 days / 5 nights" or "4 nights"; null when it is not a trip length. */
export function tripDays(duration: string | null): number | null {
  const days = /(\d+)[\s-]*day/i.exec(duration || '');
  if (days) return Number(days[1]);
  const nights = /(\d+)\s*night/i.exec(duration || '');
  return nights ? Number(nights[1]) + 1 : null;
}

/** Where the price filter splits low, middle and high. Visas cost far less than trips. */
export function priceBands(type: string): readonly [number, number] {
  return type === 'visa' ? [50000, 100000] : [100000, 300000];
}

export function matchesFilters(
  p: PackageRecord,
  f: PackageFilters,
  today: string,
  [lo, hi]: readonly [number, number] = priceBands(''),
): boolean {
  const price = Number(p.price);
  if (f.price === 'low' && price >= lo) return false;
  if (f.price === 'mid' && (price < lo || price > hi)) return false;
  if (f.price === 'high' && price <= hi) return false;
  if (f.month && !bookableDates(p.departures, today).some((d) => d.startsWith(f.month))) return false;
  if (f.length) {
    const days = tripDays(p.duration);
    if (days === null) return false;
    if (f.length === 'short' && days > 5) return false;
    if (f.length === 'medium' && (days < 6 || days > 10)) return false;
    if (f.length === 'long' && days <= 10) return false;
  }
  return true;
}

/** The price is for a family or group, so it is not multiplied by the travellers. */
export const isGroupPrice = (p: Pick<PackageRecord, 'highlights'>): boolean =>
  (p.highlights || []).some((h) => /not per person|for \d+ adults/i.test(h));

/**
 * Can be bought straight away at the listed price. Family or group pricing, minimum numbers and
 * "ask us" details need a quote first, and so does a package with no date left to book.
 */
export function canBuy(
  p: Pick<PackageRecord, 'type' | 'price' | 'seats_left' | 'highlights' | 'departures'>,
  today: string,
): boolean {
  // Hotel prices depend on dates and rooms, and the database always quotes them first.
  if (p.type === 'hotel' || p.type === 'transport' || !(p.price > 0) || p.seats_left === 0) return false;
  if (isGroupPrice(p) || (p.highlights || []).some((h) => /^minimum \d|ask us whether/i.test(h))) return false;
  return !p.departures?.length || bookableDates(p.departures, today).length > 0;
}

/** True for quote-only packages, where the listed price is just the starting point. A full group still has a fixed price. */
export function startsFrom(p: PackageRecord, today: string): boolean {
  return !canBuy({ ...p, seats_left: null }, today);
}

/** Where a package's main button goes. */
export function orderLink(p: PackageRecord, today: string): { href: string; label: 'Book & pay' | 'Get a quote' } {
  return canBuy(p, today)
    ? { href: `/request/?package=${p.id}&buy=1`, label: 'Book & pay' }
    : { href: `/request/?package=${p.id}`, label: 'Get a quote' };
}

export function filterOpenPackages(packages: PackageRecord[], today: string): PackageRecord[] {
  return packages.filter(
    (p) => !p.departures?.length || bookableDates(p.departures, today).length > 0,
  );
}

export function soonestDeparture(p: PackageRecord, today: string): string {
  return bookableDates(p.departures, today)[0] || '9999';
}

export function pickFeaturedPackages(packages: PackageRecord[], today: string): PackageRecord[] {
  const next = (p: PackageRecord) => bookableDates(p.departures, today)[0];
  const open = filterOpenPackages(packages, today).filter((p) => p.type !== 'visa');
  const dated = open.filter(next).sort((a, b) => next(a).localeCompare(next(b)));
  const undatedTours = open.filter((p) => !next(p) && p.type === 'tour');
  return [...dated, ...undatedTours].slice(0, 4);
}

export function packageSearchText(p: PackageRecord): string {
  const meta = [p.location, p.duration].filter(Boolean).join(' · ');
  const lines = [...(p.includes || []), ...(p.highlights || [])];
  return [p.title, meta, ...lines].join(' ').toLowerCase();
}

const LOCAL_MEDIA = '/api/local/storage/v1/object/public/media/';

/** The small copy of a package picture, for phones and thumbnails. The same address when there is none. */
export function smallPicture(url: string): string {
  if (url.startsWith('/posters/')) return url.replace('/posters/', '/posters/small/');
  return url.startsWith(LOCAL_MEDIA) ? `${url}?w=600` : url;
}

/** Both sizes of a package picture, so each screen downloads the one that fits it. */
export function pictureSet(p: Pick<PackageRecord, 'image_url' | 'posterSize'>): string | undefined {
  if (!p.image_url || !p.posterSize) return undefined;
  const small = smallPicture(p.image_url);
  const smallWidth = p.image_url.startsWith('/posters/') ? 450 : 600;
  if (small === p.image_url || p.posterSize.width <= smallWidth) return undefined;
  return `${small} ${smallWidth}w, ${p.image_url} ${p.posterSize.width}w`;
}

export function isSupabaseMediaUrl(url: string | null | undefined): boolean {
  return Boolean(
    url?.startsWith('/api/local/storage/v1/object/public/media/') ||
      url?.startsWith(SITE.supabaseUrl + '/storage/v1/object/public/media/'),
  );
}

/** Readable web address for a package: its name, then its id (so the id still finds it if the name changes). */
export function packageHref(p: Pick<PackageRecord, 'id' | 'title'>): string {
  const slug = p.title
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '');
  return `/packages/${slug ? `${slug}--` : ''}${p.id}/`;
}

/** The package id inside a package web address (readable or the older id-only form). */
export function packageIdFromSlug(segment: string): string {
  let raw = segment;
  try {
    raw = decodeURIComponent(segment);
  } catch {
    // A broken address is looked up as it is, and simply is not found.
  }
  const at = raw.lastIndexOf('--');
  return at >= 0 ? raw.slice(at + 2) : raw;
}

/** True for a day that exists, written as 2027-01-23. (31 February does not.) */
export function isRealDate(text: unknown): boolean {
  if (typeof text !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const at = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(at.getTime()) && at.toISOString().slice(0, 10) === text;
}
