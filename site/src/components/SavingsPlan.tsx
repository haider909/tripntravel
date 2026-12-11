'use client';

import { useState } from 'react';
import { formatPKR, SITE, todayIso } from '@/lib/site';

/**
 * How much to put aside each month to reach the price by departure. It is a calculator only: whether
 * the agency takes part payments is for the staff to say.
 */
export function SavingsPlan({ title, price, departure }: { title: string; price: number; departure: string }) {
  const [people, setPeople] = useState(1);
  const [today] = useState(todayIso);
  const months = Math.floor((Date.parse(departure) - Date.parse(today)) / (30 * 86400000));
  if (months < 2) return null;
  const total = price * people;
  const monthly = Math.ceil(total / months / 100) * 100;

  return (
    <details className="savings">
      <summary>Plan your savings for this trip</summary>
      <label>
        Travellers
        <select value={people} onChange={(e) => setPeople(Number(e.target.value))}>
          {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </label>
      <p>
        Put aside about <b>{formatPKR(monthly)}</b> a month for {months} months to reach {formatPKR(total)}.
      </p>
      <p className="note">
        Prices can change until you book.{' '}
        <a href={SITE.wa(`Salam TripnTravel. Can I pay for "${title}" in parts?`)} target="_blank" rel="noopener">
          Ask us about paying in parts
        </a>
      </p>
    </details>
  );
}
