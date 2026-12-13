import { requestLink } from './site';

// Search landing pages: popular flight routes from Karachi, and visa help by country.
// Flight times are approximate for a direct flight. No fares, fees or processing times are written
// here because they change: the live search and the staff give the current ones.

export interface FlightRoute {
  slug: string;
  city: string;
  place: string;
  time: string;
  intro: string;
  tips: readonly string[];
}

export const FLIGHT_ROUTES: readonly FlightRoute[] = [
  {
    slug: 'karachi-to-jeddah',
    city: 'Jeddah',
    place: 'Jeddah (JED)',
    time: 'about 4 and a half hours',
    intro: 'The usual way to Makkah for Umrah. Jeddah airport is the gateway for pilgrims from Karachi.',
    tips: [
      'For Umrah you need the right visa before you fly',
      'Pilgrims flying direct often put on ihram before boarding in Karachi',
      'Ask us about baggage for Zamzam water on the way back',
      'Umrah season and Ramadan seats sell early',
    ],
  },
  {
    slug: 'karachi-to-dubai',
    city: 'Dubai',
    place: 'Dubai (DXB)',
    time: 'about 2 hours',
    intro: 'One of the busiest routes from Karachi, for work, family visits and holidays.',
    tips: [
      'Check your UAE visa before you buy the ticket',
      'Your passport should be valid for at least six months',
      'Sharjah can be a cheaper way into the UAE, so compare both',
      'Baggage allowance differs a lot between low-cost and full fares',
    ],
  },
  {
    slug: 'karachi-to-lahore',
    city: 'Lahore',
    place: 'Lahore (LHE)',
    time: 'about 1 hour 45 minutes',
    intro: 'Several flights run between Karachi and Lahore every day, so you can pick the time that suits you.',
    tips: [
      'Carry your original CNIC, or a B-Form for children',
      'Early morning and late evening flights suit day trips',
      'Fares rise close to Eid, so book ahead',
      'Winter fog in Lahore can delay flights',
    ],
  },
  {
    slug: 'karachi-to-islamabad',
    city: 'Islamabad',
    place: 'Islamabad (ISB)',
    time: 'about 2 hours',
    intro: 'Daily flights to the capital, and the starting point for trips to the northern areas.',
    tips: [
      'Carry your original CNIC, or a B-Form for children',
      'Islamabad airport is a fair drive from the city, so allow time',
      'Going north? We can arrange cars and hotels with your ticket',
      'Fares rise close to Eid and summer holidays',
    ],
  },
  {
    slug: 'karachi-to-istanbul',
    city: 'Istanbul',
    place: 'Istanbul (IST)',
    time: 'about 6 hours direct, longer with a change',
    intro: 'A favourite for holidays, with direct flights and cheaper ones that change planes on the way.',
    tips: [
      'Check the visa rules for Türkiye before you buy',
      'With a change of plane, check whether you need a transit visa',
      'Istanbul has two airports, so note which one your ticket uses',
      'We can add hotels and tours to your ticket',
    ],
  },
  {
    slug: 'karachi-to-doha',
    city: 'Doha',
    place: 'Doha (DOH)',
    time: 'about 2 and a half hours',
    intro: 'Fly to Qatar for work or family, or connect through Doha to Europe and America.',
    tips: [
      'Check the Qatar visa rules before you buy',
      'For onward flights, keep both on one ticket so your bags go through',
      'Check the layover time if you are connecting',
      'Your passport should be valid for at least six months',
    ],
  },
];

export interface VisaCountry {
  slug: string;
  country: string;
  title: string;
  intro: string;
  documents: readonly string[];
  tips: readonly string[];
}

const BASIC_DOCUMENTS = [
  'Passport valid for at least six months, with blank pages',
  'Recent passport-size photographs with a white background',
  'Copy of your CNIC',
];

