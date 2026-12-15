export interface OfferKey {
  title: string;
  price: number;
  departures: string[];
}

const FILLER = new Set(['package', 'tour', 'the', 'and', 'of', 'with', 'a']);
const words = (title: string) =>
  new Set(
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .split(' ')
      .filter((w) => w.length > 1 && !FILLER.has(w)),
  );

/**
 * True when two packages are the same offer. The same offer can be worded a little differently, so the
 * titles are compared by their words, and the price or the departure dates must match as well.
 */
export function sameOffer(a: OfferKey, b: OfferKey): boolean {
  const wa = words(a.title);
  const wb = words(b.title);
  const shared = [...wa].filter((w) => wb.has(w)).length;
  if (!shared || shared / Math.max(wa.size, wb.size) < 0.75) return false;
  const sameDates = a.departures.length > 0 && [...a.departures].sort().join(',') === [...b.departures].sort().join(',');
  return a.price === b.price || sameDates;
}
