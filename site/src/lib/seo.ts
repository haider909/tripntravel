import type { Metadata } from 'next';
import { SITE } from './site';
import { bookableDates, filterOpenPackages, packageHref, PACKAGE_PAGES, type PackageRecord } from './packages';

export const SERVICES: Record<
  string,
  { name: string; linkText: string; related: readonly string[] }
> = {
  '/air-tickets/': {
    name: 'Air ticket booking',
    linkText: 'Air tickets from Karachi',
    related: ['/umrah-packages/', '/visa-services/', '/corporate-travel/'],
  },
  '/umrah-packages/': {
    name: 'Umrah and Hajj packages',
    linkText: 'Umrah packages from Karachi',
    related: ['/air-tickets/', '/visa-services/', '/tours/'],
  },
  '/visa-services/': {
    name: 'Visa assistance',
    linkText: 'Visa services in Karachi',
    related: ['/air-tickets/', '/tours/', '/umrah-packages/'],
  },
  '/tours/': {
    name: 'Tour planning',
    linkText: 'Tour planning from Karachi',
    related: ['/visa-services/', '/air-tickets/', '/corporate-travel/'],
  },
  '/corporate-travel/': {
    name: 'Corporate travel management',
    linkText: 'Corporate travel in Karachi',
    related: ['/air-tickets/', '/visa-services/', '/tours/'],
  },
};

/** Adds "| TripnTravel" when the title still fits in the ~60 characters Google shows. */
export function brandTitle(title: string): string {
  const full = `${title} | TripnTravel`;
  return full.length <= 60 ? full : title;
}

export const AGENCY_SCHEMA = {
  '@type': 'TravelAgency',
  '@id': SITE.url + '/#agency',
  name: SITE.name,
  url: SITE.url + '/',
  logo: SITE.url + '/img/logo-tight.webp?v=1',
  image: SITE.url + '/img/og-image.jpg?v=10',
  get telephone() {
    return '+' + SITE.callDigits;
  },
  description:
    'Travel agency in PECHS, Karachi for air tickets, Umrah and Hajj, visas, hotels, tours and company travel.',
  areaServed: [
    { '@type': 'City', name: 'Karachi' },
    { '@type': 'Country', name: 'Pakistan' },
  ],
  hasMap:
    'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(SITE.address),
  email: SITE.email,
  address: {
    '@type': 'PostalAddress',
    streetAddress: 'Plot No. 68E, Block 2, PECHS, Kashmir Road',
    addressLocality: 'Karachi',
    addressRegion: 'Sindh',
    addressCountry: 'PK',
  },
  openingHoursSpecification: {
    '@type': 'OpeningHoursSpecification',
    dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
    opens: '10:00',
    closes: '21:00',
  },
  priceRange: 'PKR',
  knowsLanguage: ['en', 'ur'],
  sameAs: [SITE.facebook, SITE.instagram, SITE.linkedin, SITE.x, SITE.youtube, SITE.tiktok],
};

function buildPackageItemList(
  pagePath: string,
  pageTitle: string,
  packages: PackageRecord[],
  today: string,
) {
  const pageConfig = PACKAGE_PAGES[pagePath];
  if (!pageConfig) return null;
  const open = filterOpenPackages(packages, today).filter(
    // Hotels, transport and insurance have no fixed price, and Google reports a product without one as an error.
    (p) => hasFixedPrice(p) && (pageConfig.type === 'all' || p.type === pageConfig.type),
  );
  if (!open.length) return null;
  return {
    '@type': 'ItemList',
    name: pageTitle,
    numberOfItems: open.length,
    itemListElement: open.map((p, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      item: {
        '@type': 'Product',
        name: p.title,
        description:
          [p.location, p.duration, ...(p.includes || [])].filter(Boolean).join('. ') || p.title,
        ...(p.image_url
          ? { image: p.image_url.startsWith('/') ? SITE.url + p.image_url : p.image_url }
          : {}),
        url: `${SITE.url}${packageHref(p)}`,
        brand: { '@type': 'Brand', name: SITE.name },
        offers: {
                '@type': 'Offer',
                priceCurrency: 'PKR',
                price: Number(p.price),
                availability: stockOf(p, today),
                url: `${SITE.url}${packageHref(p)}`,
                seller: { '@id': AGENCY_SCHEMA['@id'] },
              },
      },
    })),
  };
}

