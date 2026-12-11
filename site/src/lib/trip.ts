// Rules for a flight request. A flight supplier search would plug in beside this.
export const CABINS = ['Economy', 'Premium economy', 'Business', 'First'] as const;

export interface TripInput {
  trip?: unknown;
  from?: unknown;
  to?: unknown;
  depart?: unknown;
  back?: unknown;
  cabin?: unknown;
  adults?: unknown;
  children?: unknown;
  infants?: unknown;
}

export interface ValidatedTrip {
  trip: 'oneway' | 'return';
  from: string;
  to: string;
  depart: string;
  back: string;
  cabin: (typeof CABINS)[number];
  adults: number;
  children: number;
  infants: number;
  error?: undefined;
}

export interface TripValidationError {
  field: string;
  error: string;
}

export const SAME_PLACE = 'From and To are the same city. Pick a different one.';

/** Whether two typed places are the same: "Lahore", "LHE" and "Lahore (LHE)" all match. */
export function samePlace(a: string, b: string): boolean {
  const names = (p: string) => {
    const lower = p.trim().toLowerCase();
    const code = /\(([a-z]{3})\)/.exec(lower)?.[1];
    return [lower, lower.replace(/\s*\(.*\)/, ''), code].filter(Boolean);
  };
  const other = names(b);
  return names(a).some((n) => other.includes(n));
}

const text = (v: unknown, max = 60): string => String(v ?? '').trim().slice(0, max);
const count = (v: unknown, min: number): number => Math.min(9, Math.max(min, Number.parseInt(String(v ?? ''), 10) || min));

/** Returns `{ field, error }` or the cleaned trip values. */
export function readTrip(q: TripInput): ValidatedTrip | TripValidationError {
  const cabinValue = String(q.cabin ?? '');
  const cabin = (CABINS as readonly string[]).includes(cabinValue)
    ? (cabinValue as (typeof CABINS)[number])
    : 'Economy';

  const s: ValidatedTrip = {
    trip: q.trip === 'return' ? 'return' : 'oneway',
    from: text(q.from),
    to: text(q.to),
    depart: text(q.depart, 10),
    back: text(q.back, 10),
    cabin,
    adults: count(q.adults, 1),
    children: count(q.children, 0),
    infants: count(q.infants, 0),
  };

  const isDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));
  // Pakistan's date, the same one the calendar uses.
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });
  const fail = (field: string, error: string): TripValidationError => ({ field, error });

  if (!s.from) return fail('from', 'Enter where you are flying from.');
  if (!s.to) return fail('to', 'Enter where you are flying to.');
  if (samePlace(s.from, s.to)) return fail('to', SAME_PLACE);
  if (!isDate(s.depart) || s.depart < today) return fail('depart', 'Pick a departure date from today onwards.');
  if (s.trip === 'return' && (!isDate(s.back) || s.back < s.depart)) {
    return fail('back', 'Pick a return date on or after departure.');
  }
  if (s.adults + s.children > 9) return fail('travellers', 'For more than 9 travellers, ask us for group rates.');
  if (s.infants > s.adults) return fail('travellers', 'Each infant needs an adult.');
  if (s.trip === 'oneway') s.back = '';
  return s;
}

export function travellerText(s: Pick<ValidatedTrip, 'adults' | 'children' | 'infants'>): string {
  const parts: Array<[number, string, string]> = [
    [s.adults, 'adult', 'adults'],
    [s.children, 'child', 'children'],
    [s.infants, 'infant', 'infants'],
  ];
  return parts
    .filter(([n]) => n)
    .map(([n, one, many]) => `${n} ${n === 1 ? one : many}`)
    .join(', ');
}
