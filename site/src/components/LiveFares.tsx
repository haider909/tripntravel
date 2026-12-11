'use client';

import { useEffect, useState } from 'react';
import { airportCode, fareLength, fareStops, fareTime, type Fare, type FareReply } from '@/lib/flights';
import { AIRLINES, formatPKR, formatWeekdayDate } from '@/lib/site';
import type { ValidatedTrip } from '@/lib/trip';
import { AirlineLogo } from './AirlineLogo';

/** "PIA", "airsial" and "pa 402" all find their flights: spaces and capitals do not matter. */
function matches(fare: Fare, typed: string): boolean {
  const plain = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, '');
  const wanted = plain(typed);
  const shortNames = fare.flightNumbers.split(', ').map((n) => AIRLINES.find(([code]) => n.startsWith(`${code} `))?.[1] ?? '');
  return [fare.airline, fare.flightNumbers, ...shortNames].some((text) => plain(text).includes(wanted));
}

type State = { status: 'loading' } | { status: 'off' } | { status: 'failed' } | { status: 'done'; fares: Fare[] };

/**
 * Today's prices for the trip, for the customer to pick from. Give it a `key` that changes with the
 * trip, so a new search starts fresh.
 */
export function LiveFares({
  trip,
  chosen,
  onChoose,
}: {
  trip: ValidatedTrip;
  chosen: Fare | null;
  onChoose: (fare: Fare) => void;
}) {
  const from = airportCode(trip.from);
  const to = airportCode(trip.to);
  const people = trip.adults + trip.children + trip.infants;
  const [state, setState] = useState<State>(from && to ? { status: 'loading' } : { status: 'off' });

  const [sort, setSort] = useState<'best' | 'price' | 'early'>('best');

  const [search, setSearch] = useState('');

  useEffect(() => {
    if (!from || !to) return;
    const stop = new AbortController();
    const query = new URLSearchParams({
      from,
      to,
      depart: trip.depart,
      back: trip.back,
      adults: String(trip.adults),
      children: String(trip.children),
      infants: String(trip.infants),
      cabin: trip.cabin,
    });
    fetch(`/api/flights/?${query}`, { signal: stop.signal })
      .then(async (res) => {
        const data = (await res.json()) as FareReply;
        if (!data.enabled) setState({ status: 'off' });
        else if (res.ok && data.fares) setState({ status: 'done', fares: data.fares });
        else setState({ status: 'failed' });
      })
      .catch(() => {
        if (!stop.signal.aborted) setState({ status: 'failed' });
      });
    return () => stop.abort();
  }, [from, to, trip]);

  const fares = state.status === 'done' ? state.fares : [];
  const byPrice = [...fares].sort((a, b) => a.price - b.price || a.minutes - b.minutes);
  const byTime = [...fares].sort((a, b) => a.minutes - b.minutes || a.price - b.price);
  const cheapest = byPrice[0];
  const quickest = byTime[0];
  // Recommended weighs price most, then time in the air, and marks down every change of plane.
  const score = (f: Fare) => f.price / cheapest.price + (f.minutes / Math.max(1, quickest.minutes)) * 0.5 + f.stops * 0.25;
  const byDeparture = [...fares].sort((a, b) => a.departs.localeCompare(b.departs) || a.price - b.price);
  const earliest = byDeparture[0];
  const byScore = [...fares].sort((a, b) => score(a) - score(b));
  const recommended = byScore[0];
  const sorted = (sort === 'price' ? byPrice : sort === 'early' ? byDeparture : byScore).filter((f) => matches(f, search));
  const airlines = [...new Set(byPrice.map((f) => f.airline))];

  return (
    <section className="panel-card fares" aria-live="polite">
      <h2>Flights</h2>
      {!from || !to ? (
        <p className="note">
          We do not know the airport for “{from ? trip.to : trip.from}”. Go back and pick one from the list, or continue
          and we will find your flights.
        </p>
      ) : state.status === 'off' ? (
        <p className="note">Live flight prices are not available right now. Continue and we will send you the flights and fares.</p>
      ) : state.status === 'loading' ? (
        <p className="note">Finding flights and today’s prices…</p>
      ) : state.status === 'failed' ? (
        <p className="note">We could not get live prices just now. Continue and we will send you the fare.</p>
      ) : state.fares.length === 0 ? (
        <p className="note">No flights were found for these dates. Continue and we will look for you.</p>
      ) : (
        <>
          <p className="note">
            From Google Flights. Prices change quickly, so we confirm the final price before you pay.
            {trip.back ? ' The price covers the return trip; the times are for the way there.' : ''}
            {people > 1 ? <b> Each price is the total for all {people} travellers.</b> : null}
          </p>
          <div className="fare-sort" role="group" aria-label="Sort flights">
            {(
              [
                ['best', 'Recommended', recommended],
                ['price', 'Cheapest', cheapest],
                ['early', 'Earliest', earliest],
              ] as const
            ).map(([id, label, best]) => (
              <button key={id} type="button" aria-pressed={sort === id} onClick={() => setSort(id)}>
                <b>{label}</b>
                <small>
                  {formatPKR(best.price)} · {fareTime(best.departs, trip.depart)}
                </small>
              </button>
            ))}
          </div>
          <label className="fare-search">
            Search airline
            <input
              type="search"
              value={search}
              placeholder="e.g. PIA, Airblue, Emirates"
              list="fare-airlines"
              autoComplete="off"
              onChange={(e) => setSearch(e.target.value)}
              // Enter must not submit anything around the list.
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.preventDefault();
              }}
            />
            <datalist id="fare-airlines">
              {airlines.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
          </label>
          {sorted.length === 0 ? (
            <p className="note" role="status">
              No “{search.trim()}” flights on this date. Airlines here: {airlines.join(', ')}.
            </p>
          ) : null}
          <ul className="fare-list">
            {sorted.map((f) => {
              const on = chosen !== null && chosen.flightNumbers === f.flightNumbers && chosen.departs === f.departs;
              return (
                <li key={`${f.flightNumbers} ${f.departs} ${f.price}`}>
                  <button type="button" className={`fare${on ? ' on' : ''}`} aria-pressed={on} onClick={() => onChoose(f)}>
                    <span className="fare-top">
                      <span>Departure · {formatWeekdayDate(trip.depart)}</span>
                      <span>
                        {f === recommended ? <em>Recommended</em> : null}
                        {f === cheapest ? <em>Cheapest</em> : f === quickest ? <em>Quickest</em> : null}
                      </span>
                    </span>
                    <span className="fare-airline">
                      <AirlineLogo flightNumbers={f.flightNumbers} icon={f.logo} />
                      <span>
                        <b>{f.airline}</b>
                        <small>{fareStops(f.stops)}</small>
                      </span>
                    </span>
                    <span className="fare-way">
                      <span>
                        <b>{fareTime(f.departs, trip.depart)}</b>
                        <small>{from}</small>
                      </span>
                      <span className="fare-length">
                        <i>{fareLength(f.minutes)}</i>
                      </span>
                      <span>
                        <b>{fareTime(f.arrives, trip.depart)}</b>
                        <small>{to}</small>
                      </span>
                    </span>
                    <span className="fare-price">
                      <b>{formatPKR(f.price)}</b>
                      <small>{trip.back ? 'Round trip' : 'One way'}</small>
                    </span>
                    <span className="fare-pick">{on ? '✓ Selected' : 'Select'}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
