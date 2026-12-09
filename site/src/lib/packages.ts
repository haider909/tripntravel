import { SITE } from './site';

export type PackageType = 'umrah' | 'tour' | 'visa' | 'hotel' | 'insurance';

export interface PackageRecord {
  id: string;
  type: PackageType;
  title: string;
  location: string | null;
  duration: string | null;
  price: number;
  departures: string[] | null;
  highlights: string[] | null;
  includes: string[] | null;
  image_url: string | null;
  active?: boolean;
  created_at?: string;
  posterSize?: { width: number; height: number } | null;
}

export const PACKAGE_PAGES: Record<string, { type: PackageType | 'all'; heading: string }> = {
  '/umrah-packages/': { type: 'umrah', heading: 'Umrah packages and prices' },
  '/tours/': { type: 'tour', heading: 'Tour packages and prices' },
  '/visa-services/': { type: 'visa', heading: 'Visa fees' },
  '/packages/': { type: 'all', heading: 'Every package we have open' },
};

export const PACKAGE_TYPE_LABELS: ReadonlyArray<readonly [PackageType, string]> = [
  ['umrah', 'Umrah'],
  ['tour', 'Tours'],
  ['visa', 'Visas'],
  ['hotel', 'Hotels'],
  ['insurance', 'Insurance'],
];

export function filterOpenPackages(packages: PackageRecord[], today: string): PackageRecord[] {
  return packages.filter(
    (p) => !p.departures?.length || p.departures.some((d) => d >= today),
  );
}

export function soonestDeparture(p: PackageRecord, today: string): string {
  return (p.departures || []).filter((d) => d >= today).sort()[0] || '9999';
}

export function pickFeaturedPackages(packages: PackageRecord[], today: string): PackageRecord[] {
  const next = (p: PackageRecord) => (p.departures || []).filter((d) => d >= today).sort()[0];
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

export function isSupabaseMediaUrl(url: string | null | undefined): boolean {
  return Boolean(
    url?.startsWith('/api/local/storage/v1/object/public/media/') ||
      url?.startsWith(SITE.supabaseUrl + '/storage/v1/object/public/media/'),
  );
}
