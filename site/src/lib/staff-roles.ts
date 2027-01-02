/**
 * What each staff role may do. The server refuses everything else and the portal hides it, both from this one list.
 * Owners may do everything. Everyone on the staff has Today, Tasks, Chat and Profile.
 */

export type Right =
  /** Read bookings and requests. */
  | 'seeBookings'
  /** Work on bookings and requests: prices, updates, tickets, customer papers. */
  | 'bookings'
  /** Say that money arrived or did not arrive, and finish refunds. */
  | 'payments'
  /** Cancel a booking or a sale. */
  | 'cancel'
  /** Make receipts and see their own. */
  | 'makeReceipts'
  /** See every receipt and add later payments. */
  | 'receipts'
  | 'packages'
  | 'reviews'
  | 'coupons';

const EVERYTHING: Right[] = [
  'seeBookings', 'bookings', 'payments', 'cancel', 'makeReceipts', 'receipts', 'packages', 'reviews', 'coupons',
];

/** What an owner can tick for a role of their own, in the order shown. */
export const RIGHT_LABELS: Array<{ right: Right; label: string; short: string }> = [
  { right: 'seeBookings', label: 'See bookings and requests', short: 'sees bookings' },
  { right: 'bookings', label: 'Work on bookings and send tickets', short: 'works on bookings' },
  { right: 'payments', label: 'Confirm payments', short: 'confirms payments' },
  { right: 'cancel', label: 'Cancel bookings', short: 'cancels bookings' },
  { right: 'makeReceipts', label: 'Make receipts', short: 'makes receipts' },
  { right: 'receipts', label: 'See all receipts', short: 'makes and sees all receipts' },
  { right: 'packages', label: 'Packages', short: 'packages' },
  { right: 'reviews', label: 'Reviews', short: 'reviews' },
  { right: 'coupons', label: 'Coupon codes', short: 'coupons' },
];

/** Some work cannot be done without seeing the list it is about. */
const NEEDS: Partial<Record<Right, Right>> = {
  bookings: 'seeBookings',
  payments: 'seeBookings',
  cancel: 'seeBookings',
  receipts: 'makeReceipts',
};

/** Only real rights, each once, together with the ones they need. */
export function cleanRights(value: unknown): Right[] {
  const wanted = new Set(Array.isArray(value) ? value : []);
  return EVERYTHING.filter((r) => wanted.has(r) || EVERYTHING.some((other) => wanted.has(other) && NEEDS[other] === r));
}

/** A role an owner added. */
export interface CustomRole {
  name: string;
  rights: Right[];
}

/** The roles an owner can choose, with a line for the owner that says what each one opens. */
const ROLES: Array<{ name: string; rights: Right[]; can: string }> = [
  { name: 'CEO', rights: EVERYTHING, can: 'everything except what only owners change' },
  { name: 'Manager', rights: EVERYTHING, can: 'everything except what only owners change' },
  { name: 'Operations', rights: ['seeBookings', 'bookings', 'packages'], can: 'bookings, requests, tickets and packages' },
  { name: 'Sales', rights: ['seeBookings', 'bookings', 'makeReceipts'], can: 'bookings, requests and tickets, and makes receipts' },
  { name: 'Accounts', rights: ['seeBookings', 'payments', 'cancel', 'makeReceipts', 'receipts'], can: 'confirms payments, cancels bookings and sales, all receipts' },
  { name: 'Ticketing', rights: ['seeBookings', 'bookings'], can: 'bookings, requests and tickets' },
  { name: 'Visa', rights: ['seeBookings', 'bookings'], can: 'bookings, requests and documents' },
  { name: 'Umrah & tours', rights: ['seeBookings', 'bookings'], can: 'bookings, requests and documents' },
  { name: 'Front desk', rights: ['seeBookings', 'makeReceipts'], can: 'sees bookings and makes receipts, changes nothing' },
  { name: 'Customer support', rights: ['seeBookings', 'bookings', 'reviews'], can: 'bookings, requests, tickets and reviews' },
  { name: 'Marketing', rights: ['packages', 'reviews', 'coupons'], can: 'packages, reviews and coupons, no bookings' },
  { name: 'Web developer & graphic designer', rights: ['packages', 'reviews'], can: 'packages and reviews, no bookings' },
  { name: 'Trainee', rights: ['seeBookings'], can: 'sees bookings and requests, changes nothing' },
];

export const ROLE_NAMES = ROLES.map((r) => r.name);

const roleOf = (position: string | null | undefined) => ROLES.find((r) => r.name === position?.trim());

/** The built-in names cannot be used again for a role of the owner's own. */
export const isBuiltInRole = (name: string) => ROLES.some((r) => r.name.toLowerCase() === name.trim().toLowerCase());

