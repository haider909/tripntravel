'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { flagField } from '@/lib/form';
import { fareStops, fareTime, type Fare } from '@/lib/flights';
import { LiveFares } from './LiveFares';
import { AddOns } from './AddOns';
import { PlacesInput } from './PlacesInput';
import { DateField } from './Calendar';
import { addOnLine, PACKAGE_ADDONS } from '@/lib/addons';
import { asCustomer, getCustomerSession, myContact } from '@/lib/auth';
import { formatPKR, formatWeekdayDate, todayIso } from '@/lib/site';
import { newRef, type SupabaseError } from '@/lib/supabase';
import { PLACE_LISTS } from '@/lib/places';
import { CABINS, readTrip, travellerText, type ValidatedTrip } from '@/lib/trip';

const DRAFT_KEY = 'tt-package-draft';

/** A package from the Packages tab that can go into a trip. */
export interface PackageOption {
  id: string;
  title: string;
  location: string | null;
  duration: string | null;
  price: number;
  /** One price for the whole family or group. */
  group?: boolean;
}

export interface PackageOptions {
  hotels: PackageOption[];
  transport: PackageOption[];
  visas: PackageOption[];
}

/** One part of the package, saved with the booking so the receipt can list it. 0 = staff price it. */
export interface PackagePart {
  title: string;
  price: number;
}

type Kind = 'Umrah' | 'Holiday';
type FlightWay = 'online' | 'have' | 'find';

const STEPS = ['Trip', 'Flight', 'Hotel', 'Transport', 'Extras', 'Review'] as const;
const STARS = ['Any', '3 star', '4 star', '5 star'] as const;
const HARAM = ['Any distance', 'Walking distance', 'Close to the Haram', 'Budget with shuttle'] as const;
const QUICK_RIDES: Record<Kind, string[]> = {
  Umrah: ['Airport pick and drop', 'Makkah to Madinah transport', 'Car with driver for ziyarat'],
  Holiday: ['Airport pick and drop', 'Car with driver for the trip', 'Coaster or bus for a group'],
};
const EXTRAS: Record<Kind, string[]> = {
  Umrah: [...PACKAGE_ADDONS.filter((a) => a !== 'Airport pick and drop'), 'Ziyarat in Makkah and Madinah'],
  Holiday: PACKAGE_ADDONS.filter((a) => a !== 'Airport pick and drop'),
};
const COUNTRY_WORDS: Record<string, string[]> = {
  'United Arab Emirates': ['uae', 'dubai', 'emirates'],
  'Saudi Arabia': ['saudi', 'ksa', 'makkah', 'madinah', 'jeddah'],
  'United Kingdom': ['uk', 'britain', 'england'],
  'United States': ['usa', 'america'],
};

interface Draft {
  kind: Kind;
  from: string;
  to: string;
  depart: string;
  back: string;
  adults: number;
  children: number;
  infants: number;
  cabin: (typeof CABINS)[number];
  flightWay: FlightWay;
  hotel: string;
  stars: (typeof STARS)[number];
  haram: (typeof HARAM)[number];
  makkahNights: string;
  madinahNights: string;
  hotelNote: string;
  ride: string;
  rideNote: string;
  visas: string[];
  needVisa: boolean;
  addOns: string[];
  leadName: string;
  phone: string;
  notes: string;
}

const START: Draft = {
  kind: 'Holiday',
  from: 'Karachi (KHI)',
  to: '',
  depart: '',
  back: '',
  adults: 1,
  children: 0,
  infants: 0,
  cabin: 'Economy',
  flightWay: 'online',
  hotel: '',
  stars: 'Any',
  haram: 'Any distance',
  makkahNights: '',
  madinahNights: '',
  hotelNote: '',
  ride: '',
  rideNote: '',
  visas: [],
  needVisa: false,
  addOns: [],
  leadName: '',
  phone: '',
  notes: '',
};

const nightsBetween = (a: string, b: string) => Math.max(0, Math.round((Date.parse(b) - Date.parse(a)) / 864e5));

