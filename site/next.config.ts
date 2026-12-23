import type { NextConfig } from 'next';

const isDev = process.env.NODE_ENV !== 'production';

// Content-Security-Policy. It lists exactly what the site loads: its own files, Google Fonts, the Google Translate
// widget (Urdu button), the Google Maps embed on /contact/, and Supabase in cloud mode.
// 'unsafe-inline' is needed for the inline theme script and Next.js's own bootstrap; removing it means moving to
// per-request nonces, which makes every page dynamic. 'unsafe-eval' is required by the Google Translate widget (Urdu button); the websocket is for the dev server only.
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' 'unsafe-eval' https://*.google.com https://*.googleapis.com https://*.gstatic.com`,
  "style-src 'self' 'unsafe-inline' https:",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob:",
  `connect-src 'self' https://*.supabase.co wss://*.supabase.co https://*.googleapis.com https://*.google.com https://*.gstatic.com${isDev ? ' ws://localhost:* ws://127.0.0.1:*' : ''}`,
  "frame-src 'self' https://www.google.com https://translate.google.com https://translate.googleapis.com blob: data:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://wa.me",
  "frame-ancestors 'self'",
].join('; ');

const securityHeaders = [
  { key: 'Content-Security-Policy', value: contentSecurityPolicy },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  // Staff chat uses camera and microphone for calls, so they stay allowed for this site only.
  { key: 'Permissions-Policy', value: 'camera=(self), microphone=(self), geolocation=(), payment=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
];

const nextConfig: NextConfig = {
  // Lets a production build go to its own folder so it can be tested next to a running dev server.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  poweredByHeader: false,
  // proxy.ts runs before uploads, and Next.js cuts what passes it at 10 MB unless told otherwise. Staff chat takes 50 MB.
  experimental: { proxyClientMaxBodySize: '52mb' },
  // Poster sizes are read from disk while the site runs, so hosts like Vercel must ship these files with the server.
  outputFileTracingIncludes: { '/**': ['./public/posters/*.webp'] },
  async redirects() {
    // The flight status page was removed; old links go to the home page.
    return [{ source: '/flight-status', destination: '/', permanent: false }];
  },
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      // Pictures change rarely, so browsers keep them for 30 days instead of downloading them on every visit.
      ...['/img/:path*', '/posters/:path*'].map((source) => ({
        source,
        headers: [{ key: 'Cache-Control', value: 'public, max-age=2592000, stale-while-revalidate=86400' }],
      })),
      // The staff app manifest must be served as a manifest, or browsers ignore its icons.
      { source: '/staff.webmanifest', headers: [{ key: 'Content-Type', value: 'application/manifest+json' }] },
      // Private areas are never indexed, even if a crawler ignores robots.txt or the page meta.
      ...['/admin/:path*', '/account/:path*', '/api/:path*', '/request/:path*', '/track/:path*', '/refund/:path*', '/notice/:path*', '/ticket/:path*', '/newsletter/:path*'].map((source) => ({
        source,
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive' }],
      })),
    ];
  },
  trailingSlash: true,
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
