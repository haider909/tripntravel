'use client';

import { useEffect, useState } from 'react';
import { airportCode, fareLength, fareStops, fareTime, type Fare, type FareReply } from '@/lib/flights';
import { AIRLINES, formatPKR, formatWeekdayDate } from '@/lib/site';
import type { ValidatedTrip } from '@/lib/trip';
import { AirlineLogo } from './AirlineLogo';
import { AirlineSearch } from './AirlineSearch';
import { FareAlert } from './FareAlert';

/** The landing time; when the flight lands a day or more later, "+1" comes with "next day" written out. */
export function ArrivalTime({ time, startDay }: { time: string; startDay: string }) {
  const [clock, later] = fareTime(time, startDay).split(' +');
  if (!later) return <>{clock}</>;
  const words = later === '1' ? 'Arrives the next day' : `Arrives ${later} days later`;
  const note = later === '1' ? 'next day' : `${later} days later`;
  return (
    <>
      {clock}{' '}
      <span>
        <span className="fare-plus" aria-hidden="true">+{later}</span>
        <span className="sr-only">, {words.toLowerCase()}</span>
      </span>
      <span className="fare-later-note" aria-hidden="true">
        {note}
      </span>
    </>
  );
}

/** "PIA", "airsial" and "pa 402" all find their flights: spaces and capitals do not matter. */
function matches(fare: Fare, typed: string): boolean {
  const plain = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, '');
  const wanted = plain(typed);
  const shortNames = fare.flightNumbers.split(', ').map((n) => AIRLINES.find(([code]) => n.startsWith(`${code} `))?.[1] ?? '');
  return [fare.airline, fare.flightNumbers, ...shortNames].some((text) => plain(text).includes(wanted));
}

/** How many flights show before "Show all". */
const FIRST = 6;

const TIMES = [
  ['any', 'Any time', 0, 24],
  ['morning', 'Morning', 0, 12],
  ['afternoon', 'Afternoon', 12, 17],
  ['evening', 'Evening', 17, 24],
] as const;

const departHour = (f: Fare) => Number(f.departs.split(' ')[1]?.split(':')[0] ?? 0);

/** Airlines sell seats about eleven months ahead; before that there is nothing to find. */
const SALE_DAYS = 330;

type State = { status: 'loading' } | { status: 'off' } | { status: 'far' } | { status: 'failed' } | { status: 'done'; fares: Fare[] };

/**
 * Today's prices for the trip, for the customer to pick from. Give it a `key` that changes with the
 * trip, so a new search starts fresh.
 */
