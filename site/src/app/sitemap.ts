import type { MetadataRoute } from 'next';
import { SITE, todayIso } from '@/lib/site';

const INDEXED_PATHS = [
  '/',
  '/air-tickets/',
  '/umrah-packages/',
  '/visa-services/',
  '/tours/',
  '/packages/',
  '/corporate-travel/',
  '/about/',
  '/contact/',
  '/book/',
] as const;

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = todayIso();
  return INDEXED_PATHS.map((p) => ({
    url: `${SITE.url}${p}`,
    lastModified,
  }));
}
