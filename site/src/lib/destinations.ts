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
  /** The visa page for this destination, when there is one. */
  visa?: string;
}

export const FLIGHT_ROUTES: readonly FlightRoute[] = [
  {
    slug: 'karachi-to-jeddah',
    visa: 'saudi-arabia',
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
    visa: 'dubai',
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
    visa: 'turkey',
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
  {
    slug: 'karachi-to-madinah',
    visa: 'saudi-arabia',
    city: 'Madinah',
    place: 'Madinah (MED)',
    time: 'about 4 hours direct',
    intro: 'Fly straight to Madinah to start your Umrah journey with the Prophet’s Mosque, then go on to Makkah by road or train.',
    tips: [
      'Flying to Madinah first means you put on ihram later, at the miqat on the way to Makkah',
      'Many families fly into Madinah and back from Jeddah, so ask for an open-jaw ticket',
      'You need the right visa before you fly',
      'Umrah season and Ramadan seats sell early',
    ],
  },
  {
    slug: 'karachi-to-riyadh',
    visa: 'saudi-arabia',
    city: 'Riyadh',
    place: 'Riyadh (RUH)',
    time: 'about 3 hours direct',
    intro: 'For work, family visits and business in the Saudi capital.',
    tips: [
      'Check your visa or iqama is valid for your travel dates',
      'Workers should check the baggage allowance before buying a low-cost fare',
      'Fares rise around Eid and the summer holidays',
      'Your passport should be valid for at least six months',
    ],
  },
  {
    slug: 'karachi-to-sharjah',
    visa: 'dubai',
    city: 'Sharjah',
    place: 'Sharjah (SHJ)',
    time: 'about 2 hours',
    intro: 'Often a cheaper way into the UAE, close to Dubai by road.',
    tips: [
      'Compare with Dubai fares on the same date',
      'Check your UAE visa before you buy the ticket',
      'Low-cost fares may not include checked bags',
      'Ask us about a car from Sharjah airport to Dubai',
    ],
  },
  {
    slug: 'karachi-to-kuala-lumpur',
    visa: 'malaysia',
    city: 'Kuala Lumpur',
    place: 'Kuala Lumpur (KUL)',
    time: 'about 5 and a half hours without a change, longer with one',
    intro: 'For holidays, studies and business in Malaysia, often combined with Thailand, Singapore or Bali.',
    tips: [
      'Get your Malaysia visa before you buy a ticket you cannot change',
      'With a change of plane, check whether you need a transit visa',
      'Fill in the Malaysia Digital Arrival Card online before you land',
      'We can add hotels and tours to your ticket',
    ],
  },
  {
    slug: 'karachi-to-baku',
    visa: 'azerbaijan',
    city: 'Baku',
    place: 'Baku (GYD)',
    time: 'usually with one change on the way, so the total time depends on the connection',
    intro: 'A short-break favourite, often combined with Dubai or Türkiye.',
    tips: [
      'Get your Azerbaijan e-visa before you fly and carry a printed copy',
      'With a change of plane, check whether you need a transit visa',
      'Winters in Baku are cold and windy, so pack for it',
      'Ask about our Baku combination packages',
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
  {
    slug: 'malaysia',
    country: 'Malaysia',
    title: 'Malaysia visa from Karachi',
    intro: 'Help with Malaysia tourist and visit visas, often applied for online as an eVisa.',
    documents: [...BASIC_DOCUMENTS, 'Bank statement', 'Return ticket booking', 'Hotel booking'],
    tips: [
      'Fill in the Malaysia Digital Arrival Card online before you land',
      'Apply before you buy a ticket you cannot change',
      'We can combine Malaysia with Thailand, Singapore or Bali',
    ],
  },
  {
    slug: 'thailand',
    country: 'Thailand',
    title: 'Thailand visa from Karachi',
    intro: 'Help with Thailand tourist visas, applied for online through Thailand’s e-Visa system.',
    documents: [...BASIC_DOCUMENTS, 'Bank statement', 'Return ticket booking', 'Hotel booking'],
    tips: [
      'Fill in the Thailand Digital Arrival Card online before you land',
      'The names and dates on every document should match',
      'We can combine Thailand with Malaysia, Singapore or Bali',
    ],
  },
  {
    slug: 'azerbaijan',
    country: 'Azerbaijan',
    title: 'Azerbaijan visa from Karachi',
    intro: 'Help with Azerbaijan tourist visas, usually issued online as an e-visa.',
    documents: [...BASIC_DOCUMENTS, 'Travel dates', 'Hotel booking'],
    tips: [
      'Print your e-visa and carry it with your passport',
      'Check the dates on the e-visa match your trip',
      'We can combine Baku with Dubai or Türkiye',
    ],
  },
];

/** The most asked-for countries in the "Visas" menu, kept short. The rest are on the visa page. */
export const VISA_MENU: ReadonlyArray<readonly [string, string]> = [
  ['Saudi Arabia', '/visa-services/saudi-arabia/'],
  ['UAE (Dubai)', '/visa-services/dubai/'],
  ['Turkey', '/visa-services/turkey/'],
  ['Schengen (Europe)', '/visa-services/schengen/'],
  ['United Kingdom', '/visa-services/uk/'],
  ['Malaysia', '/visa-services/malaysia/'],
  ['Thailand', '/visa-services/thailand/'],
  ['Azerbaijan', '/visa-services/azerbaijan/'],
  ['All visas and fees →', '/visa-services/'],
];

/** Words in a visa package's name or place that point to one of the visa pages. */
const VISA_WORDS: Record<string, RegExp> = {
  dubai: /\b(dubai|uae|emirates)\b/i,
  'saudi-arabia': /\b(saudi|umrah)\b/i,
  turkey: /\b(turkey|türkiye|turkiye)\b/i,
  uk: /\b(uk|united kingdom)\b/i,
  schengen: /\bschengen\b/i,
  malaysia: /\bmalaysia\b/i,
  thailand: /\bthailand\b/i,
  azerbaijan: /\b(azerbaijan|baku)\b/i,
};

/** The visa pages for the countries named in a package. */
export const visaPagesIn = (text: string) => VISA_COUNTRIES.filter((v) => VISA_WORDS[v.slug]?.test(text));

/** The papers for these countries together, or the usual ones when a country has no page. */
export const papersFor = (countries: readonly VisaCountry[]) => {
  const lines = [...new Set([...BASIC_DOCUMENTS, ...countries.flatMap((v) => v.documents)])];
  // "Hotel booking" says nothing new beside "Hotel booking and return ticket".
  return lines.filter((line) => !lines.some((other) => other !== line && other.toLowerCase().includes(line.toLowerCase())));
};

export const routePath = (r: FlightRoute) => `/flights/${r.slug}/`;
export const visaPath = (v: VisaCountry) => `/visa-services/${v.slug}/`;
export const visaFor = (r: FlightRoute) => VISA_COUNTRIES.find((v) => v.slug === r.visa);
export const routesFor = (v: VisaCountry) => FLIGHT_ROUTES.filter((r) => r.visa === v.slug);
