'use client';

import Link from 'next/link';
import { useState } from 'react';
import { formatPKR, formatShortDate } from '@/lib/site';
import { monthLabel } from '@/lib/packages';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

// 269999 → "270k": short enough to sit under a day number.
const short = (price: number) => (price >= 1000 ? `${Math.round(price / 1000)}k` : String(price));

/** A month view of the departure dates, each with its price. Choosing one carries it to booking. */
export function PriceCalendar({
  dates,
  price,
  href,
  label,
}: {
  /** Upcoming departures as year-month-day, soonest first. */
  dates: string[];
  price: number;
  href: string;
  label: string;
}) {
  const months = [...new Set(dates.map((d) => d.slice(0, 7)))];
  const [index, setIndex] = useState(0);
  const [chosen, setChosen] = useState(dates[0]);
  const month = months[index];
  const [year, m] = month.split('-').map(Number);
  const blanks = (new Date(Date.UTC(year, m - 1, 1)).getUTCDay() + 6) % 7;
  const length = new Date(Date.UTC(year, m, 0)).getUTCDate();

  const go = (to: number) => {
    setIndex(to);
    setChosen(dates.find((d) => d.startsWith(months[to]))!);
  };

  return (
    <div className="price-cal">
      <div className="cal-head">
        <button type="button" onClick={() => go(index - 1)} disabled={index === 0} aria-label="Earlier month">
          ‹
        </button>
        <b aria-live="polite">{monthLabel(month)}</b>
        <button type="button" onClick={() => go(index + 1)} disabled={index === months.length - 1} aria-label="Later month">
          ›
        </button>
      </div>
      <div className="cal-grid">
        {WEEKDAYS.map((d) => (
          <span key={d} className="cal-weekday" aria-hidden="true">
            {d}
          </span>
        ))}
        {Array.from({ length: blanks }, (_, i) => (
          <span key={`blank${i}`} />
        ))}
        {Array.from({ length }, (_, i) => {
          const date = `${month}-${String(i + 1).padStart(2, '0')}`;
          return dates.includes(date) ? (
            <button
              key={date}
              type="button"
              className="cal-day open"
              aria-pressed={chosen === date}
              aria-label={`${formatShortDate(date)}, ${formatPKR(price)}`}
              onClick={() => setChosen(date)}
            >
              <span>{i + 1}</span>
              <small>{short(price)}</small>
            </button>
          ) : (
            <span key={date} className="cal-day">
              <span>{i + 1}</span>
            </span>
          );
        })}
      </div>
      <Link className="btn cal-book" href={`${href}&date=${chosen}`}>
        {label} · {formatShortDate(chosen)}
      </Link>
    </div>
  );
}
