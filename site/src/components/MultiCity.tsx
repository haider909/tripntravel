'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { formatShortDate } from '@/lib/site';
import { flagField } from '@/lib/form';
import { SAME_PLACE, samePlace } from '@/lib/trip';
import { DateField } from './Calendar';
import { ListSelect } from './ListSelect';
import { PlacesInput } from './PlacesInput';

const MAX_FLIGHTS = 4;
const blank = { from: '', to: '', date: '' };

/** A trip with several flights. Live fares cannot price it, so it goes to staff as a request. */
export function MultiCity({
  today,
  onTrip,
  header,
  className = 'panel',
  first,
}: {
  today: string;
  onTrip?: (trip: 'oneway' | 'return') => void;
  /** The booking page's own trip buttons, shown instead of the Trip list. */
  header?: React.ReactNode;
  className?: string;
  /** What was already typed before choosing multi-city. */
  first?: typeof blank;
}) {
  const router = useRouter();
  const [legs, setLegs] = useState(() => [first || blank, { ...blank, from: first?.to || '' }]);
  const [adults, setAdults] = useState('1');
  const [cabin, setCabin] = useState('Economy');

  const change = (at: number, part: Partial<typeof blank>) =>
    setLegs((prev) => prev.map((leg, i) => (i === at ? { ...leg, ...part } : leg)));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const form = e.currentTarget as HTMLFormElement;
    const same = legs.findIndex((l) => samePlace(l.from, l.to));
    if (same >= 0) {
      flagField(form.elements.namedItem(`to${same}`) as Element, SAME_PLACE);
      return;
    }
    const details = [
      ...legs.map((l, i) => `${i + 1}) ${l.from.trim()} to ${l.to.trim()} on ${formatShortDate(l.date)}`),
      `adults ${adults}`,
      cabin,
    ].join('; ');
    router.push(`/request/?${new URLSearchParams({ about: 'Multi-city flight', details, people: adults })}`);
  };

  return (
    <form className={className} onSubmit={submit}>
      {header || <h2 className="panel-title">Multi-city flights</h2>}
      <div className="fields">
        {header ? null : (
          <label>
            Trip
            <select value="multi" onChange={(e) => e.target.value !== 'multi' && onTrip?.(e.target.value as 'oneway' | 'return')}>
              <option value="oneway">One way</option>
              <option value="return">Round trip</option>
              <option value="multi">Multi-city</option>
            </select>
          </label>
        )}
        <ListSelect
          label="Adults"
          name="adults"
          options={['1', '2', '3', '4', '5', '6', '7', '8', '9']}
          value={adults}
          onChange={setAdults}
        />
        <ListSelect label="Class" name="cabin" options={['Economy', 'Premium economy', 'Business']} value={cabin} onChange={setCabin} />
      </div>

      {legs.map((leg, i) => (
        <div className="fields leg-row" key={i}>
          <PlacesInput
            kind="air"
            label={`Flight ${i + 1} from`}
            name={`from${i}`}
            placeholder="City or airport"
            value={leg.from}
            onValueChange={(from) => change(i, { from })}
            exclude={leg.to}
            required
          />
          <PlacesInput
            kind="air"
            label="To"
            name={`to${i}`}
            placeholder="City or airport"
            value={leg.to}
            onValueChange={(to) => change(i, { to })}
            exclude={leg.from}
            required
          />
          <label>
            Depart
            <DateField
              name={`date${i}`}
              min={legs[i - 1]?.date || today || undefined}
              required
              value={leg.date}
              onChange={(date) =>
                setLegs((prev) =>
                  prev.map((l, n) => (n === i ? { ...l, date } : n > i && l.date && l.date < date ? { ...l, date: '' } : l)),
                )
              }
            />
          </label>
        </div>
      ))}

      <div className="actions">
        {legs.length < MAX_FLIGHTS ? (
          <button type="button" className="btn ghost" onClick={() => setLegs((prev) => [...prev, { ...blank, from: prev[prev.length - 1].to }])}>
            Add a flight
          </button>
        ) : null}
        {legs.length > 2 ? (
          <button type="button" className="btn ghost" onClick={() => setLegs((prev) => prev.slice(0, -1))}>
            Remove last flight
          </button>
        ) : null}
        <button className="btn" type="submit">
          Request price
        </button>
      </div>
      {header ? <p className="note">Live prices are not shown for multi-city trips. We send you the price before you pay.</p> : null}
    </form>
  );
}
