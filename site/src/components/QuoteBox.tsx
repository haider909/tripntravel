'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { SITE, todayIso } from '@/lib/site';
import { flagField } from '@/lib/form';
import { SAME_PLACE, samePlace } from '@/lib/trip';
import { PlacesInput } from './PlacesInput';
import { ListSelect } from './ListSelect';
import { DateField } from './Calendar';
import { HotelSearch } from './HotelSearch';
import { MultiCity } from './MultiCity';
import { TransportSearch } from './TransportSearch';
import { TrackRequestClient } from './TrackRequestClient';

const TABS = [
  ['flights', 'Flights'],
  ['hotels', 'Hotels'],
  ['transport', 'Transport'],
  ['track', 'Track booking'],
] as const;

/** The search box on the home page: flights, a hotel request, a transport request and booking status. */
export function QuoteBox() {
  const router = useRouter();
  const [today, setToday] = useState('');
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('flights');

  const [trip, setTrip] = useState<'oneway' | 'return'>('oneway');
  const [multi, setMulti] = useState(false);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [depart, setDepart] = useState('');
  const [back, setBack] = useState('');
  const [adults, setAdults] = useState('1');
  const [cabin, setCabin] = useState('Economy');

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- client-only values are read after hydration to avoid a server/client mismatch
    setToday(todayIso());
  }, []);

  const handleFlightSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const origin = from.trim() || 'Karachi (KHI)';
    if (samePlace(origin, to)) {
      flagField((e.currentTarget as HTMLFormElement).elements.namedItem('to') as Element, SAME_PLACE);
      return;
    }
    const query = new URLSearchParams({
      trip,
      from: origin,
      to: to.trim(),
      depart,
      back: trip === 'return' ? back : '',
      adults,
      cabin,
      go: '1', // straight on to the list of flights
    });
    router.push(`/book/?${query.toString()}`);
  };

  return (
    <div className="wrap">
      <div className="quote has-tabs">
        <div className="tabs" role="group" aria-label="What do you need?">
          {TABS.map(([id, label]) => (
            <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)}>
              {label}
            </button>
          ))}
        </div>
        <div hidden={tab !== 'hotels'}>
          <HotelSearch today={today} />
        </div>
        <div hidden={tab !== 'transport'}>
          <TransportSearch today={today} />
        </div>
        <div hidden={tab !== 'track'}>
          <TrackRequestClient embedded />
        </div>
        {multi ? (
          <div hidden={tab !== 'flights'}>
            <MultiCity
              today={today}
              onTrip={(next) => {
                setMulti(false);
                setTrip(next);
                if (next === 'oneway') setBack('');
              }}
            />
          </div>
        ) : null}
        {/* Hidden, not removed, so what was typed is still there on coming back. */}
        <form
          hidden={tab !== 'flights' || multi}
          className="panel"
          id="panel-flights"
          data-service="Flight"
          action={`https://wa.me/${SITE.phoneDigits}`}
          onSubmit={handleFlightSubmit}
        >
          <h2 className="panel-title">Flights</h2>
          <div className="fields">
            <label>
              Trip
              <select
                name="trip"
                data-label="Trip"
                value={trip}
                onChange={(e) => {
                  if (e.target.value === 'multi') {
                    setMulti(true);
                    return;
                  }
                  const next = e.target.value as 'oneway' | 'return';
                  setTrip(next);
                  if (next === 'oneway') setBack('');
                }}
              >
                <option value="oneway" data-en="One way">
                  One way
                </option>
                <option value="return" data-en="Round trip">
                  Round trip
                </option>
                <option value="multi" data-en="Multi-city">
                  Multi-city
                </option>
              </select>
            </label>

            <PlacesInput
              kind="air"
              label="From"
              name="from"
              data-label="From"
              placeholder="Karachi (KHI)"
              value={from}
              onValueChange={setFrom}
              exclude={to}
            />

            <PlacesInput
              kind="air"
              label="To"
              name="to"
              data-label="To"
              placeholder="Jeddah, Dubai, Lahore…"
              value={to}
              onValueChange={setTo}
              exclude={from || 'Karachi (KHI)'}
              required
            />

            <label>
              Depart
              <DateField
                name="depart"
                data-label="Depart"
                min={today || undefined}
                required
                value={depart}
                till={back}
                onRange={(start, end) => {
                  setDepart(start);
                  setBack(end);
                  setTrip(end ? 'return' : 'oneway');
                }}
              />
            </label>

            <label hidden={trip !== 'return'}>
              Return
              <DateField
                name="back"
                data-label="Return"
                min={depart || today || undefined}
                required={trip === 'return'}
                value={back}
                from={depart}
                onChange={setBack}
              />
            </label>

            <ListSelect
              label="Adults"
              name="adults"
              options={['1', '2', '3', '4', '5', '6', '7', '8', '9']}
              value={adults}
              onChange={setAdults}
            />

            <ListSelect
              label="Class"
              name="cabin"
              options={['Economy', 'Premium economy', 'Business']}
              value={cabin}
              onChange={setCabin}
            />

            <button className="btn" type="submit">
              Show flights
            </button>
          </div>
          <input type="hidden" name="text" value="Salam TripnTravel. Flight request." />
        </form>
      </div>
    </div>
  );
}
