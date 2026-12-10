import type { MetadataRoute } from 'next';
import { fetchActivePackages } from '@/lib/packages.server';
import { SITE } from '@/lib/site';

export const dynamic = 'force-dynamic';

const INDEXED_PATHS = [
  '/',
  '/air-tickets/',
  '/umrah-packages/',
  '/visa-services/',
  '/tours/',
  '/featured/',
  '/packages/',
  '/corporate-travel/',
  '/about/',
  '/contact/',
  '/book/',
] as const;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const packages = await fetchActivePackages();
  return [...INDEXED_PATHS, ...packages.map((p) => `/packages/${p.id}/`)].map((p) => ({
    url: `${SITE.url}${p}`,
  }));
}
