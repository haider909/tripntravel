import type { MetadataRoute } from 'next';
import { SITE } from '@/lib/site';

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

export default function sitemap(): MetadataRoute.Sitemap {
  return INDEXED_PATHS.map((p) => ({
    url: `${SITE.url}${p}`,
  }));
}
