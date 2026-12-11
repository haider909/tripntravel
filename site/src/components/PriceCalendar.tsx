'use client';

import Link from 'next/link';
import { useState } from 'react';
import { formatShortDate } from '@/lib/site';
import { addDays, CalendarMonth } from './Calendar';

/** A month view of the departure dates, each with its price. Choosing one carries it to booking. */
export function PriceCalendar({
  dates,
  price,
  href,
  label,
  days,
}: {
  /** Upcoming departures as year-month-day, soonest first. */
  dates: string[];
  price: number;
  href: string;
  label: string;
  /** How long the trip lasts, so the calendar can show it from start till end. */
  days?: number | null;
}) {
  const [chosen, setChosen] = useState(dates[0]);
  const [month, setMonth] = useState(dates[0].slice(0, 7));

  const end = days && days > 1 ? addDays(chosen, days - 1) : '';

  // Jump straight to months that have a departure, skipping the empty ones in between.
  const go = (to: string) => {
    const months = [...new Set(dates.map((d) => d.slice(0, 7)))];
    const next = to > month ? months.find((m) => m >= to) : months.findLast((m) => m <= to);
    if (!next) {
      // No departure there: this is only the month the trip ends in.
      setMonth(to);
      return;
    }
    setMonth(next);
    // Going back to the month the chosen trip starts in keeps that choice.
    if (!chosen.startsWith(next)) setChosen(dates.find((d) => d.startsWith(next))!);
  };

  return (
    <div className="price-cal">
      <CalendarMonth
        month={month}
        onMonth={go}
        first={dates[0].slice(0, 7)}
        // A trip can run into the next month, so let that month be opened too.
        last={(end > dates[dates.length - 1] ? end : dates[dates.length - 1]).slice(0, 7)}
        chosen={chosen}
        isOpen={(d) => dates.includes(d)}
        onPick={setChosen}
        price={price}
        from={chosen}
        till={end}
      />
      <Link className="btn cal-book" href={`${href}&date=${chosen}`}>
        {label} · {formatShortDate(chosen)}
      </Link>
    </div>
  );
}
