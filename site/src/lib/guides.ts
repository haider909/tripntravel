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
  { href: '/umrah-calendar/', label: 'Umrah group dates' },
  { href: '/guides/choose-an-umrah-package/', label: 'How to choose an Umrah package' },
  { href: '/guides/umrah-with-family/', label: 'Umrah with children and elders' },
  { href: '/guides/first-umrah-from-karachi/', label: 'Your first Umrah' },
  { href: '/guides/umrah-packing-list/', label: 'Umrah packing list' },
  { href: '/guides/ziyarat-makkah-madinah/', label: 'Ziyarat places' },
  { href: '/flights/karachi-to-jeddah/', label: 'Karachi to Jeddah flights' },
  { href: '/visa-services/saudi-arabia/', label: 'Saudi Arabia visa' },
  { href: '/hotels/', label: 'Hotels in Makkah and Madinah' },
  { href: '/transport/', label: 'Transport between the cities' },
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
      { href: '/insurance/', label: 'Travel insurance' },
      { href: '/transport/', label: 'Airport transfers' },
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
  {
    slug: 'choose-an-umrah-package',
    title: 'How to choose an Umrah package from Karachi',
    description: 'What to compare before you book an Umrah package: hotel distance, nights, rooms, transport, visa and what is left out.',
    intro: 'Two packages with the same number of days can be very different trips. Compare these points before the price.',
    sections: [
      {
        h: 'Hotel distance, in metres and on foot',
        text: 'You may walk to the Haram and back several times a day. Ask for the distance in metres, whether the road is flat, and whether there is a shuttle and until what hour it runs. A cheaper hotel far away can cost you prayers in the Haram, or taxi money every day.',
      },
      {
        h: 'Nights in each city',
        list: [
          'Count the nights, not the days: the first and last day are often spent travelling',
          'Ask how many nights are in Makkah and how many in Madinah',
          'Check which city you go to first, because it changes where you put on ihram',
        ],
      },
      {
        h: 'The room you are paying for',
        list: [
          'Sharing: a bed in a room with people from your group',
          'Quad, triple and double: four, three or two people to a room',
          'The lowest price in an advertisement is usually for sharing',
          'Families should ask for one room together, and get it in writing',
        ],
      },
      {
        h: 'What is inside the price',
        list: [
          'Visa',
          'Return flight, with the airline, the baggage and any change of plane',
          'Transfers from the airport, and between Makkah and Madinah',
          'Ziyarat in both cities',
          'Meals, if any',
        ],
      },
      {
        h: 'Questions to ask before you pay',
        list: [
          'Which hotels exactly, and can they be changed for others?',
          'Is there a group leader who travels with us?',
          'What happens to my money if the visa is refused or I have to cancel?',
          'When will I have the ticket, visa and hotel voucher in my hand?',
        ],
      },
      {
        h: 'Which one suits you',
        text: 'With parents or small children, put a near hotel and a direct flight first. On a first Umrah, a group with a leader takes away most of the worry. If you have been before and want your own dates, ask for a package made for you.',
      },
    ],
    more: { href: '/umrah-packages/', label: 'Compare our Umrah packages' },
    related: UMRAH_PAGES,
    updated: '2027-01-01',
    image: 'makkah.webp',
  },
  {
    slug: 'umrah-with-family',
    title: 'Umrah with children and elderly parents',
    description: 'How to plan Umrah with children or elderly parents from Karachi: hotel, flight, wheelchairs, safety and a slower plan.',
    intro: 'It takes a slower plan and a nearer hotel. The rest is small things done early.',
    sections: [
      {
        h: 'Choose the trip around the slowest person',
        list: [
          'A hotel close to the Haram, on a flat road and with a lift',
          'A direct flight if you can, and an arrival that is not in the middle of the night',
          'One extra night in Makkah, so nobody has to do Umrah tired from the journey',
          'Cooler months if someone cannot take the heat',
        ],
      },
      {
        h: 'With elderly parents',
        list: [
          'See their doctor before you book, and carry the prescription with the medicine',
          'Ask the airline for a wheelchair when you buy the ticket, not at the airport',
          'You may bring your own wheelchair to the Haram and use the entrances marked for wheelchairs',
          'Go for tawaf at a quieter hour and rest before sa’i: they do not have to be rushed',
          'Give each parent a card with the hotel name and your phone number',
        ],
      },
      {
        h: 'With children',
        list: [
          'Every child needs their own passport and visa, babies too',
          'Children may come to the Haram with their parents. Permits depend on age, so check the Nusuk app',
          'Put a bracelet or card on each child with their name and your phone number',
          'Leave the stroller at the hotel: the Hajj ministry asks visitors not to bring strollers into the Haram. A baby carrier is easier',
          'Carry snacks, water, a change of clothes and a small mat',
        ],
      },
      {
        h: 'If you get separated',
        text: 'Agree on one meeting point each time, such as a numbered gate, before you go in. Keep a photo of each person taken that day. Staff and security in the Haram help with lost children, so go to them straight away.',
      },
      {
        h: 'Share the work',
        text: 'Two adults can take turns: one does tawaf while the other sits with the children or parents. Nobody has to do everything together.',
      },
    ],
    more: { href: '/request/', label: 'Ask for a family package' },
    related: UMRAH_PAGES,
    updated: '2027-01-01',
    image: 'makkah.webp',
  },
  {
    slug: 'dubai-trip-from-karachi',
    title: 'Planning a Dubai trip from Karachi',
    description: 'Plan a Dubai trip from Karachi: visa first, the best months, where to stay, getting around and what to see in a short visit.',
    intro: 'A short flight and an easy city for a first trip abroad. Do things in this order.',
    sections: [
      {
        h: '1. The visa first',
        text: 'Pakistani passport holders need a UAE visa before they fly. Apply before you buy a ticket you cannot change. The name on the visa, ticket and passport must match letter by letter.',
      },
      {
        h: '2. Pick your months',
        list: [
          'November to March is the pleasant time to be outside, and the busiest',
          'June to September is very hot, with cheaper hotels and most things to do indoors',
          'In Ramadan the city is quieter in the day, and some opening hours change',
          'The weekend is Saturday and Sunday, and Friday afternoon is slower',
        ],
      },
      {
        h: '3. Choose the area, then the hotel',
        list: [
          'Deira and Bur Dubai: older, lower prices, many Pakistani restaurants, close to the airport',
          'Downtown: near the Burj Khalifa and Dubai Mall',
          'Dubai Marina: by the sea, further from the old city',
          'Look for a hotel within a short walk of a Metro station',
        ],
      },
      {
        h: '4. Getting around',
        list: [
          'One nol card works on the Metro, tram and buses',
          'The Metro and tram have cabins for women and children only',
          'Taxis are easy to find, and a car with a driver suits a larger family',
        ],
      },
      {
        h: 'A simple plan for four days',
        list: [
          'Day 1: arrive, rest, evening walk along the Creek and the old markets',
          'Day 2: Dubai Mall, the fountain and the Burj Khalifa',
          'Day 3: a morning at the beach, a desert safari in the afternoon',
          'Day 4: Abu Dhabi and the Sheikh Zayed Grand Mosque, or shopping before the flight',
        ],
      },
      {
        h: 'Keep in mind',
        list: [
          'Some medicines sold freely in Pakistan are controlled in the UAE: check yours and carry the prescription',
          'A visit visa does not allow work, and staying past its end brings a daily fine',
          'Book tickets for the Burj Khalifa before you go, because sunset times sell out',
        ],
      },
    ],
    more: { href: '/tours/', label: 'See Dubai and other tours' },
    related: [
      { href: '/flights/karachi-to-dubai/', label: 'Karachi to Dubai flights' },
      { href: '/flights/karachi-to-sharjah/', label: 'Karachi to Sharjah flights' },
      { href: '/visa-services/dubai/', label: 'Dubai visa' },
      { href: '/hotels/', label: 'Hotels' },
      { href: '/transport/', label: 'Cars and airport transfers' },
      { href: '/insurance/', label: 'Travel insurance' },
      { href: '/guides/first-international-flight/', label: 'First time flying abroad' },
    ],
    updated: '2027-01-01',
    image: 'travellers.webp',
  },
  {
    slug: 'group-tour-or-family-trip',
    title: 'Group tour or private family trip: which one?',
    description: 'The difference between a group tour and a private family trip from Pakistan: price, dates, pace, food and who each one suits.',
    intro: 'Both can be good. It depends on who is travelling and how you like your days.',
    sections: [
      {
        h: 'A group tour',
        list: [
          'Fixed dates and a fixed plan, with flights, hotels and sightseeing in one price',
          'Usually costs less per person, because the bus and guide are shared',
          'Someone else deals with timings, tickets and directions',
          'You move at the pace of the group, with early mornings',
        ],
      },
      {
        h: 'A private trip',
        list: [
          'Your own dates, hotels and speed',
          'You can add a rest day, or drop a place the children will not enjoy',
          'Costs more per person for two people. The gap gets smaller for a larger family',
          'You make more of the choices, so start planning earlier',
        ],
      },
      {
        h: 'Take the group tour if',
        list: [
          'It is your first trip abroad, or you travel alone',
          'You want several countries in one trip',
          'You want to know the full cost before you leave',
        ],
      },
      {
        h: 'Take the private trip if',
        list: [
          'You have small children or parents who tire quickly',
          'It is a honeymoon or an anniversary',
          'Your dates are fixed by school or work',
        ],
      },
      {
        h: 'What to ask before you book either',
        list: [
          'Are the visas in the price, and who prepares the papers?',
          'Which meals are included, and is the food halal?',
          'How many people are in the group?',
          'What do children pay?',
          'What is not included: tips, entry tickets, tourist taxes?',
        ],
      },
      {
        h: 'Something in between',
        text: 'You can also take a ready package and change it: the same plan on your dates, with a better hotel or fewer cities. Tell us what to change and we send you a new price.',
      },
    ],
    more: { href: '/tours/', label: 'See tour packages' },
    related: [
      { href: '/build-your-package/', label: 'Build your own package' },
      { href: '/guides/dubai-trip-from-karachi/', label: 'Planning a Dubai trip' },
      { href: '/guides/prepare-a-visa-file/', label: 'How to prepare a visa file' },
      { href: '/hotels/', label: 'Hotels' },
      { href: '/transport/', label: 'Transport' },
      { href: '/insurance/', label: 'Travel insurance' },
      { href: '/contact/', label: 'Visit our office' },
    ],
    updated: '2027-01-01',
    image: 'travellers.webp',
  },
];

export const guidePath = (g: Guide) => `/guides/${g.slug}/`;
