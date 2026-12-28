import type { PackageRecord } from './packages';

// Reads the plain facts out of a tour's name, place and details, so its page and the Tours page can
// say them in full sentences. Nothing here is made up: a fact that is not in the package is left out.

type Trip = Pick<PackageRecord, 'title' | 'location' | 'duration' | 'highlights'> & Partial<Pick<PackageRecord, 'includes'>>;

/** One entry per country. The word found is the word shown, so "Bali" stays "Bali". */
const COUNTRIES: readonly RegExp[] = [
  /\bMalaysia\b/i,
  /\bSingapore\b/i,
  /\bThailand\b/i,
  /\b(?:Bali|Indonesia)\b/i,
  /\bSri Lanka\b/i,
  /\b(?:Turkey|T\u00fcrkiye)\b/i,
  /\b(?:Baku|Azerbaijan)\b/i,
  /\b(?:Dubai|Abu Dhabi|UAE)\b/i,
  /\bJapan\b/i,
  /\bChina\b/i,
  /\bUzbekistan\b/i,
  /\bEgypt\b/i,
  /\bVietnam\b/i,
  /\bMaldives\b/i,
  /\bGeorgia\b/i,
  /\bCambodia\b/i,
  /\bPhilippines\b/i,
  /\bHong Kong\b/i,
  /\bSouth Korea\b/i,
  /\bNepal\b/i,
  /\bKazakhstan\b/i,
  /\bKyrgyzstan\b/i,
  /\bTajikistan\b/i,
  /\bQatar\b/i,
  /\bOman\b/i,
  /\bBahrain\b/i,
  /\bJordan\b/i,
  /\bSaudi Arabia\b/i,
  /\bMorocco\b/i,
  /\bKenya\b/i,
  /\bMauritius\b/i,
  /\bRussia\b/i,
  /\bFrance\b/i,
  /\bItaly\b/i,
  /\bSwitzerland\b/i,
  /\bGermany\b/i,
  /\bAustria\b/i,
  /\bNetherlands\b/i,
  /\bBelgium\b/i,
  /\bSpain\b/i,
  /\bPortugal\b/i,
  /\bGreece\b/i,
  /\bNorway\b/i,
  /\bFinland\b/i,
  /\bCanada\b/i,
  /\bAustralia\b/i,
  /\b(?:Tanzania|Zanzibar)\b/i,
  /\b(?:UK|United Kingdom)\b/i,
  /\b(?:USA|United States)\b/i,
];

/** The countries of a trip, in the order staff wrote them. */
export function tripPlaces(p: Pick<Trip, 'title' | 'location'>): string[] {
  const text = `${p.title} | ${p.location || ''}`;
  return COUNTRIES.flatMap((country) => {
    const found = country.exec(text);
    return found ? [{ at: found.index, name: found[0] }] : [];
  })
    .sort((a, b) => a.at - b.at)
    .map((x) => x.name);
}

/** One number per country, so "Bali" and "Indonesia" count as the same place. -1 when it is not known. */
export const countryOf = (name: string): number => COUNTRIES.findIndex((country) => country.test(name));

/** "Malaysia, Singapore and Thailand" */
export function inWords(names: readonly string[], last = 'and'): string {
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} ${last} ${names[names.length - 1]}`;
}

/** "9 days and 8 nights", "11 nights", or nothing when the length is not given. */
export function tripLength(duration: string | null): string {
  const count = (unit: string) => Number(new RegExp(`(\\d+)[\\s-]*${unit}`, 'i').exec(duration || '')?.[1] || 0);
  const say = (n: number, unit: string) => (n ? `${n} ${unit}${n === 1 ? '' : 's'}` : '');
  return [say(count('day'), 'day'), say(count('night'), 'night')].filter(Boolean).join(' and ');
}

/** The Pakistani cities a trip leaves from, when the package says so. */
export function leavesFrom(p: Pick<Trip, 'location' | 'highlights'>): string[] {
  const place = /\bfrom (Karachi|Lahore|Islamabad)\b|\b(Karachi) special\b/i.exec(p.location || '');
  const priced = (p.highlights || []).flatMap((line) => /^from (Karachi|Lahore|Islamabad):/i.exec(line.trim())?.[1] || []);
  return [...new Set([...(place ? [place[1] || place[2]] : []), ...priced])];
}

/** A name for search results when the trip's own name does not say where it goes. */
export function searchTitle(p: Trip): string {
  const places = tripPlaces(p);
  if (places.length < 2 || places.every((name) => p.title.toLowerCase().includes(name.toLowerCase()))) return p.title;
  return `${places.length} Country Tour from Pakistan: ${places.join(', ')}`;
}

/** One or two sentences on the trip. Empty when the package does not say where it goes. */
export function aboutTrip(p: Trip, shown: { price?: string; date?: string }): string {
  const places = tripPlaces(p);
  if (!places.length) return '';
  const cities = leavesFrom(p);
  const length = tripLength(p.duration);
  // Without a city or a ticket in the price, the trip may start at the destination, so no "from".
  const flown = (p.includes || []).some((line) => /\b(flights?|air tickets?|tickets)\b/i.test(line));
  const from = cities.length ? ` from ${inWords(cities, 'or')}` : flown ? ' from Pakistan' : '';
  const lines = p.highlights || [];
  const kind = places.length > 1 ? `${places.length} country tour package` : 'Tour package';
  const twin = lines.some((line) => /twin sharing/i.test(line));
  return [
    `${kind} to ${inWords(places)}${from}${length ? `, ${length}` : ''}.`,
    shown.date
      ? `The next group leaves on ${shown.date}.`
      : lines.some((line) => /^choose your (own )?dates/i.test(line.trim()))
        ? 'You choose the dates.'
        : '',
    shown.price && twin ? `The price is ${shown.price} per person on twin sharing.` : '',
  ]
    .filter(Boolean)
    .join(' ');
}

const DAY_LINE = /^day \d+\s*:/i;
const SIGHT = /\b(tours?|cruise|islands?|caves?|highlands?|snorkelling|day trip|beach)\b/i;
const NOT_A_SIGHT = /\b(group tour|itinerary|hotels?|price|per person)\b/i;

/** Sorts a tour's extra details into its days, its sights and the rest, without repeating the place and length. */
export function sortDetails(p: Trip, lines: readonly string[]): { days: string[]; sights: string[]; rest: string[] } {
  const said = new Set(
    [p.duration || '', ...(p.location || '').split(',')].map((part) => part.trim().toLowerCase()).filter(Boolean),
  );
  const out = { days: [] as string[], sights: [] as string[], rest: [] as string[] };
  for (const line of lines) {
    if (said.has(line.trim().toLowerCase())) continue;
    if (DAY_LINE.test(line)) out.days.push(line);
    else if (SIGHT.test(line) && !NOT_A_SIGHT.test(line)) out.sights.push(line);
    else out.rest.push(line);
  }
  return out;
}
