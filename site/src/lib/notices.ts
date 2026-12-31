// Customer notification events. Used by the /notice/ landing page that every email links to.
// The email text itself is built in database/customer-alerts.sql.

export type NoticeTone = 'good' | 'info' | 'alert';
export type NoticeCta = 'account' | 'track' | 'refund';

export interface NoticeInfo {
  tone: NoticeTone;
  icon: 'check' | 'tag' | 'card' | 'plane' | 'refund' | 'alert' | 'bell';
  eyebrow: string;
  title: string;
  text: string;
  steps: string[];
  cta: NoticeCta;
}

export const NOTICES: Record<string, NoticeInfo> = {
  received: {
    tone: 'good',
    icon: 'check',
    eyebrow: 'Request received',
    title: 'We have your request',
    text: 'Thank you. Our team in Karachi is checking availability and will come back to you with the details.',
    steps: [
      'We check dates, availability and the best price.',
      'You get a message from us with the options.',
      'You choose one and pay. Nothing is charged before that.',
    ],
    cta: 'account',
  },
  order_placed: {
    tone: 'good',
    icon: 'check',
    eyebrow: 'Order received',
    title: 'We have your order',
    text: 'Thank you. Open My account to see how to pay.',
    steps: [
      'Open My account and read the payment details.',
      'Pay, then upload your receipt.',
      'We check the payment and confirm your booking.',
    ],
    cta: 'account',
  },
  price_ready: {
    tone: 'info',
    icon: 'tag',
    eyebrow: 'Action needed',
    title: 'Your price is ready',
    text: 'We have added the options for your booking. Open My account to compare them and choose the one you want.',
    steps: [
      'Open My account and read the options.',
      'Choose one. The price is fixed once you choose.',
      'Pay and upload your receipt.',
    ],
    cta: 'account',
  },
  payment_received: {
    tone: 'info',
    icon: 'card',
    eyebrow: 'Payment receipt received',
    title: 'We are checking your payment',
    text: 'Your receipt is with our team. We will confirm your booking as soon as the payment is checked.',
    steps: [
      'We match your receipt with our bank account.',
      'You get a confirmation message.',
      'Your e-ticket or documents appear in My account.',
    ],
    cta: 'account',
  },
  payment_problem: {
    tone: 'alert',
    icon: 'card',
    eyebrow: 'Action needed',
    title: 'We could not confirm your payment',
    text: 'The reason is on your booking in My account.',
    steps: [
      'Open My account and read the reason.',
      'Check the payment in your bank app.',
      'Upload a new receipt on the booking.',
    ],
    cta: 'account',
  },
  confirmed: {
    tone: 'good',
    icon: 'check',
    eyebrow: 'Booking confirmed',
    title: 'Your booking is confirmed',
    text: 'Everything is booked. Your e-ticket or documents are ready to download in My account.',
    steps: [
      'Sign in to My account and download your documents.',
      'Check names and dates once more.',
      'Message us if anything needs fixing before you travel.',
    ],
    cta: 'account',
  },
  cancelled: {
    tone: 'alert',
    icon: 'alert',
    eyebrow: 'Booking cancelled',
    title: 'Your booking was cancelled',
    text: 'This booking is now cancelled. If you did not expect this, please message us right away.',
    steps: [
      'Check My account for the details.',
      'If you paid, you can ask for a refund.',
      'Talk to us if you want to book again.',
    ],
    cta: 'account',
  },
  refund_received: {
    tone: 'info',
    icon: 'refund',
    eyebrow: 'Refund request received',
    title: 'We have your refund request',
    text: 'Our team will review it and contact you before anything is returned. Refunds depend on airline, hotel or visa rules and can include fees.',
    steps: [
      'We check the booking and the rules that apply.',
      'We tell you the refundable amount.',
      'Once you agree, we return it by bank transfer.',
    ],
    cta: 'track',
  },
  refund_done: {
    tone: 'good',
    icon: 'refund',
    eyebrow: 'Refund update',
    title: 'Your refund has been processed',
    text: 'We have sent your refund. Bank transfers usually show up within a few working days.',
    steps: [
      'Check your bank account in the next few working days.',
      'Keep this email for your records.',
      'Contact us if the money has not arrived after 5 working days.',
    ],
    cta: 'track',
  },
  refund_declined: {
    tone: 'alert',
    icon: 'refund',
    eyebrow: 'Refund update',
    title: 'About your refund request',
    text: 'We could not approve this refund request as sent. Message us and we will explain and look at other options.',
    steps: [
      'Message us on WhatsApp or call.',
      'We explain the airline, hotel or visa rule that applies.',
      'We look for other options, such as a date change.',
    ],
    cta: 'track',
  },
  flight_delayed: {
    tone: 'alert',
    icon: 'alert',
    eyebrow: 'Flight update',
    title: 'Your flight is delayed',
    text: 'There is a delay on your flight. The new details are in My account.',
    steps: [
      'Open My account to see the new time.',
      'Plan your trip to the airport around it.',
      'Message us if you need to change anything.',
    ],
    cta: 'account',
  },
  flight_cancelled: {
    tone: 'alert',
    icon: 'alert',
    eyebrow: 'Flight update',
    title: 'Your flight was cancelled',
    text: 'The airline cancelled your flight. We are here to help you rebook or claim a refund.',
    steps: [
      'Open My account for the details.',
      'Message us and we rebook you or arrange a refund.',
      'Do not go to the airport until you hear from us.',
    ],
    cta: 'account',
  },
  flight_changed: {
    tone: 'alert',
    icon: 'alert',
    eyebrow: 'Flight update',
    title: 'Your flight schedule changed',
    text: 'The airline changed your flight schedule. The new details are in My account.',
    steps: [
      'Open My account to see what changed.',
      'Check the new times work for you.',
      'Message us if they do not and we will look at options.',
    ],
    cta: 'account',
  },
};

export const FALLBACK_NOTICE: NoticeInfo = {
  tone: 'info',
  icon: 'bell',
  eyebrow: 'Update',
  title: 'There is an update on your booking',
  text: 'Open My account to see the latest on your booking or request.',
  steps: [],
  cta: 'account',
};

export const FLIGHT_NOTICE_KINDS = [
  { value: 'flight_delayed', label: 'Flight delayed' },
  { value: 'flight_cancelled', label: 'Flight cancelled' },
  { value: 'flight_changed', label: 'Schedule changed' },
] as const;
