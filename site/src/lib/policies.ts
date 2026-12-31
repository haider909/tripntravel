// Privacy, terms and refunds. These describe how the website really works. Fees and time limits are
// not written here: the agency has to decide them before they can be promised.
export interface Policy {
  path: string;
  crumb: string;
  title: string;
  description: string;
  heading: string;
  intro: string;
  sections: ReadonlyArray<{ h: string; text?: string; list?: readonly string[] }>;
}

export const POLICY_UPDATED = '27 December 2026';
/** The same day, for the sitemap. */
export const POLICY_UPDATED_ISO = '2026-12-27';

export const PRIVACY: Policy = {
  path: '/privacy/',
  crumb: 'Privacy',
  title: 'Privacy Policy | TripnTravel',
  description: 'What TripnTravel keeps about you, why, who can see it and how to delete it.',
  heading: 'Privacy policy',
  intro: 'We keep only what we need to arrange your trip.',
  sections: [
    {
      h: 'What we keep',
      list: [
        'Your name, mobile number and email address',
        'Names of the people travelling, as written on their passport or CNIC',
        'Your requests, bookings and messages to us',
        'Documents and payment receipts you upload',
      ],
    },
    {
      h: 'Why we keep it',
      text: 'To quote and book your trip, check your payment, send your tickets and documents, and answer you. If you join the newsletter we also use your email for that, and every newsletter has a link to stop it.',
    },
    {
      h: 'Who sees it',
      text: 'Our staff. When we book your trip, we give the airline, hotel, embassy or transport company what it needs. We do not sell your details.',
    },
    {
      h: 'Services we use',
      list: [
        'Our website hosting company stores our database and your uploaded files. An older copy from before 20 December 2026 is kept with Supabase for a short time as a backup',
        'Google Flights prices are searched with your route, dates and number of travellers, without your name',
        'An email service sends your updates, and WhatsApp is used when you message us',
      ],
    },
    {
      h: 'On your device',
      text: 'The site keeps your sign-in, your light or dark choice and a half-filled booking form in your browser, so you do not have to start again.',
    },
    {
      h: 'See, change or delete your details',
      text: 'Open My account to change your details or delete your account. An account cannot be deleted while a payment is being checked or until a confirmed trip has ended. You can also ask us.',
    },
  ],
};

export const TERMS: Policy = {
  path: '/terms/',
  crumb: 'Terms',
  title: 'Terms of Service | TripnTravel',
  description: 'How booking with TripnTravel works: prices, payment, confirmation, documents and changes.',
  heading: 'Terms of service',
  intro: 'These are the rules for booking with us.',
  sections: [
    {
      h: 'Requests and prices',
      text: 'Sending a request does not book anything and costs nothing. Flight prices shown online change quickly, so we confirm the final price before you pay. For a package with a fixed price, the price shown at checkout is the price you pay.',
    },
    {
      h: 'Payment and confirmation',
      text: 'Your booking is confirmed only after we have checked your payment and the seats or rooms. We then send your ticket, visa or voucher.',
    },
    {
      h: 'Your details',
      text: 'Names must match the passport or CNIC exactly. Check your passport validity, visas and health rules before you travel. A mistake in the details you give us can mean extra fees or being refused travel.',
    },
    {
      h: 'Visas',
      text: 'We help you prepare and submit your application. The embassy or authority makes the decision, and we cannot promise a visa.',
    },
    {
      h: 'Airlines, hotels and other suppliers',
      text: 'Your flight, room or transport is provided by that company under its own rules. If it changes or cancels, we tell you and help you with the choices it offers.',
    },
    {
      h: 'Changes and refunds',
      text: 'See our refund policy.',
    },
  ],
};

export const REFUNDS: Policy = {
  path: '/refund-policy/',
  crumb: 'Refund policy',
  title: 'Refund and Cancellation Policy | TripnTravel',
  description: 'How to cancel or ask for a refund with TripnTravel, and what decides the amount.',
  heading: 'Refunds and cancellations',
  intro: 'Ask us for the rules of your fare or package before you pay.',
  sections: [
    {
      h: 'What decides your refund',
      text: 'The rules of the airline, hotel, embassy or tour company. Some fares and visa fees cannot be refunded at all, and many have a cancellation fee.',
    },
    {
      h: 'How to ask',
      list: [
        'Signed in: open My account, choose the booking and press “Request a refund”',
        'Or use the refund request page, or message us with your reference',
      ],
    },
    {
      h: 'What happens next',
      text: 'We check the rules with the supplier and tell you the amount before anything is returned. A refund goes back after the supplier has agreed to it.',
    },
    {
      h: 'If we cannot confirm your booking',
      text: 'If you have paid and we cannot get your seats or rooms, we offer you another choice or return your money.',
    },
  ],
};
