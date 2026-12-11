// Short travel guides. General advice only: no fees, dates or rules that change often are stated as
// fact, and readers are pointed to the staff for the current ones.
export interface Guide {
  slug: string;
  title: string;
  description: string;
  intro: string;
  sections: ReadonlyArray<{ h: string; text?: string; list?: readonly string[] }>;
  more: { href: string; label: string };
}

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
  },
];

export const guidePath = (g: Guide) => `/guides/${g.slug}/`;
