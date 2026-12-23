import { useEffect, useState } from 'react';

/** The part of what staff typed that can go into a server search. Empty when it is too short to search for. */
function cleanTerm(typed: string): string {
  const term = typed.replace(/[(),"\\*%:]/g, ' ').replace(/\s+/g, ' ').trim();
  return term.length >= 3 ? term : '';
}

/** The filter that looks for the term in several columns. A phone number is found however it was typed. */
export function findFilter(term: string, columns: string[]): string {
  const parts = columns.map((c) => `${c}.ilike.*${term}*`);
  const digits = term.replace(/\D/g, '').slice(-10);
  if (digits.length >= 7 && /^[\d\s+-]+$/.test(term)) parts.push(`phone.ilike.*${digits.split('').join('*')}*`);
  return `or=${encodeURIComponent(`(${parts.join(',')})`)}`;
}

/**
 * Asks the server for matches a moment after staff stop typing, so work older than the loaded list is found too.
 * `loaded` is the list on screen: when it is read again after a change, the search is too.
 */
export function useFindRows<R>(typed: string, search: (term: string) => Promise<R>, loaded: unknown): R | null {
  const term = cleanTerm(typed);
  const [found, setFound] = useState<{ term: string; result: R } | null>(null);

  useEffect(() => {
    if (!term) return;
    let live = true;
    const timer = setTimeout(() => {
      search(term)
        .then((result) => live && setFound({ term, result }))
        .catch(() => {}); // the loaded list is still searched
    }, 350);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [term, search, loaded]);

  return term && found?.term === term ? found.result : null;
}

/** The loaded list with the extra matches the server found added at the end. */
export function withFound<T extends { id: string }>(rows: T[], found: T[] | undefined): T[] {
  if (!found?.length) return rows;
  const have = new Set(rows.map((r) => r.id));
  return [...rows, ...found.filter((r) => !have.has(r.id))];
}
