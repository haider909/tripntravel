'use client';

import { useEffect, useState } from 'react';
import { airportCode, fareLength, fareStops, fareTime, type Fare, type FareReply } from '@/lib/flights';
import { formatPKR } from '@/lib/site';
import type { ValidatedTrip } from '@/lib/trip';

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
  onChoose: (fare: Fare | null) => void;
}) {
  const from = airportCode(trip.from);
  const to = airportCode(trip.to);
  const [state, setState] = useState<State>(from && to ? { status: 'loading' } : { status: 'off' });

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

  return (
    <section className="panel-card fares" aria-live="polite">
      <h2>Flights</h2>
      {state.status === 'off' ? (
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
          </p>
          <ul className="fare-list">
            {state.fares.map((f) => {
              const on = chosen !== null && chosen.flightNumbers === f.flightNumbers && chosen.departs === f.departs;
              return (
                <li key={`${f.flightNumbers} ${f.departs} ${f.price}`}>
                  <button type="button" className={`fare${on ? ' on' : ''}`} aria-pressed={on} onClick={() => onChoose(on ? null : f)}>
                    <span>
                      <b>
                        {fareTime(f.departs, trip.depart)} → {fareTime(f.arrives, trip.depart)}
                      </b>
                      <small>
                        {f.airline} · {fareLength(f.minutes)} · {fareStops(f.stops)}
                      </small>
                    </span>
                    <span>
                      <b>{formatPKR(f.price)}</b>
                      <small>{on ? '✓ Selected' : 'Select'}</small>
                    </span>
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
