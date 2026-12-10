import type { MetadataRoute } from 'next';
import { SITE } from '@/lib/site';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      // /account/ is not blocked, so search engines can read its "noindex".
      disallow: ['/admin/', '/api/'],
    },
    sitemap: `${SITE.url}/sitemap.xml`,
  };
}
