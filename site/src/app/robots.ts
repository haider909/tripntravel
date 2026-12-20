import type { MetadataRoute } from 'next';
import { SITE } from '@/lib/site';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      // Uploaded package pictures live under /api/ (own-server database), so search engines may fetch those.
      allow: ['/', '/api/local/storage/v1/object/public/media/'],
      // /account/ is not blocked, so search engines can read its "noindex".
      disallow: ['/admin/', '/api/'],
    },
    sitemap: `${SITE.url}/sitemap.xml`,
  };
}
