import { SITE } from './site';

export interface FaqItem {
  q: string;
  a: string;
  hasAccountLinks?: boolean;
}

/** Stands in the text below for the ways to pay that are saved, such as "bank transfer or Raast". */
export const WAYS = '{ways}';

export const FAQ_PAY: FaqItem = {
  q: 'Do I pay before I see the price?',
  a: 'No. You send a request, we confirm the price in My account or by email, and you pay only after you say yes.',
};

export const FAQ_HOW: FaqItem = {
  q: 'How do I pay?',
  a: 'By {ways}, using the details we send you with your quote. Sign in, then upload the receipt under My account.',
};

export const FAQ_CHANGE: FaqItem = {
  q: 'Can I change or cancel?',
  a: "Yes, within the airline's, hotel's or embassy's rules, which can include fees. Ask us for the rules before you pay.",
};

export const HOME_FAQS: FaqItem[] = [
  {
    q: 'What can I book with you?',
    a: 'Air tickets, hotels, Umrah and Hajj, visas, tours, travel insurance, transport, company travel and MICE. For individuals, families, groups and companies.',
  },
  FAQ_PAY,
  FAQ_HOW,
  {
    q: 'How do I know my booking is confirmed?',
    a: 'Once your payment is checked, your booking shows as confirmed in My account and we send your e-ticket, visa, hotel voucher or transport details.',
  },
  FAQ_CHANGE,
  {
    q: 'How do I check on my request?',
    a: '',
    hasAccountLinks: true,
  },
  {
    q: 'Can I talk to you in Urdu?',
    a: 'Yes. English or Urdu, on WhatsApp, by phone or at our office in PECHS.',
  },
];

export const BOOKING_STEPS = [
  {
    title: 'Send a request',
    text: 'Tell us what you need: flights, Umrah or Hajj, a visa, tour, hotel or transport, with your dates.',
  },
  {
    title: 'Get a confirmed price',
    text: 'We check availability and send the price to My account. Nothing is booked yet.',
  },
  {
    title: 'Pay and send the receipt',
    text: 'Pay by {ways} using the details we give you, then upload the receipt in My account.',
  },
  {
    title: 'Get your documents',
    text: 'We confirm and send your e-ticket, visa, hotel voucher or transport details.',
  },
] as const;

export const WHY_BOOK_CARDS = [
  {
    glyph: 'wallet',
    title: 'Ask first, pay later',
    text: 'A request costs nothing. You pay after you approve the quote.',
  },
  {
    glyph: 'chat',
    title: 'English or Urdu',
    hasUrdu: true,
    text: 'Call, WhatsApp, or come to the office.',
  },
  {
    glyph: 'pin',
    title: 'Walk-in office',
    text: 'Plot 68E, Block 2, PECHS, Kashmir Road, Karachi.',
  },
  {
    glyph: 'group',
    title: 'Groups of 10 or more',
    text: 'Umrah groups, students, delegations and company teams.',
  },
] as const;

export const SERVICE_CARDS = [
  {
    glyph: 'plane',
    title: 'Air tickets',
    text: 'Domestic and international fares, group fares, date changes, reissues and refunds. Airline fare rules apply.',
    href: '/air-tickets/',
    link: 'Air tickets from Karachi',
  },
  {
    glyph: 'mosque',
    title: 'Umrah & Hajj',
    text: 'Visa, flights, hotels near the Haram, transport and ziyarat, for individuals, families and groups.',
    href: '/umrah-packages/',
    link: 'Umrah & Hajj packages',
  },
  {
    glyph: 'passport',
    title: 'Visas',
    text: 'Requirements, document checklist, appointments and submission for tourist, business and visit visas. The embassy decides.',
    href: '/visa-services/',
    link: 'Visa services in Karachi',
  },
  {
    glyph: 'suitcase',
    title: 'Tours',
    text: 'Northern Pakistan, the Gulf, Central Asia, the Far East and Europe, planned around your days and budget.',
    href: '/tours/',
    link: 'Tour planning',
  },
  {
    glyph: 'hotel',
    title: 'Hotels',
    text: 'Hotels for holidays, business visits, delegations and events, including group room blocks.',
    href: '/hotels/',
    link: 'Book a hotel',
  },
  {
    glyph: 'shield',
    title: 'Travel insurance',
    text: 'Medical and Schengen-compliant cover where the trip or visa needs it.',
    href: '/insurance/',
    link: 'Get cover',
  },
  {
    glyph: 'bus',
    title: 'Transport',
    text: 'Airport transfers, intercity travel, private cars and group coaches.',
    href: '/transport/',
    link: 'Book transport',
  },
  {
    glyph: 'briefcase',
    title: 'MICE',
    text: 'Meetings, incentives, conferences and exhibitions, including international exhibition participation.',
    href: '/corporate-travel/',
    link: 'Company travel and events',
  },
] as const;

