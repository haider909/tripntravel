'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import type { Hotel, HotelReply } from '@/lib/hotels';
import { formatPKR, formatShortDate, todayIso } from '@/lib/site';
import { flagField } from '@/lib/form';
import { addDays, DateField } from './Calendar';
import { ListSelect } from './ListSelect';
import { PlacesInput } from './PlacesInput';

const FIRST = 8;

interface Stay {
  city: string;
  checkin: string;
  checkout: string;
  adults: string;
}

type Result = { status: 'idle' | 'loading' | 'off' } | { status: 'failed'; text: string } | { status: 'done'; hotels: Hotel[]; stay: Stay };

// Opens the request form with this hotel and these dates already written in.
function askLink(stay: Stay, hotel?: Hotel): string {
  const note = [
    hotel ? hotel.name : '',
    `City: ${stay.city}`,
    `Check-in ${formatShortDate(stay.checkin)}, check-out ${formatShortDate(stay.checkout)}`,
    `Guests: ${stay.adults}`,
    hotel ? `Price seen online: ${formatPKR(hotel.perNight)} per night` : '',
  ]
    .filter(Boolean)
    .join('\n');
  const params = new URLSearchParams({ about: 'Hotel booking', date: stay.checkin, people: stay.adults, note });
  return `/request/?${params.toString()}`;
}

export function HotelSearch() {
  const [today, setToday] = useState('');
  const [city, setCity] = useState('');
  const [checkin, setCheckin] = useState('');
  const [checkout, setCheckout] = useState('');
  const [adults, setAdults] = useState('2');
  const [result, setResult] = useState<Result>({ status: 'idle' });
  const [sort, setSort] = useState<'best' | 'price' | 'rating'>('best');
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- client-only values are read after hydration to avoid a server/client mismatch
    setToday(todayIso());
  }, []);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fields = e.currentTarget.elements;
    if (city.trim().length < 2) {
      flagField(fields.namedItem('city') as Element, 'Type a city, like Makkah or Dubai.');
      return;
    }
    if (!checkin || !checkout) return;
    const stay: Stay = { city: city.trim(), checkin, checkout, adults };
    setResult({ status: 'loading' });
    setShowAll(false);
    try {
      const res = await fetch(`/api/hotels/?${new URLSearchParams({ ...stay })}`);
      const data = (await res.json()) as HotelReply;
      if (!data.enabled) setResult({ status: 'off' });
      else if (res.status === 429) setResult({ status: 'failed', text: 'Too many searches just now. Try again in a few minutes, or send us a request.' });
      else if (!res.ok || !data.hotels) setResult({ status: 'failed', text: 'We could not get live prices just now. Send us a request and we will find your hotel.' });
      else setResult({ status: 'done', hotels: data.hotels, stay });
    } catch {
      setResult({ status: 'failed', text: 'We could not get live prices. Check your connection and try again.' });
    }
  };

  const hotels = result.status === 'done' ? [...result.hotels] : [];
  if (sort === 'price') hotels.sort((a, b) => a.perNight - b.perNight);
  if (sort === 'rating') hotels.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
  const visible = showAll ? hotels : hotels.slice(0, FIRST);
  const asked: Stay = { city: city.trim(), checkin, checkout, adults };
  const nights = result.status === 'done' ? Math.round((Date.parse(result.stay.checkout) - Date.parse(result.stay.checkin)) / 86400000) : 0;

  return (
    <>
      <form className="panel-card hotel-form" onSubmit={(e) => void submit(e)}>
        <div className="two">
          <PlacesInput kind="city" label="City" name="city" placeholder="Makkah, Dubai, Istanbul…" value={city} onValueChange={setCity} required />
          <ListSelect label="Guests" name="adults" options={['1', '2', '3', '4', '5', '6', '7', '8', '9']} value={adults} onChange={setAdults} />
          <label>
            Check-in
            <DateField
              name="checkin"
              min={today || undefined}
              required
              value={checkin}
              onChange={(date) => {
                setCheckin(date);
                if (checkout && checkout <= date) setCheckout('');
              }}
            />
          </label>
          <label>
            Check-out
            <DateField name="checkout" min={checkin ? addDays(checkin, 1) : today || undefined} required value={checkout} from={checkin} onChange={setCheckout} />
          </label>
        </div>
        <button className="btn" type="submit" disabled={result.status === 'loading'}>
          Show hotels
        </button>
      </form>

      <div aria-live="polite">
        {result.status === 'loading' ? (
          <div role="status">
            <p className="note">Finding hotels and today’s prices…</p>
            <div className="fare-wait" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
          </div>
        ) : result.status === 'off' || result.status === 'failed' ? (
          <p className="note">
            {result.status === 'failed' ? result.text : 'Live hotel prices are not available right now.'}{' '}
            {asked.checkin && asked.checkout ? (
              <Link className="textlink" href={askLink(asked)}>
                Send a request
              </Link>
            ) : null}
          </p>
        ) : result.status === 'done' && !result.hotels.length ? (
          <p className="note">
            No hotels were found.{' '}
            <Link className="textlink" href={askLink(result.stay)}>
              Send a request and we will look for you
            </Link>
          </p>
        ) : result.status === 'done' ? (
          <section className="hotels">
            <p className="note">From Google Hotels. Prices change quickly, so we confirm the final price before you pay.</p>
            <div className="fare-filters" role="group" aria-label="Sort hotels">
              {(
                [
                  ['best', 'Recommended'],
                  ['price', 'Cheapest'],
                  ['rating', 'Top rated'],
                ] as const
              ).map(([id, label]) => (
                <button key={id} type="button" aria-pressed={sort === id} onClick={() => setSort(id)}>
                  {label}
                </button>
              ))}
            </div>
            <ul className="hotel-list">
              {visible.map((h) => (
                <li key={`${h.name} ${h.perNight}`} className="hotel">
                  {h.image ? (
                    // A plain img, because photos come from many outside sites.
                    <img src={h.image} alt="" loading="lazy" referrerPolicy="no-referrer" />
                  ) : (
                    <span className="hotel-nophoto" aria-hidden="true" />
                  )}
                  <div>
                    <h3 translate="no">{h.name}</h3>
                    <p>
                      {[
                        h.stars ? `${h.stars}-star` : '',
                        h.rating ? `Rated ${h.rating.toFixed(1)} of 5${h.reviews ? ` (${h.reviews.toLocaleString('en-GB')} reviews)` : ''}` : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    {h.amenities.length ? <p>{h.amenities.join(' · ')}</p> : null}
                  </div>
                  <div className="hotel-price">
                    <b>{formatPKR(h.perNight)}</b>
                    <small>
                      per night
                      {h.total && nights > 1 ? (
                        <span>
                          {formatPKR(h.total)} for {nights} nights
                        </span>
                      ) : null}
                    </small>
                    <Link className="btn" href={askLink(result.stay, h)} aria-label={`Request ${h.name}`}>
                      Request
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
            {hotels.length > visible.length ? (
              <button type="button" className="btn ghost" onClick={() => setShowAll(true)}>
                Show all {hotels.length} hotels
              </button>
            ) : null}
          </section>
        ) : null}
      </div>
    </>
  );
}
