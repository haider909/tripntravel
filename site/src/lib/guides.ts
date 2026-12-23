// Short travel guides. General advice only: no fees, dates or rules that change often are stated as
// fact, and readers are pointed to the staff for the current ones.
export interface Guide {
  slug: string;
  title: string;
  description: string;
  intro: string;
  sections: ReadonlyArray<{ h: string; text?: string; list?: readonly string[] }>;
  more: { href: string; label: string };
  /** Other pages on this site that help with the same trip. */
  related: ReadonlyArray<{ href: string; label: string }>;
  /** The day the words were last changed, shown to readers and to Google. Change it with the text. */
  updated: string;
  /** Link preview picture, from /img/. */
  image: string;
}

const UMRAH_PAGES = [
  { href: '/guides/first-umrah-from-karachi/', label: 'Your first Umrah' },
  { href: '/guides/umrah-packing-list/', label: 'Umrah packing list' },
  { href: '/guides/ziyarat-makkah-madinah/', label: 'Ziyarat places' },
  { href: '/flights/karachi-to-jeddah/', label: 'Karachi to Jeddah flights' },
  { href: '/visa-services/saudi-arabia/', label: 'Saudi Arabia visa' },
] as const;

export const GUIDES: readonly Guide[] = [
  {
    slug: 'first-umrah-from-karachi',
    title: 'Your first Umrah from Karachi: what to do and when',
    description: 'A simple checklist for a first Umrah from Karachi: papers, health, packing and the journey.',
    intro: 'A simple order to get ready in, so nothing is left to the last week.',
    sections: [
      {
        h: 'Two to three months before',
        list: [
          'Check that every passport is valid for at least six months after you return',
          'Decide your dates and how many days in Makkah and Madinah',
          'Compare packages by hotel distance from the Haram, not only by price',
          'Ask which vaccinations are required this season',
        ],
      },
      {
        h: 'A few weeks before',
        list: [
          'Send your passport copies and photos for the visa',
          'Get your vaccinations and keep the card with your passport',
          'Learn the steps of Umrah, or ask someone who has been',
          'See your doctor if you take regular medicine, and carry enough of it',
        ],
      },
      {
        h: 'What to pack',
        list: [
          'Ihram for men, and an extra set',
          'Comfortable sandals you have already worn',
          'A small bag for your phone, money and papers',
          'Printed copies of your passport, visa, ticket and hotel booking',
          'Unscented soap and toiletries for the days you are in ihram',
        ],
      },
      {
        h: 'On the journey',
        text: 'If you fly direct to Jeddah, many pilgrims put on ihram at Karachi airport because the miqat is passed in the air. Keep your medicine and papers in your hand bag, and drink plenty of water.',
      },
    ],
    more: { href: '/umrah-packages/', label: 'See Umrah packages' },
    related: UMRAH_PAGES,
    updated: '2026-12-17',
    image: 'makkah.webp',
  },
  {
    slug: 'prepare-a-visa-file',
    title: 'How to prepare a visa file that is easy to approve',
    description: 'The common mistakes in visa applications from Pakistan, and how to avoid them.',
    intro: 'The embassy decides, but a clean and complete file helps your case.',
    sections: [
      {
        h: 'Start with your passport',
        text: 'It should be valid for at least six months, have blank pages and be undamaged. Bring your old passports too, because they show where you have travelled.',
      },
      {
        h: 'Make everything match',
        list: [
          'The spelling of your name on every document',
          'Your travel dates on the form, ticket booking and hotel booking',
          'Your job title and salary on the job letter and bank statement',
        ],
      },
      {
        h: 'Show your money honestly',
        text: 'A bank statement with steady activity is stronger than a large amount that arrived last week. Never use a statement or letter that is not real: it can mean a long ban.',
      },
      {
        h: 'Show why you will come back',
        list: ['A job or business here', 'Family here', 'Property or studies', 'A return ticket booking'],
      },
      {
        h: 'Apply early',
        text: 'Appointments can fill up weeks ahead. Do not buy a ticket you cannot change before the visa is in your hand.',
      },
    ],
    more: { href: '/visa-services/', label: 'Get help with a visa' },
    related: [
      { href: '/visa-services/dubai/', label: 'Dubai visa' },
      { href: '/visa-services/turkey/', label: 'Turkey visa' },
      { href: '/visa-services/uk/', label: 'UK visa' },
      { href: '/visa-services/schengen/', label: 'Schengen visa' },
    ],
    updated: '2026-12-17',
    image: 'travellers.webp',
  },
  {
    slug: 'first-international-flight',
    title: 'Flying abroad for the first time from Karachi',
    description: 'What to carry, when to reach the airport and what happens there, for first-time flyers.',
    intro: 'What happens at the airport, in order.',
    sections: [
      {
        h: 'The day before',
        list: [
          'Check the flight time and terminal again',
          'Weigh your bags against the allowance on your ticket',
          'Put your passport, visa, ticket and some cash together',
          'Move liquids, knives and scissors out of your hand bag',
        ],
      },
      {
        h: 'At the airport',
        list: [
          'Reach at least three hours before an international flight',
          'Check in at your airline counter and drop your bags',
          'Pass immigration with your passport and visa',
          'Pass the security check, then wait at your gate',
        ],
      },
      {
        h: 'When you land',
        text: 'Fill in any arrival form, show your passport and visa, collect your bags and keep your return ticket and hotel address ready in case you are asked.',
      },
    ],
    more: { href: '/book/', label: 'Search flights' },
    related: [
      { href: '/flights/karachi-to-dubai/', label: 'Karachi to Dubai flights' },
      { href: '/flights/karachi-to-istanbul/', label: 'Karachi to Istanbul flights' },
      { href: '/guides/prepare-a-visa-file/', label: 'How to prepare a visa file' },
      { href: '/tours/', label: 'Tours' },
    ],
    updated: '2026-12-17',
    image: 'banner-wing.webp',
  },
  {
    slug: 'umrah-packing-list',
    title: 'Umrah packing list from Karachi',
    description: 'What to pack for Umrah from Karachi: ihram, clothes, papers, medicine and the small things people forget.',
    intro: 'Pack light. You will walk a lot, and the hotels have shops nearby for anything you forget.',
    sections: [
      {
        h: 'For ihram',
        list: [
          'Two sets of ihram for men, so one can be washed',
          'An ihram belt with a pocket for money and papers',
          'Unscented soap, shampoo and toiletries, because scent is not allowed in ihram',
          'Comfortable sandals you have already worn',
        ],
      },
      {
        h: 'Clothes',
        list: [
          'Loose, light clothes for the day',
          'A shawl or light jacket, since winter nights and the air-conditioned Haram can be cool',
          'Modest clothes and abayas for women, in breathable cloth',
          'Socks for the cool marble floors',
        ],
      },
      {
        h: 'Papers and money',
        list: [
          'Passport, visa, tickets and hotel booking, with printed copies kept apart',
          'Your vaccination card when it is required',
          'Some Saudi riyals in cash, and a card that works abroad',
          'Your group leader’s and hotel’s phone numbers on paper',
        ],
      },
      {
        h: 'Health and small things',
        list: [
          'Your regular medicine, with the prescription, in your hand bag',
          'Painkillers, plasters and something for blisters',
          'A small bag to carry your shoes inside the Haram',
          'A pocket prayer book, a power bank and a plug adapter',
          'A refillable water bottle',
        ],
      },
      {
        h: 'Coming back with Zamzam',
        text: 'Airlines have their own rules for Zamzam water, usually in sealed bottles bought at the airport rather than in your suitcase. Ask us what your airline allows before you fly.',
      },
    ],
    more: { href: '/umrah-packages/', label: 'See Umrah packages' },
    related: UMRAH_PAGES,
    updated: '2026-12-17',
    image: 'makkah.webp',
  },
  {
    slug: 'ziyarat-makkah-madinah',
    title: 'Ziyarat in Makkah and Madinah: places to visit',
    description: 'The places pilgrims usually visit in Makkah and Madinah after Umrah, and how ziyarat tours work.',
    intro: 'Ziyarat is not part of the rites of Umrah, but most pilgrims visit these places once their Umrah is done.',
    sections: [
      {
        h: 'In Makkah',
        list: [
          'Jabal al-Nour and the Cave of Hira, where the first revelation came',
          'Jabal Thawr, where the Prophet ﷺ sheltered on the journey to Madinah',
          'Mina, Muzdalifah and Arafat, the places of Hajj, with Jabal al-Rahmah',
          'Masjid Aisha at Taneem, where many put on ihram for another Umrah',
          'Jannat al-Mualla, the old graveyard of Makkah',
        ],
      },
      {
        h: 'In Madinah',
        list: [
          'Masjid Quba, the first mosque built in Islam',
          'Masjid al-Qiblatain, where the qibla was changed',
          'Mount Uhud and the graves of the martyrs of Uhud',
          'The Seven Mosques near the site of the Battle of the Trench',
          'Jannat al-Baqi, next to the Prophet’s Mosque',
        ],
      },
      {
        h: 'How ziyarat tours work',
        text: 'Most groups make one ziyarat trip in each city, by bus or car with a guide, taking a few hours. The places open to visitors and their times can change, so ask your group leader the day before.',
      },
      {
        h: 'Riyad ul Jannah',
        text: 'Praying in the Rawdah inside the Prophet’s Mosque currently needs a time slot booked in the Nusuk app. Book it as soon as your dates in Madinah are fixed.',
      },
    ],
    more: { href: '/umrah-packages/', label: 'See Umrah packages with ziyarat' },
    related: UMRAH_PAGES,
    updated: '2026-12-17',
    image: 'makkah.webp',
  },
];

export const guidePath = (g: Guide) => `/guides/${g.slug}/`;