export function LiveFares({
  trip,
  chosen,
  onChoose,
  onList,
}: {
  trip: ValidatedTrip;
  chosen: Fare | null;
  onChoose: (fare: Fare) => void;
  /** Tells the page whether there are flights on the screen to pick from. */
  onList?: (listed: boolean) => void;
}) {
  const from = airportCode(trip.from);
  const to = airportCode(trip.to);
  const people = trip.adults + trip.children + trip.infants;
  // Worked out once per search, so the screen does not change by itself.
  const [tooFar] = useState(() => (new Date(trip.depart).getTime() - Date.now()) / 864e5 > SALE_DAYS);
  const [state, setState] = useState<State>(!from || !to ? { status: 'off' } : tooFar ? { status: 'far' } : { status: 'loading' });

  const [sort, setSort] = useState<'best' | 'price' | 'early'>('best');

  const [search, setSearch] = useState('');
  const [showAll, setShowAll] = useState(false);
  const [time, setTime] = useState<(typeof TIMES)[number][0]>('any');
  const [directOnly, setDirectOnly] = useState(false);
  // The first search of a route can take a while, so say so instead of looking stuck.
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (state.status !== 'loading') return;
    const timer = setTimeout(() => setSlow(true), 8000);
    return () => clearTimeout(timer);
  }, [state.status]);

  useEffect(() => {
    if (!from || !to || tooFar) return;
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
  }, [from, to, trip, tooFar]);

  useEffect(() => {
    onList?.(state.status === 'done' && state.fares.length > 0);
  }, [state, onList]);

  const fares = state.status === 'done' ? state.fares : [];
  const byPrice = [...fares].sort((a, b) => a.price - b.price || a.minutes - b.minutes);
  const byTime = [...fares].sort((a, b) => a.minutes - b.minutes || a.price - b.price);
  const cheapest = byPrice[0];
  const quickest = byTime[0];
  // "Best" weighs price most (time in the air counts a quarter as much), and marks down every change of plane.
  const score = (f: Fare) => f.price / cheapest.price + (f.minutes / Math.max(1, quickest.minutes)) * 0.25 + f.stops * 0.25;
  const byDeparture = [...fares].sort((a, b) => a.departs.localeCompare(b.departs) || a.price - b.price);
  const earliest = byDeparture[0];
  const byScore = [...fares].sort((a, b) => score(a) - score(b));
  const recommended = byScore[0];
  const [, , fromHour, toHour] = TIMES.find(([id]) => id === time)!;
  const sorted = (sort === 'price' ? byPrice : sort === 'early' ? byDeparture : byScore).filter(
    (f) => matches(f, search) && departHour(f) >= fromHour && departHour(f) < toHour && (!directOnly || f.stops === 0),
  );
  // "Direct only" is offered only when it would change something.
  const mixedStops = fares.some((f) => f.stops === 0) && fares.some((f) => f.stops > 0);
  const airlines = [...new Set(byPrice.map((f) => f.airline))];
  const isChosen = (f: Fare) => chosen !== null && chosen.flightNumbers === f.flightNumbers && chosen.departs === f.departs;
  // A short list first; the flight already picked is never left out of sight.
  const visible = showAll || search || sorted.findIndex(isChosen) >= FIRST ? sorted : sorted.slice(0, FIRST);

  return (
    <section className="panel-card fares" aria-live="polite">
      <h2>Flights</h2>
      {state.status === 'done' && fares.length > 0 ? (
        <p className="fare-count">
          {sorted.length} {sorted.length === 1 ? 'flight' : 'flights'} · {formatWeekdayDate(trip.depart)}
        </p>
      ) : null}
      {!from || !to ? (
        <p className="note">
          We do not know the airport for “{from ? trip.to : trip.from}”. Go back and pick one from the list, or continue
          and we will find your flights.
        </p>
      ) : state.status === 'off' ? (
        <p className="note">Live flight prices are not available right now. Continue and we will send you the flights and fares.</p>
      ) : state.status === 'far' ? (
        <p className="note">
          Airlines have not opened seats for {formatWeekdayDate(trip.depart)} yet, so there are no prices to show. Continue
          and we will find your flights and send you the fare.
        </p>
      ) : state.status === 'loading' ? (
        <div role="status">
          <p className="note">
            {slow
              ? 'Still searching. You can wait, or continue now and we will send you the fare.'
              : 'Finding flights and today’s prices…'}
          </p>
          <div className="fare-wait" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
        </div>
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
                ['best', 'Best', recommended],
                ['price', 'Cheapest', cheapest],
                ['early', 'Earliest', earliest],
              ] as const
            ).map(([id, label, best]) => (
              <button key={id} type="button" aria-pressed={sort === id} onClick={() => setSort(id)}>
                <b>{label}</b>
                <small>
                  <span>{formatPKR(best.price)}</span>
                  <span className="fare-sort-dot"> · </span>
                  <span>{fareTime(best.departs, trip.depart)}</span>
                </small>
              </button>
            ))}
          </div>
          <AirlineSearch
            value={search}
            onChange={setSearch}
            choices={airlines.map((name) => {
              const fare = byPrice.find((f) => f.airline === name)!;
              const short = AIRLINES.find(([code]) => fare.flightNumbers.startsWith(`${code} `))?.[1];
              return { name, short, note: `from ${formatPKR(fare.price)}` };
            })}
          />
          <div className="fare-filters" role="group" aria-label="Filter flights">
            {TIMES.map(([id, label]) => (
              <button key={id} type="button" aria-pressed={time === id} onClick={() => setTime(id)}>
                {label}
              </button>
            ))}
            {mixedStops ? (
              <button type="button" aria-pressed={directOnly} onClick={() => setDirectOnly((v) => !v)}>
                Direct only
              </button>
            ) : null}
          </div>
          {sorted.length === 0 ? (
            <p className="note" role="status">
              No flights match.{' '}
              <button
                type="button"
                className="textlink mini"
                onClick={() => {
                  setSearch('');
                  setTime('any');
                  setDirectOnly(false);
                }}
              >
                Show all flights
              </button>
            </p>
          ) : null}
          <ul className="fare-list">
            {visible.map((f) => {
              const on = isChosen(f);
              return (
                <li key={`${f.flightNumbers} ${f.departs} ${f.price}`}>
                  <button type="button" className={`fare${on ? ' on' : ''}`} aria-pressed={on} onClick={() => onChoose(f)}>
                    {f === recommended || f === cheapest ? (
                      <span className="fare-top">
                        {f === recommended ? <em>Best</em> : null}
                        {f === cheapest ? <em>Cheapest</em> : null}
                      </span>
                    ) : null}
                    <span className="fare-airline">
                      <AirlineLogo flightNumbers={f.flightNumbers} icon={f.logo} />
                      <span>
                        <b>{f.airline}</b>
                        <small>
                          <span translate="no">{f.flightNumbers}</span> · {fareStops(f.stops)}
                          {f.via?.length ? (
                            <>
                              {' '}in{' '}
                              {f.via.map((v, i) => (
                                <span key={i} className={v.minutes >= 8 * 60 ? 'long-wait' : undefined} title={v.name}>
                                  {i ? ', ' : ''}
                                  <span translate="no">{v.code}</span>
                                  {v.minutes ? ` (${fareLength(v.minutes)} wait)` : ''}
                                </span>
                              ))}
                            </>
                          ) : null}
                        </small>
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
                        <b>
                          <ArrivalTime time={f.arrives} startDay={trip.depart} />
                        </b>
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
          {visible.length < sorted.length ? (
            <button type="button" className="btn ghost fare-more" onClick={() => setShowAll(true)}>
              Show all {sorted.length} flights
            </button>
          ) : null}
          <FareAlert trip={trip} price={cheapest.price} />
        </>
      )}
    </section>
  );
}
