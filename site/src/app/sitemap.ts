import type { MetadataRoute } from 'next';
import { fetchActivePackages } from '@/lib/packages.server';
import { filterOpenPackages, packageHref, type PackageRecord, type PackageType } from '@/lib/packages';
import { FLIGHT_ROUTES, routePath, VISA_COUNTRIES, visaPath } from '@/lib/destinations';
import { GUIDES, guidePath } from '@/lib/guides';
import { POLICY_UPDATED_ISO } from '@/lib/policies';
import { SITE, todayIso } from '@/lib/site';

// Rebuilt at most once a minute, so visitors get a ready page and staff changes still show quickly.
export const revalidate = 60;

// /build-your-package/ is left out: it asks visitors to sign in first, so Google would only see a sign-in box.
// /book/ is in: anyone can search flights there; sign-in comes only at the booking step.
const INDEXED_PATHS = [
  '/',
  '/air-tickets/',
  '/book/',
  '/umrah-packages/',
  '/visa-services/',
  '/tours/',
  '/featured/',
  '/packages/',
  '/corporate-travel/',
  '/about/',
  '/contact/',
  '/hotels/',
  '/transport/',
  '/insurance/',
  ...FLIGHT_ROUTES.map(routePath),
  ...VISA_COUNTRIES.map(visaPath),
];

/** Pages that list packages: they change when a package of that kind does. */
const LISTS: Record<string, PackageType | 'all'> = {
  '/': 'all',
  '/packages/': 'all',
  '/featured/': 'all',
  '/umrah-packages/': 'umrah',
  '/umrah-calendar/': 'umrah',
  '/tours/': 'tour',
  '/visa-services/': 'visa',
};

const changedOn = (p: PackageRecord) => p.updated_at || p.created_at || '';
const newest = (dates: string[]) => dates.filter(Boolean).sort().pop();

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Packages whose dates have all passed are left out.
  const packages = filterOpenPackages(await fetchActivePackages(), todayIso());
  // A page whose last change is not known gets no date: Google stops trusting dates that are always today's.
  const entry = (path: string, changed?: string) => ({
    url: `${SITE.url}${path}`,
    ...(changed ? { lastModified: new Date(changed) } : {}),
  });
  return [
    ...[...INDEXED_PATHS, '/umrah-calendar/'].map((path) => {
      const kind = LISTS[path];
      return entry(path, kind && newest(packages.filter((p) => kind === 'all' || p.type === kind).map(changedOn)));
    }),
    ...['/privacy/', '/terms/', '/refund-policy/'].map((path) => entry(path, POLICY_UPDATED_ISO)),
    entry('/guides/', newest(GUIDES.map((g) => g.updated))),
    ...GUIDES.map((g) => entry(guidePath(g), g.updated)),
    ...packages.map((p) => entry(packageHref(p), changedOn(p))),
  ];
}