/** Cuts a description where Google would, but on a whole word. */
export function clip(text: string, max = 155): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1).replace(/\s+\S*$/, '').replace(/[\s·,.;:-]+$/, '')}…`;
}

/** Only packages with one whole price can be shown to Google as an offer. */
export function hasFixedPrice(p: { type: string; price: number | string }): boolean {
  return Number(p.price) > 0 && !['hotel', 'transport', 'insurance'].includes(p.type);
}

/** Sold out when no seats are left, or no date is left to book. */
export function stockOf(p: Pick<PackageRecord, 'seats_left' | 'departures'>, today: string): string {
  const over = Boolean(p.departures?.length) && !bookableDates(p.departures, today).length;
  return `https://schema.org/${p.seats_left === 0 || over ? 'SoldOut' : 'InStock'}`;
}

export function buildPageJsonLd(opts: {
  path?: string;
  title: string;
  description: string;
  crumb?: string;
  /** The page above this one, shown between Home and it in Google's path line. */
  parent?: { name: string; path: string };
  packages?: PackageRecord[];
  today?: string;
  image?: string;
  /** Guides only. */
  article?: { headline: string; updated: string };
}): string {
  const graph: Array<Record<string, unknown>> = [AGENCY_SCHEMA];
  if (opts.path && opts.packages && opts.today) {
    const list = buildPackageItemList(opts.path, opts.title, opts.packages, opts.today);
    if (list) graph.push(list);
  }
  if (opts.path === '/') {
    graph.push({
      '@type': 'WebSite',
      '@id': SITE.url + '/#website',
      url: SITE.url + '/',
      name: SITE.name,
      publisher: { '@id': AGENCY_SCHEMA['@id'] },
    });
  }
  if (opts.path && SERVICES[opts.path]) {
    graph.push({
      '@type': 'Service',
      name: SERVICES[opts.path].name,
      url: SITE.url + opts.path,
      description: opts.description,
      provider: { '@id': AGENCY_SCHEMA['@id'] },
      areaServed: AGENCY_SCHEMA.areaServed,
    });
  }
  if (opts.path && opts.article) {
    graph.push({
      '@type': 'Article',
      headline: opts.article.headline,
      description: opts.description,
      dateModified: opts.article.updated,
      mainEntityOfPage: SITE.url + opts.path,
      image: `${SITE.url}/img/${opts.image || 'og-image.jpg'}`,
      author: { '@id': AGENCY_SCHEMA['@id'] },
      publisher: { '@id': AGENCY_SCHEMA['@id'] },
    });
  }
  if (opts.path && opts.path !== '/' && opts.crumb) {
    graph.push({
      '@type': 'BreadcrumbList',
      itemListElement: [
        { name: 'Home', path: '/' },
        ...(opts.parent ? [opts.parent] : []),
        { name: opts.crumb, path: opts.path },
      ].map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: SITE.url + c.path })),
    });
  }
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(
    /</g,
    '\\u003c',
  );
}

/** Sizes of the /img/ pictures used for link previews, so apps can show the picture on the first share. */
const PREVIEW_SIZES: Record<string, { width: number; height: number }> = {
  'travellers.webp': { width: 800, height: 533 },
  'banner-wing.webp': { width: 1920, height: 1275 },
  'makkah.webp': { width: 800, height: 500 },
  'istanbul.webp': { width: 800, height: 500 },
};

export function buildPageMetadata(opts: {
  title: string;
  description: string;
  path?: string;
  /** A link preview picture of its own, from /img/. Without one the site's picture is used. */
  image?: string;
}): Metadata {
  if (!opts.path) {
    return {
      title: opts.title,
      description: opts.description,
      robots: {
        index: false,
        follow: false,
        nocache: true,
        googleBot: { index: false, follow: false, noimageindex: true },
      },
    };
  }
  const url = SITE.url + opts.path;
  const picture = opts.image
    ? { url: `${SITE.url}/img/${opts.image}`, ...PREVIEW_SIZES[opts.image], alt: opts.title }
    : { url: `${SITE.url}/img/og-image.jpg?v=10`, width: 1200, height: 1200, alt: opts.title };
  return {
    title: opts.title,
    description: opts.description,
    alternates: { canonical: url },
    openGraph: {
      type: 'website',
      locale: 'en_PK',
      siteName: SITE.name,
      title: opts.title,
      description: opts.description,
      url,
      images: [picture],
    },
    twitter: {
      card: 'summary_large_image',
      title: opts.title,
      description: opts.description,
      images: [picture.url],
    },
  };
}
