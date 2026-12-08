// Rules for a flight request. A flight supplier search would plug in beside this.
export const CABINS = ['Economy', 'Premium economy', 'Business', 'First'];

const text = (v, max = 60) => String(v ?? '').trim().slice(0, max);
const count = (v, min) => Math.min(9, Math.max(min, Number.parseInt(v, 10) || min));

// Returns { error, field } or the cleaned values.
export function readTrip(q) {
  const s = {
    trip: q.trip === 'return' ? 'return' : 'oneway',
    from: text(q.from), to: text(q.to),
    depart: text(q.depart, 10), back: text(q.back, 10),
    cabin: CABINS.includes(q.cabin) ? q.cabin : 'Economy',
    adults: count(q.adults, 1), children: count(q.children, 0), infants: count(q.infants, 0),
  };
  const isDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));
  const today = new Date().toLocaleDateString('en-CA');
  const fail = (field, error) => ({ field, error });
  if (!s.from) return fail('from', 'Enter where you are flying from.');
  if (!s.to) return fail('to', 'Enter where you are flying to.');
  if (s.from.toLowerCase() === s.to.toLowerCase()) return fail('to', 'From and To are the same place.');
  if (!isDate(s.depart) || s.depart < today) return fail('depart', 'Pick a departure date from today onwards.');
  if (s.trip === 'return' && (!isDate(s.back) || s.back < s.depart)) return fail('back', 'Pick a return date on or after departure.');
  if (s.adults + s.children > 9) return fail('travellers', 'For more than 9 travellers, ask us for group rates.');
  if (s.infants > s.adults) return fail('travellers', 'Each infant needs an adult.');
  if (s.trip === 'oneway') s.back = '';
  return s;
}

export const travellerText = (s) => [
  [s.adults, 'adult', 'adults'], [s.children, 'child', 'children'], [s.infants, 'infant', 'infants'],
].filter(([n]) => n).map(([n, one, many]) => `${n} ${n === 1 ? one : many}`).join(', ');
