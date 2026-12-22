import type { MetadataRoute } from 'next';
import { SITE } from '@/lib/site';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: SITE.name,
    short_name: 'TripnTravel',
    description: 'Travel agency in PECHS, Karachi: air tickets, Umrah and Hajj, visas, hotels and tours.',
    start_url: '/',
    display: 'standalone',
    background_color: '#12130F',
    theme_color: '#F5D000',
    lang: 'en',
    icons: [
      { src: '/img/tt-icon-192.png?v=7', sizes: '192x192', type: 'image/png' },
      { src: '/img/tt-icon-512.png?v=7', sizes: '512x512', type: 'image/png' },
      { src: '/img/tt-apple-touch-icon.png?v=7', sizes: '180x180', type: 'image/png' },
    ],
  };
}
