import type { NextConfig } from 'next';

// CSP is left out on purpose: the site uses an inline theme script, Google Fonts/Translate and an embedded map,
// so a strict policy needs testing against all of them first.
const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  // Staff chat uses camera and microphone for calls, so they stay allowed for this site only.
  { key: 'Permissions-Policy', value: 'camera=(self), microphone=(self), geolocation=(), payment=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
];

const nextConfig: NextConfig = {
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