export const PAGE_META = {
  home: {
    path: '/',
    title: 'TripnTravel | Umrah, Hajj, Flights & Visas in Karachi',
    description:
      'Travel agency in PECHS, Karachi: Umrah, Hajj, air tickets, visas, hotels and tours. Pay after we confirm.',
  },
  tickets: {
    path: '/air-tickets/',
    crumb: 'Air tickets',
    image: 'banner-wing.webp',
    title: 'Air Tickets from Karachi | Travel Agency | TripnTravel',
    description:
      'Domestic and international air tickets from Karachi, plus group fares, date changes, reissues and refunds. Ask TripnTravel for a fare on WhatsApp.',
  },
  umrah: {
    path: '/umrah-packages/',
    crumb: 'Umrah & Hajj packages',
    image: 'makkah.webp',
    title: 'Umrah & Hajj Packages from Karachi | TripnTravel',
    description:
      'Umrah from Karachi with visa, flights, hotels near the Haram, transport and ziyarat. For individuals, families and groups. Ask for a quote.',
  },
  visas: {
    path: '/visa-services/',
    crumb: 'Visa services',
    image: 'travellers.webp',
    title: 'Visa Services in Karachi: Tourist & Business | TripnTravel',
    description:
      'Help with tourist, business and visit visas in Karachi: requirements, document checklist, appointments and submission. The embassy decides.',
  },
  tours: {
    path: '/tours/',
    crumb: 'Tours',
    image: 'istanbul.webp',
    title: 'Tour Packages from Karachi & Pakistan | TripnTravel',
    description:
      'Tour packages from Pakistan with prices and dates: Turkey, Malaysia, Thailand, Bali, Dubai and Baku. One country, or 2, 3 and 4 country tours.',
  },
  packages: {
    path: '/packages/',
    crumb: 'All packages',
    title: 'All Packages & Prices: Umrah, Tours, Visas | TripnTravel',
    description:
      'Every current TripnTravel package in one place: Umrah, tours and visas from Karachi, with prices and departure dates.',
  },
  featured: {
    path: '/featured/',
    crumb: 'Featured',
    title: 'Featured Packages: Umrah, Tours, Visas | TripnTravel',
    description:
      "This month's featured TripnTravel packages from Karachi: Umrah, tours and visas with prices and departure dates.",
  },
  corporate: {
    path: '/corporate-travel/',
    crumb: 'Company travel',
    title: 'Corporate Travel Agency in Karachi | TripnTravel',
    description:
      "One coordinator in Karachi for your staff's flights, hotels and visas, plus group travel, conferences and exhibitions. Ask for a proposal.",
  },
  about: {
    path: '/about/',
    crumb: 'About',
    title: 'About TripnTravel | Travel Agency in PECHS, Karachi',
    description:
      'TripnTravel.pk is a travel agency on Kashmir Road, PECHS, Karachi, open since 2024. Flights, hotels, visas, Umrah, tours and company travel.',
  },
  contact: {
    path: '/contact/',
    crumb: 'Contact',
    title: 'Contact TripnTravel | Kashmir Road, PECHS, Karachi',
    get description() {
      return `Visit TripnTravel at Plot 68E, Block 2 PECHS, Kashmir Road, Karachi, call ${SITE.callPhone} or WhatsApp ${SITE.phone}. Open Monday to Saturday, 10am to 9pm.`;
    },
  },
  book: {
    path: '/book/',
    crumb: 'Book flights',
    title: 'Book Flights from Karachi Online | TripnTravel',
    description:
      'Request a one-way or round-trip flight from Karachi in three steps. TripnTravel replies with the fare by email before anything is booked.',
  },
  buildPackage: {
    path: '/build-your-package/',
    crumb: 'Build your own package',
    title: 'Build Your Own Travel Package from Karachi | TripnTravel',
    description:
      'Put your own Umrah or holiday together: flight, hotel, transport, visa and extras. TripnTravel checks each part and sends one price before booking.',
  },
  request: {
    title: 'Book or send a request | TripnTravel',
    description: 'Book a package or send a travel request to TripnTravel.',
  },
  track: {
    title: 'Track your booking or request | TripnTravel',
    description: 'Check the status of your TripnTravel booking or request.',
  },
  newsletter: {
    title: 'Newsletter | TripnTravel',
    description: 'Confirm or cancel your TripnTravel newsletter subscription.',
  },
  ticket: {
    title: 'Your e-ticket | TripnTravel',
    description: 'Your TripnTravel e-ticket.',
  },
  notice: {
    title: 'Your TripnTravel update | TripnTravel',
    description: 'An update on your TripnTravel booking or request.',
  },
  refund: {
    title: 'Request a refund | TripnTravel',
    description: 'Ask for a refund on a TripnTravel booking.',
  },
  account: {
    title: 'My account | TripnTravel',
    description: 'Sign in to see your TripnTravel bookings.',
  },
  portal: {
    title: 'Staff portal | TripnTravel',
    description: 'For TripnTravel staff.',
  },
  notFound: {
    title: 'Page not found | TripnTravel',
    description: 'This page does not exist.',
  },
} as const;