/** City and country words for a typed place, to find packages for it. "Dubai (DXB)" gives dubai, united arab emirates, uae… */
function placeWords(place: string, kind: Kind): string[] {
  const city = place.replace(/\s*\(.*\)/, '').trim().toLowerCase();
  const code = /\(([A-Z]{3})\)/.exec(place)?.[1];
  const country = PLACE_LISTS.air.find((p) => p.code && p.code === code)?.note || '';
  const words = [city, country.toLowerCase(), ...(COUNTRY_WORDS[country] || [])];
  if (kind === 'Umrah') words.push(...COUNTRY_WORDS['Saudi Arabia']);
  return [...new Set(words.filter((w) => w.length > 1))];
}

const matches = (p: PackageOption, words: string[]) => {
  const text = `${p.title} ${p.location || ''}`.toLowerCase();
  return words.some((w) => new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(text));
};

function BackNext({ onBack, onNext }: { onBack: () => void; onNext: () => void }) {
  return (
    <div className="actions">
      <button type="button" className="btn ghost" onClick={onBack}>
        Back
      </button>
      <button type="button" className="btn" onClick={onNext}>
        Continue
      </button>
    </div>
  );
}

export function BuildPackageClient({ options }: { options: PackageOptions }) {
  const [authChecked, setAuthChecked] = useState(false);
  const [signedInEmail, setSignedInEmail] = useState<string | null>(null);
  const [today, setToday] = useState('');
  const [step, setStep] = useState(1);
  const [d, setD] = useState<Draft>(START);
  const [trip, setTrip] = useState<ValidatedTrip | null>(null);
  const [fare, setFare] = useState<Fare | null>(null);
  const [flightsListed, setFlightsListed] = useState(false);
  const [sending, setSending] = useState(false);
  const [sentRef, setSentRef] = useState('');
  const [error, setError] = useState('');

  const tripFormRef = useRef<HTMLFormElement>(null);
  const progressRef = useRef<HTMLOListElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setError('');
    setD((prev) => ({ ...prev, [key]: value }));
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the session and today's date are read after hydration
    setToday(todayIso());
    const syncAuth = () => {
      setSignedInEmail(getCustomerSession()?.email ?? null);
      setAuthChecked(true);
    };
    syncAuth();
    window.addEventListener('tt-auth', syncAuth);
    window.addEventListener('storage', syncAuth);
    return () => {
      window.removeEventListener('tt-auth', syncAuth);
      window.removeEventListener('storage', syncAuth);
    };
  }, []);

  // Their saved name and number, unless something is typed already.
  useEffect(() => {
    if (!signedInEmail) return;
    void myContact().then((me) =>
      setD((prev) => ({ ...prev, leadName: prev.leadName || me.full_name || '', phone: prev.phone || me.phone || '' })),
    );
  }, [signedInEmail]);

  // Keep the half-built package for this tab, so a refresh does not lose it.
  const draftRestored = useRef(false);
  useEffect(() => {
    if (draftRestored.current) return;
    draftRestored.current = true;
    try {
      const raw = sessionStorage.getItem(DRAFT_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as Partial<Draft>;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- sessionStorage can only be read after mount
      if (saved && typeof saved === 'object') setD({ ...START, ...saved });
    } catch {
      // storage blocked or old draft: start fresh
    }
  }, []);

  useEffect(() => {
    try {
      if (sentRef) sessionStorage.removeItem(DRAFT_KEY);
      else sessionStorage.setItem(DRAFT_KEY, JSON.stringify(d));
    } catch {
      // private browsing: no draft
    }
  }, [d, sentRef]);

  // The phone's or browser's Back button goes to the previous step instead of leaving the page.
  const tripRef = useRef<ValidatedTrip | null>(null);
  useEffect(() => {
    tripRef.current = trip;
  });
  useEffect(() => {
    const onPopState = (e: PopStateEvent) => {
      setError('');
      const target = Number(e.state?.packageStep);
      // Back after sending starts a new package, which must be kept like any other.
      if (!tripRef.current) setSentRef('');
      setStep(tripRef.current && target >= 1 && target <= 6 ? target : 1);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const say = (text: string) => {
    setError(text);
    requestAnimationFrame(() => errorRef.current?.scrollIntoView({ block: 'nearest' }));
  };

  const go = (next: number) => {
    setError('');
    window.history.pushState({ packageStep: next }, '');
    setStep(next);
    requestAnimationFrame(() =>
      progressRef.current?.scrollIntoView({
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
        block: 'nearest',
      }),
    );
  };

  const people = d.adults + d.children + d.infants;
  const words = trip ? placeWords(trip.to, d.kind) : [];
  const hotels = options.hotels.filter((p) => matches(p, words));
  const rides = options.transport.filter((p) => matches(p, words));
  const visas = options.visas.filter((p) => matches(p, words));
  const nights = trip ? nightsBetween(trip.depart, trip.back) : 0;

  const pickKind = (kind: Kind) => {
    setD((prev) => ({
      ...prev,
      kind,
      to: kind === 'Umrah' && !prev.to ? 'Jeddah (JED)' : prev.to,
      ride: '',
      addOns: prev.addOns.filter((a) => EXTRAS[kind].includes(a)),
    }));
  };

  const submitTrip = (e: React.FormEvent) => {
    e.preventDefault();
    const result = readTrip({
      trip: 'return',
      from: d.from,
      to: d.to,
      depart: d.depart,
      back: d.back,
      cabin: d.cabin,
      adults: d.adults,
      children: d.children,
      infants: d.infants,
    });
    if ('field' in result) {
      say(result.error);
      const el = tripFormRef.current?.elements.namedItem(result.field);
      if (el instanceof HTMLElement) flagField(el, result.error);
      return;
    }
    if (!trip || JSON.stringify(trip) !== JSON.stringify(result)) setFare(null);
    // A hotel, ride or visa picked for another place does not belong to this trip any more.
    const near = placeWords(result.to, d.kind);
    const fits = (list: PackageOption[], id: string) => list.some((p) => p.id === id && matches(p, near));
    setD((prev) => ({
      ...prev,
      hotel: ['own', 'skip'].includes(prev.hotel) || fits(options.hotels, prev.hotel) ? prev.hotel : '',
      ride:
        prev.ride === 'skip' || QUICK_RIDES[prev.kind].includes(prev.ride) || fits(options.transport, prev.ride)
          ? prev.ride
          : '',
      visas: prev.visas.filter((id) => fits(options.visas, id)),
    }));
    setTrip(result);
    go(2);
  };

  const submitFlight = () => {
    if (d.flightWay === 'online' && !fare && flightsListed) {
      say('Pick a flight from the list, or choose “Find me a flight”.');
      return;
    }
    if (d.flightWay === 'online' && !fare) set('flightWay', 'find');
    go(3);
  };

  const submitHotel = () => {
    if (d.kind === 'Umrah' && d.hotel === 'own') {
      const total = (Number(d.makkahNights) || 0) + (Number(d.madinahNights) || 0);
      if (total > nights + 1) {
        say(`Your trip is ${nights} nights. Makkah and Madinah nights add up to ${total}.`);
        return;
      }
    }
    if (!d.hotel) {
      say('Pick a hotel, tell us what you want, or choose “I don’t need a hotel”.');
      return;
    }
    go(4);
  };

  const submitRide = () => {
    if (!d.ride) {
      say('Pick a ride or choose “I don’t need transport”.');
      return;
    }
    go(5);
  };

  /** Each part of the package with the price we know now (0 = staff send the price). */
  const buildParts = (): Array<PackagePart & { line: string }> => {
    if (!trip) return [];
    const parts: Array<PackagePart & { line: string }> = [];
    if (d.flightWay === 'online' && fare) {
      parts.push({
        title: `Flight: ${fare.airline} ${fare.flightNumbers}`,
        price: fare.price,
        line: `Chosen flight: ${fare.airline} ${fare.flightNumbers}, ${fareTime(fare.departs, trip.depart)} → ${fareTime(fare.arrives, trip.depart)}, ${fareStops(fare.stops)}. Online price when chosen: ${formatPKR(fare.price)}`,
      });
    } else if (d.flightWay === 'have') {
      parts.push({ title: '', price: 0, line: 'Flight: I already have my ticket' });
    } else {
      parts.push({
        title: `Flight: ${trip.from} ⇄ ${trip.to}`,
        price: 0,
        line: `Flight: Please find me a return flight, ${trip.cabin}`,
      });
    }

    // Hotels are listed per night, for one room.
    const stay = Math.max(1, nights);
    const hotel = options.hotels.find((p) => p.id === d.hotel);
    if (hotel) {
      parts.push({
        title: `Hotel: ${hotel.title}, ${stay} ${stay === 1 ? 'night' : 'nights'}`,
        price: hotel.price * stay,
        line: `Hotel: ${hotel.title}${hotel.duration ? ` (${hotel.duration})` : ''}. Listed price: ${formatPKR(hotel.price)} per night for one room`,
      });
    } else if (d.hotel === 'own') {
      const wish = [
        d.stars !== 'Any' ? d.stars : '',
        d.kind === 'Umrah' && d.haram !== 'Any distance' ? d.haram : '',
        d.kind === 'Umrah' && d.makkahNights ? `Makkah ${d.makkahNights} nights` : '',
        d.kind === 'Umrah' && d.madinahNights ? `Madinah ${d.madinahNights} nights` : '',
        d.hotelNote.trim(),
      ].filter(Boolean);
      parts.push({
        title: `Hotel in ${trip.to.replace(/\s*\(.*\)/, '')}, ${nights} nights`,
        price: 0,
        line: `Hotel wanted: ${wish.length ? wish.join('. ') : 'Any good hotel'}`,
      });
    } else {
      parts.push({ title: '', price: 0, line: 'Hotel: Not needed' });
    }

    const ride = options.transport.find((p) => p.id === d.ride);
    if (ride) {
      parts.push({ title: `Transport: ${ride.title}`, price: ride.price, line: `Transport: ${ride.title}. Listed price: ${formatPKR(ride.price)}` });
    } else if (d.ride && d.ride !== 'skip') {
      const note = d.rideNote.trim();
      parts.push({ title: `Transport: ${d.ride}`, price: 0, line: `Transport wanted: ${d.ride}${note ? `. ${note}` : ''}` });
    } else {
      parts.push({ title: '', price: 0, line: 'Transport: Not needed' });
    }

    for (const id of d.visas) {
      const v = options.visas.find((p) => p.id === id);
      if (!v) continue;
      const count = v.group ? '' : ` × ${people}`;
      parts.push({
        title: `${v.title}${count}`,
        price: v.group ? v.price : v.price * people,
        line: `Visa: ${v.title}${count}. Listed price: ${formatPKR(v.price)} ${v.group ? 'for the family' : 'each'}`,
      });
    }
    if (d.needVisa) parts.push({ title: 'Visa', price: 0, line: 'Visa: Please tell me which visa I need' });
    for (const a of d.addOns) parts.push({ title: a, price: 0, line: '' });
    return parts;
  };

  const submitReview = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!trip || sending) return;
    const form = e.currentTarget;
    if (!d.leadName.trim()) {
      say('Enter the lead traveller’s name.');
      flagField(form.elements.namedItem('leadName') as Element, 'Enter a name.');
      return;
    }
    if (d.phone.replace(/\D/g, '').length < 10) {
      say('Enter a mobile number with at least 10 digits.');
      flagField(form.elements.namedItem('phone') as Element, 'At least 10 digits, like 0300 1234567.');
      return;
    }
    setSending(true);
    setError('');
    const parts = buildParts();
    const lines = [
      `${d.kind}: ${trip.from} → ${trip.to}, ${formatWeekdayDate(trip.depart)} to ${formatWeekdayDate(trip.back)} (${nights} nights)`,
      `${travellerText(trip)} · ${trip.cabin}`,
      ...parts.map((p) => p.line).filter(Boolean),
      addOnLine(d.addOns),
      getCustomerSession()?.email ? `Email: ${getCustomerSession()?.email}` : '',
      d.notes.trim() ? `Notes: ${d.notes.trim()}` : '',
    ].filter(Boolean);
    const ref = newRef();
    try {
      await asCustomer('/rest/v1/bookings', {
        method: 'POST',
        prefer: 'return=minimal',
        body: {
          ref,
          product_type: 'custom',
          amount: 0,
          product_title: `Your package: ${trip.from.replace(/\s*\(.*\)/, '')} to ${trip.to.replace(/\s*\(.*\)/, '')}, ${nights} nights`,
          travel_date: trip.depart,
          travellers: people,
          lead_name: d.leadName.trim(),
          phone: d.phone.trim(),
          details: {
            lines,
            parts: parts.filter((p) => p.title).map(({ title, price }) => ({ title, price })),
          },
        },
      });
      setSentRef(ref);
      setD(START);
      setTrip(null);
      setFare(null);
      setStep(7);
    } catch (err) {
      const e2 = err as SupabaseError;
      if (e2.status === 401) {
        setSignedInEmail(null);
        say('Your sign-in expired. Sign in again; your package is kept on this page.');
      } else if (/^(Too many requests|That request is too long|Please press send again)/.test(e2.message)) {
        say(`Your package was not sent. ${e2.message}.`);
      } else {
        say('Your package was not sent. Check your connection and try again, or call us.');
      }
    } finally {
      setSending(false);
    }
  };

  const optionRadio = (name: string, value: string, chosen: string, label: React.ReactNode, onPick: (v: string) => void) => (
    <label key={value} className={`pick${chosen === value ? ' on' : ''}`}>
      <input type="radio" name={name} value={value} checked={chosen === value} onChange={() => onPick(value)} />
      <span>{label}</span>
    </label>
  );

  const priced = (p: PackageOption, unit = '') => (
    <>
      <b>{p.title}</b>
      <small>
        {[p.location, p.duration].filter(Boolean).join(' · ')}
        {p.location || p.duration ? ' · ' : ''}
        {formatPKR(p.price)}
        {unit}
      </small>
    </>
  );

  const tripCard = trip ? (
    <div className="summary">
      <div>
        <b>
          {d.kind}: {trip.from} ⇄ {trip.to}
        </b>
        <span>
          {formatWeekdayDate(trip.depart)} to {formatWeekdayDate(trip.back)} · {nights} nights ·{' '}
          {travellerText(trip)}
        </span>
      </div>
      <button type="button" className="btn ghost" onClick={() => go(1)}>
        Change trip
      </button>
    </div>
  ) : null;

  const counter = (label: string, field: 'adults' | 'children' | 'infants', min: number, max: number) => (
    <label>
      {label}
      <select
        name={field === 'adults' ? 'travellers' : field}
        value={d[field]}
        onChange={(e) => {
          const n = Number(e.target.value);
          setD((prev) => ({
            ...prev,
            [field]: n,
            ...(field === 'adults' && prev.infants > n ? { infants: n } : {}),
          }));
          setError('');
        }}
      >
        {Array.from({ length: max - min + 1 }, (_, i) => i + min).map((n) => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </select>
    </label>
  );

  const parts = step === 6 ? buildParts() : [];
  const knownTotal = parts.reduce((sum, p) => sum + p.price, 0);
  const unpriced = parts.filter((p) => p.title && !p.price).length;

  return (
    <section className="sec booking build-package">
      <div className="wrap">
        <h1>Build your own package</h1>
        <p>
          Put your trip together yourself: flight, hotel, transport and extras. We check everything and send you one
          price before anything is booked.
        </p>

        {!authChecked ? (
          <p className="note" role="status">
            Loading…
          </p>
        ) : !signedInEmail && step !== 7 ? (
          <div className="panel-card center">
            <h2>Sign in to build your package</h2>
            <p>Your package is saved to your account, so you can see our price and pay from there.</p>
            <div className="actions middle">
              <Link className="btn" href="/account/?next=/build-your-package/">
                Sign in or register
              </Link>
            </div>
            <p className="note">
              Want a ready trip instead? See our <Link href="/umrah-packages/">Umrah packages</Link> and{' '}
              <Link href="/tours/">tours</Link>.
            </p>
          </div>
        ) : (
          <>
            {step <= 6 ? (
              <ol ref={progressRef} className="progress">
                {STEPS.map((label, i) => (
                  <li
                    key={label}
                    className={step > i + 1 ? 'done' : undefined}
                    aria-current={step === i + 1 ? 'step' : undefined}
                  >
                    {label}
                  </li>
                ))}
              </ol>
            ) : null}

            {step === 1 ? (
              <form ref={tripFormRef} className="panel-card" noValidate onSubmit={submitTrip}>
                <fieldset className="segmented">
                  <legend>What kind of trip?</legend>
                  {(['Holiday', 'Umrah'] as const).map((k) => (
                    <label key={k}>
                      <input type="radio" name="kind" value={k} checked={d.kind === k} onChange={() => pickKind(k)} />
                      <span>{k}</span>
                    </label>
                  ))}
                </fieldset>

                <div className="two trip-fields">
                  <PlacesInput
                    kind="air"
                    label="From"
                    name="from"
                    required
                    value={d.from}
                    onValueChange={(v) => set('from', v)}
                    exclude={d.to}
                  />
                  <PlacesInput
                    kind="air"
                    label="To"
                    name="to"
                    placeholder="City or code, e.g. DXB"
                    required
                    value={d.to}
                    onValueChange={(v) => set('to', v)}
                    exclude={d.from}
                  />
                  <label>
                    Going
                    <DateField
                      name="depart"
                      required
                      mustReturn
                      min={today || undefined}
                      value={d.depart}
                      till={d.back}
                      onRange={(start, end) => {
                        setError('');
                        setD((prev) => ({ ...prev, depart: start, back: end }));
                      }}
                    />
                  </label>
                  <label>
                    Coming back
                    <DateField
                      name="back"
                      required
                      min={d.depart || today || undefined}
                      value={d.back}
                      from={d.depart}
                      onChange={(v) => set('back', v)}
                    />
                  </label>
                  {counter('Adults (12+)', 'adults', 1, 9)}
                  {counter('Children (2 to 11)', 'children', 0, 8)}
                  {counter('Infants (under 2)', 'infants', 0, d.adults)}
                  <label>
                    Flight class
                    <select value={d.cabin} onChange={(e) => set('cabin', e.target.value as Draft['cabin'])}>
                      {CABINS.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="actions">
                  <button className="btn" type="submit">
                    Next: flight
                  </button>
                </div>
              </form>
            ) : null}

            {step === 2 && trip ? (
              <>
                {tripCard}
                <div className="panel-card">
                  <h2>Your flight</h2>
                  <div className="picks">
                    {optionRadio('flight', 'online', d.flightWay, <b>Pick a flight now</b>, (v) => set('flightWay', v as FlightWay))}
                    {optionRadio(
                      'flight',
                      'find',
                      d.flightWay,
                      <>
                        <b>Find me a flight</b>
                        <small>We choose a good flight and include it in your price.</small>
                      </>,
                      (v) => set('flightWay', v as FlightWay),
                    )}
                    {optionRadio('flight', 'have', d.flightWay, <b>I already have my ticket</b>, (v) => set('flightWay', v as FlightWay))}
                  </div>
                </div>
                {d.flightWay === 'online' ? (
                  <LiveFares
                    key={JSON.stringify(trip)}
                    trip={trip}
                    chosen={fare}
                    onList={setFlightsListed}
                    onChoose={(picked) => {
                      setFare(picked);
                      go(3);
                    }}
                  />
                ) : null}
                <BackNext onBack={() => go(1)} onNext={submitFlight} />
              </>
            ) : null}

            {step === 3 && trip ? (
              <>
                {tripCard}
                <div className="panel-card">
                  <h2>Your hotel</h2>
                  <div className="picks">
                    {hotels.map((p) => optionRadio('hotel', p.id, d.hotel, priced(p, ' per night'), (v) => set('hotel', v)))}
                    {optionRadio(
                      'hotel',
                      'own',
                      d.hotel,
                      <>
                        <b>{hotels.length ? 'Something else' : 'Find me a hotel'}</b>
                        <small>Tell us what you want and we send you choices with prices.</small>
                      </>,
                      (v) => set('hotel', v),
                    )}
                    {optionRadio('hotel', 'skip', d.hotel, <b>I don’t need a hotel</b>, (v) => set('hotel', v))}
                  </div>
                  {d.hotel === 'own' ? (
                    <div className="two">
                      <label>
                        Hotel level
                        <select value={d.stars} onChange={(e) => set('stars', e.target.value as Draft['stars'])}>
                          {STARS.map((s) => (
                            <option key={s}>{s}</option>
                          ))}
                        </select>
                      </label>
                      {d.kind === 'Umrah' ? (
                        <>
                          <label>
                            Distance from the Haram
                            <select value={d.haram} onChange={(e) => set('haram', e.target.value as Draft['haram'])}>
                              {HARAM.map((s) => (
                                <option key={s}>{s}</option>
                              ))}
                            </select>
                          </label>
                          <label>
                            Nights in Makkah
                            <input
                              type="number"
                              inputMode="numeric"
                              min={0}
                              max={60}
                              value={d.makkahNights}
                              onChange={(e) => set('makkahNights', e.target.value)}
                            />
                          </label>
                          <label>
                            Nights in Madinah
                            <input
                              type="number"
                              inputMode="numeric"
                              min={0}
                              max={60}
                              value={d.madinahNights}
                              onChange={(e) => set('madinahNights', e.target.value)}
                            />
                          </label>
                        </>
                      ) : null}
                      <label>
                        Hotel name or area (optional)
                        <input
                          maxLength={200}
                          placeholder={d.kind === 'Umrah' ? 'e.g. near Ibrahim Khalil Road' : 'e.g. near the beach'}
                          value={d.hotelNote}
                          onChange={(e) => set('hotelNote', e.target.value)}
                        />
                      </label>
                    </div>
                  ) : null}
                </div>
                <BackNext onBack={() => go(2)} onNext={submitHotel} />
              </>
            ) : null}

            {step === 4 && trip ? (
              <>
                {tripCard}
                <div className="panel-card">
                  <h2>Getting around</h2>
                  <div className="picks">
                    {rides.map((p) => optionRadio('ride', p.id, d.ride, priced(p), (v) => set('ride', v)))}
                    {QUICK_RIDES[d.kind].map((r) => optionRadio('ride', r, d.ride, <b>{r}</b>, (v) => set('ride', v)))}
                    {optionRadio('ride', 'skip', d.ride, <b>I don’t need transport</b>, (v) => set('ride', v))}
                  </div>
                  {d.ride && d.ride !== 'skip' && !rides.some((p) => p.id === d.ride) ? (
                    <label>
                      Anything we should know (optional)
                      <input
                        maxLength={200}
                        placeholder="e.g. 2 big bags each, child seat"
                        value={d.rideNote}
                        onChange={(e) => set('rideNote', e.target.value)}
                      />
                    </label>
                  ) : null}
                </div>
                <BackNext onBack={() => go(3)} onNext={submitRide} />
              </>
            ) : null}

            {step === 5 && trip ? (
              <>
                {tripCard}
                <div className="panel-card">
                  <h2>Visa and extras</h2>
                  {visas.length ? (
                    <fieldset className="addons">
                      <legend>Visas for {trip.to.replace(/\s*\(.*\)/, '')}</legend>
                      <div>
                        {visas.map((v) => (
                          <label key={v.id} className="check">
                            <input
                              type="checkbox"
                              checked={d.visas.includes(v.id)}
                              onChange={(e) =>
                                set('visas', e.target.checked ? [...d.visas, v.id] : d.visas.filter((x) => x !== v.id))
                              }
                            />
                            {v.title}, {formatPKR(v.price)} {v.group ? 'for the family' : 'each'}
                          </label>
                        ))}
                      </div>
                    </fieldset>
                  ) : null}
                  <label className="check">
                    <input type="checkbox" checked={d.needVisa} onChange={(e) => set('needVisa', e.target.checked)} />
                    {visas.length ? 'Not sure which visa? Tell me' : 'I need a visa, tell me which one'}
                  </label>
                  <AddOns options={EXTRAS[d.kind]} chosen={d.addOns} onChange={(next) => set('addOns', next)} />
                </div>
                <BackNext onBack={() => go(4)} onNext={() => go(6)} />
              </>
            ) : null}

            {step === 6 && trip ? (
              <>
                {tripCard}
                <form className="panel-card" noValidate onSubmit={submitReview}>
                  <h2>Check your package</h2>
                  <ul className="package-parts">
                    {parts.map((p, i) =>
                      p.title ? (
                        <li key={i}>
                          <span>{p.title}</span>
                          <b>{p.price ? formatPKR(p.price) : 'We send the price'}</b>
                        </li>
                      ) : null,
                    )}
                  </ul>
                  {knownTotal ? (
                    <p className="package-total">
                      Prices you can see now: <b>{formatPKR(knownTotal)}</b>
                      {unpriced ? ` plus ${unpriced} ${unpriced === 1 ? 'item' : 'items'} we price for you` : ''}
                    </p>
                  ) : null}
                  <p className="note">
                    These are listed prices, with one room for a hotel. Fares and hotel rates change, so we check each one and send you the final
                    price by email and under My account. Nothing is booked or charged until you agree.
                  </p>

                  <h2>How do we reach you?</h2>
                  <div className="two">
                    <label>
                      Lead traveller’s full name
                      <input
                        name="leadName"
                        required
                        maxLength={80}
                        autoComplete="name"
                        value={d.leadName}
                        onChange={(e) => set('leadName', e.target.value)}
                      />
                    </label>
                    <label>
                      Mobile / WhatsApp
                      <input
                        name="phone"
                        type="tel"
                        required
                        autoComplete="tel"
                        placeholder="03xx xxxxxxx"
                        value={d.phone}
                        onChange={(e) => set('phone', e.target.value)}
                      />
                    </label>
                  </div>
                  <label>
                    Anything else (optional)
                    <textarea
                      name="notes"
                      rows={3}
                      maxLength={500}
                      placeholder="Budget, special needs, room type…"
                      value={d.notes}
                      onChange={(e) => set('notes', e.target.value)}
                    />
                  </label>
                  <p className="note">
                    See our <Link href="/terms/" target="_blank">terms</Link> and{' '}
                    <Link href="/refund-policy/" target="_blank">refund policy</Link>.
                  </p>
                  <div className="actions">
                    <button type="button" className="btn ghost" onClick={() => go(5)}>
                      Back
                    </button>
                    <button type="submit" className="btn" disabled={sending}>
                      {sending ? 'Sending…' : 'Send my package'}
                    </button>
                  </div>
                </form>
              </>
            ) : null}

            {step === 7 && sentRef ? (
              <div className="panel-card center" role="status">
                <h2>Package sent</h2>
                <p>Your reference</p>
                <p className="ref">{sentRef}</p>
                <p className="note">We check every part and send your price. It will appear under My account.</p>
                <div className="actions middle">
                  <Link className="btn" href="/account/">
                    My account
                  </Link>
                  <button
                    type="button"
                    className="btn ghost"
                    onClick={() => {
                      setSentRef('');
                      go(1);
                    }}
                  >
                    Build another
                  </button>
                </div>
              </div>
            ) : null}
          </>
        )}

        <p ref={errorRef} className="error" role="alert">
          {error}
        </p>
      </div>
    </section>
  );
}
