import type { MetadataRoute } from 'next';
import { fetchActivePackages } from '@/lib/packages.server';
import { filterOpenPackages, packageHref } from '@/lib/packages';
import { FLIGHT_ROUTES, routePath, VISA_COUNTRIES, visaPath } from '@/lib/destinations';
import { GUIDES, guidePath } from '@/lib/guides';
import { SITE, todayIso } from '@/lib/site';

// Rebuilt at most once a minute, so visitors get a ready page and staff changes still show quickly.
export const revalidate = 60;

const INDEXED_PATHS = [
  '/',
  '/air-tickets/',
  '/umrah-packages/',
  '/visa-services/',
  '/tours/',
  '/featured/',
  '/packages/',
  '/build-your-package/',
  '/corporate-travel/',
  '/about/',
  '/contact/',
  '/book/',
  '/flight-status/',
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
    ...INDEXED_PATHS.map((p) => ({ url: `${SITE.url}${p}`, lastModified: new Date(`${todayIso()}T00:00:00Z`) })),
    ...packages.map((p) => ({
      url: `${SITE.url}${packageHref(p)}`,
      ...(p.created_at ? { lastModified: new Date(p.created_at) } : {}),
    })),
  ];
}