/** Whether an owner gave this person a role that exists. */
export const hasRole = (person: StaffPerson) => Boolean(roleOf(person.position) || person.roleRights?.length);

/** One line for the staff list. A role that is not in the list opens nothing extra. */
export function roleCan(position: string | null | undefined, added: CustomRole[] = []): string {
  const own = added.find((r) => r.name === position);
  if (own) {
    // "Works on bookings" already says that they see them.
    const shown = own.rights.filter((r) => !(r === 'seeBookings' && own.rights.includes('bookings')) && !(r === 'makeReceipts' && own.rights.includes('receipts')));
    return RIGHT_LABELS.filter((l) => shown.includes(l.right)).map((l) => l.short).join(', ');
  }
  return roleOf(position)?.can ?? 'only tasks and chat until you choose a role';
}

export interface StaffPerson {
  isAdmin: boolean;
  isOwner: boolean;
  position: string | null;
  /** What their role opens when it is one an owner added, which counts before a built-in role of that name. The server fills this in. */
  roleRights?: Right[] | null;
}

export function can(person: StaffPerson | null | undefined, right: Right): boolean {
  if (!person?.isAdmin) return false;
  return person.isOwner || Boolean((person.roleRights ?? roleOf(person.position)?.rights)?.includes(right));
}

export const BOOKING_STATUSES = ['quote_requested', 'pending_payment', 'payment_review', 'confirmed', 'cancelled'] as const;
export const REQUEST_STATUSES = ['new', 'quoted', 'paid', 'completed', 'cancelled'] as const;

const PAYMENTS_ONLY = 'Only Accounts, a Manager or an owner can do this, because it is about a payment';
const CANCEL_ONLY = 'Only Accounts, a Manager or an owner can cancel a booking or bring it back';

/** Why this person may not move a booking from one status to another. Null when they may. */
export function statusProblem(person: StaffPerson | null, from: string, to: string): string | null {
  if (from === to) return null;
  if ((to === 'cancelled' || from === 'cancelled') && !can(person, 'cancel')) return CANCEL_ONLY;
  // A payment being checked or already confirmed is a decision about money, whichever way it goes.
  if (['payment_review', 'confirmed'].includes(from) || to === 'confirmed') return can(person, 'payments') ? null : PAYMENTS_ONLY;
  return can(person, 'bookings') || can(person, 'payments') ? null : 'Your role cannot change bookings';
}

/** The price is fixed once a receipt was sent, except for those who check the payment. */
export function priceLocked(person: StaffPerson | null, status: string): boolean {
  if (can(person, 'payments')) return false;
  return !can(person, 'bookings') || ['payment_review', 'confirmed'].includes(status);
}

/** Why this person may not save these changes to a booking. Null when they may. */
export function bookingChangeProblem(
  person: StaffPerson | null,
  before: Record<string, unknown>,
  body: Record<string, unknown>,
): string | null {
  const from = String(before.status);
  if ('status' in body) {
    if (!(BOOKING_STATUSES as readonly unknown[]).includes(body.status)) return 'Choose a status from the list';
    const problem = statusProblem(person, from, String(body.status));
    if (problem) return problem;
  }
  const newNumber = (key: string) => key in body && Number(body[key]) !== Number(before[key]);
  if ((newNumber('amount') || newNumber('travellers')) && priceLocked(person, from)) {
    return can(person, 'bookings') ? 'The customer already sent a payment, so the price is fixed. Ask Accounts or a Manager' : 'Your role cannot change bookings';
  }
  const linkOf = (details: unknown) => {
    try {
      const d = (typeof details === 'string' ? JSON.parse(details) : details) as { ticket_link?: unknown } | null;
      return JSON.stringify(d?.ticket_link ?? null);
    } catch {
      return 'null';
    }
  };
  if ('details' in body && from !== 'confirmed' && !can(person, 'payments') && linkOf(body.details) !== linkOf(before.details)) {
    return 'The payment is not confirmed yet, so the ticket cannot be sent';
  }
  const other = Object.keys(body).some((k) => !['status', 'amount', 'travellers'].includes(k));
  return other && !can(person, 'bookings') ? 'Your role cannot change bookings' : null;
}

/** Why this person may not move a request to this status. A paid request and a finished refund are about money. */
export function requestStatusProblem(person: StaffPerson | null, service: unknown, from: unknown, to: unknown): string | null {
  if (!(REQUEST_STATUSES as readonly unknown[]).includes(to)) return 'Choose a status from the list';
  if (from === to) return null;
  const money = to === 'paid' || (service === 'Refund' && (to === 'completed' || to === 'cancelled'));
  if (money) return can(person, 'payments') ? null : PAYMENTS_ONLY;
  return can(person, 'bookings') ? null : 'Your role cannot change requests';
}
