import type { NextConfig } from 'next';

const isDev = process.env.NODE_ENV !== 'production';

// Content-Security-Policy. It lists exactly what the site loads: its own files, Google Fonts, the Google Translate
// widget (Urdu button), the Google Maps embed on /contact/, and Supabase in cloud mode.
// 'unsafe-inline' is needed for the inline theme script and Next.js's own bootstrap; removing it means moving to
// per-request nonces, which makes every page dynamic. 'unsafe-eval' and the websocket are for the dev server only.
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''} https://translate.google.com https://translate.googleapis.com https://www.gstatic.com`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://translate.googleapis.com https://www.gstatic.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob:",
  `connect-src 'self' https://*.supabase.co wss://*.supabase.co https://*.googleapis.com https://translate.google.com${isDev ? ' ws://localhost:* ws://127.0.0.1:*' : ''}`,
  'frame-src https://www.google.com https://translate.google.com',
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
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
  trailingSlash: true,
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