export const VISA_COUNTRIES: readonly VisaCountry[] = [
  {
    slug: 'dubai',
    country: 'UAE (Dubai)',
    title: 'Dubai visa from Karachi',
    intro: 'Help with UAE visit and tourist visas for Dubai and the other emirates.',
    documents: [...BASIC_DOCUMENTS, 'Travel dates', 'Return ticket and hotel booking when asked for'],
    tips: [
      'A visit visa does not allow you to work',
      'Overstaying leads to daily fines',
      'Apply before you buy a ticket you cannot change',
    ],
  },
  {
    slug: 'saudi-arabia',
    country: 'Saudi Arabia',
    title: 'Saudi visa from Karachi',
    intro: 'Help with Umrah and visit visas for Saudi Arabia.',
    documents: [...BASIC_DOCUMENTS, 'Vaccination card when required', 'Travel dates'],
    tips: [
      'Hajj has its own visa and rules, separate from Umrah',
      'Health rules change, so ask us what applies on your dates',
      'We can arrange flights, hotels and transport with your visa',
    ],
  },
  {
    slug: 'turkey',
    country: 'Türkiye',
    title: 'Turkey visa from Karachi',
    intro: 'Help preparing your tourist or business visa application for Türkiye.',
    documents: [...BASIC_DOCUMENTS, 'Bank statement', 'Job letter or business documents', 'Hotel booking and return ticket'],
    tips: [
      'Make sure your bank statement is recent and stamped',
      'The names and dates on every document should match',
      'Apply well before your travel date',
    ],
  },
  {
    slug: 'uk',
    country: 'United Kingdom',
    title: 'UK visit visa from Karachi',
    intro: 'Help preparing a UK standard visitor visa application.',
    documents: [...BASIC_DOCUMENTS, 'Bank statements', 'Job letter or business and tax documents', 'Invitation letter if you are visiting family'],
    tips: [
      'You apply online and give fingerprints at a visa centre',
      'Show why you will return to Pakistan',
      'A refusal must be declared in later applications',
    ],
  },
  {
    slug: 'schengen',
    country: 'Schengen countries',
    title: 'Schengen visa from Karachi',
    intro: 'Help preparing a short-stay visa application for the Schengen countries of Europe.',
    documents: [...BASIC_DOCUMENTS, 'Travel insurance that meets Schengen rules', 'Bank statements', 'Job letter or business documents', 'Hotel bookings and a day-by-day plan'],
    tips: [
      'Apply to the country where you will spend the most nights',
      'Appointments fill up weeks ahead',
      'We can arrange the insurance the application asks for',
    ],
  },
];

const visaRequest = (country: string) => requestLink(`${country} visa. Visa type and travel date`);

/** Countries in the "Visas" menu: those with their own page, and those with a visa package on sale. */
export const VISA_MENU: ReadonlyArray<readonly [string, string]> = [
  ['Azerbaijan', visaRequest('Azerbaijan')],
  ['Cambodia', visaRequest('Cambodia')],
  ['Indonesia (Bali)', visaRequest('Indonesia')],
  ['Malaysia', visaRequest('Malaysia')],
  ['Philippines', visaRequest('Philippines')],
  ['Saudi Arabia', '/visa-services/saudi-arabia/'],
  ['Schengen (Europe)', '/visa-services/schengen/'],
  ['Singapore', visaRequest('Singapore')],
  ['South Korea', visaRequest('South Korea')],
  ['Sri Lanka', visaRequest('Sri Lanka')],
  ['Thailand', visaRequest('Thailand')],
  ['Turkey', '/visa-services/turkey/'],
  ['UAE (Dubai)', '/visa-services/dubai/'],
  ['United Kingdom', '/visa-services/uk/'],
  ['Uzbekistan', visaRequest('Uzbekistan')],
  ['All visas and fees', '/visa-services/'],
];

export const routePath = (r: FlightRoute) => `/flights/${r.slug}/`;
export const visaPath = (v: VisaCountry) => `/visa-services/${v.slug}/`;
