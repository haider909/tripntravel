import type { MetadataRoute } from 'next';
import { fetchActivePackages } from '@/lib/packages.server';
import { filterOpenPackages, packageHref } from '@/lib/packages';
import { FLIGHT_ROUTES, routePath, VISA_COUNTRIES, visaPath } from '@/lib/destinations';
import { GUIDES, guidePath } from '@/lib/guides';
import { SITE, todayIso } from '@/lib/site';

// Rebuilt at most once a minute, so visitors get a ready page and staff changes still show quickly.
export const revalidate = 60;

// Set once when the server starts, so it is the date of the last update, not "today" on every visit.
const BUILT = new Date();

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
  '/privacy/',
  '/terms/',
  '/refund-policy/',
  ...FLIGHT_ROUTES.map(routePath),
  ...VISA_COUNTRIES.map(visaPath),
  '/umrah-calendar/',
  '/guides/',
  ...GUIDES.map(guidePath),
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Packages whose dates have all passed are left out.
  const packages = filterOpenPackages(await fetchActivePackages(), todayIso());
  return [
    ...INDEXED_PATHS.map((p) => ({ url: `${SITE.url}${p}`, lastModified: BUILT })),
    ...packages.map((p) => ({
      url: `${SITE.url}${packageHref(p)}`,
      ...(p.created_at ? { lastModified: new Date(p.created_at) } : {}),
    })),
  ];
}
