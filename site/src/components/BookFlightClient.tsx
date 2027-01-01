'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { flagField } from '@/lib/form';
import { fareStops, fareTime, type Fare } from '@/lib/flights';
import { ArrivalTime, LiveFares } from './LiveFares';
import { AirlineLogo } from './AirlineLogo';
import { AddOns } from './AddOns';
import { addOnLine, FLIGHT_ADDONS } from '@/lib/addons';
import { asCustomer, getCustomerSession, myContact } from '@/lib/auth';
import { formatPKR, formatWeekdayDate, SITE, todayIso } from '@/lib/site';
import { newRef, request, type SupabaseError } from '@/lib/supabase';
import { CABINS, readTrip, travellerText, type ValidatedTrip } from '@/lib/trip';
import { PlacesInput } from './PlacesInput';
import { MultiCity } from './MultiCity';
import { addDays, DateField } from './Calendar';

const BOOK_DRAFT_KEY = 'tt-book-draft';

interface TravellerDetails {
  passengers: string[];
  phone: string;
  email: string;
  time: string;
  direct: boolean;
  notes: string;
  addOns: string[];
}

const NO_DETAILS: TravellerDetails = {
  passengers: [],
  phone: '',
  email: '',
  time: 'Any time',
  direct: false,
  notes: '',
  addOns: [],
};

const QUICK_DAYS: ReadonlyArray<readonly [string, number]> = [
  ['Today', 0],
  ['Tomorrow', 1],
  ['In 1 week', 7],
  ['In 1 month', 30],
];

export function BookFlightClient() {
  const searchParams = useSearchParams();
  // 1 trip, 2 flights, 3 travellers, 4 checkout, 5 sent
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [today, setToday] = useState('');
  const [signedInEmail, setSignedInEmail] = useState<string | null>(null);

  // Step 1 form state
  const [tripType, setTripType] = useState<'oneway' | 'return'>('oneway');
  // Several flights in one trip go to staff as a request: live fares cannot price them.
  const [multi, setMulti] = useState(false);
  const [from, setFrom] = useState('Karachi (KHI)');
  const [to, setTo] = useState('');
  const [depart, setDepart] = useState('');
  const [back, setBack] = useState('');
  const [adults, setAdults] = useState(1);
  const [children, setChildren] = useState(0);
  const [infants, setInfants] = useState(0);
  const [cabin, setCabin] = useState<(typeof CABINS)[number]>('Economy');
  const [paxOpen, setPaxOpen] = useState(false);

  // Validated trip + Step 2 details + Done state
  const [validatedTrip, setValidatedTrip] = useState<ValidatedTrip | null>(null);
  const [fare, setFare] = useState<Fare | null>(null);
  const [flightsListed, setFlightsListed] = useState(false);
  const [details, setDetails] = useState<TravellerDetails>(NO_DETAILS);
  const [sending, setSending] = useState(false);
  const [sentRef, setSentRef] = useState<{ ref: string; signedIn: boolean } | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  const searchFormRef = useRef<HTMLFormElement>(null);
  const paxRef = useRef<HTMLDetailsElement>(null);
  const progressRef = useRef<HTMLOListElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const tripRef = useRef<ValidatedTrip | null>(null);
  useEffect(() => {
    tripRef.current = validatedTrip;
  });

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- client-only values (today, session) are read after hydration
    setToday(todayIso());
    const syncAuth = () => setSignedInEmail(getCustomerSession()?.email ?? null);
    syncAuth();
    window.addEventListener('tt-auth', syncAuth);
    window.addEventListener('storage', syncAuth);
    return () => {
      window.removeEventListener('tt-auth', syncAuth);
      window.removeEventListener('storage', syncAuth);
    };
  }, []);

  // Their saved number, unless one is typed already.
  useEffect(() => {
    if (!signedInEmail) return;
    void myContact().then((me) => {
      if (me.phone) setDetails((prev) => (prev.phone ? prev : { ...prev, phone: me.phone! }));
    });
  }, [signedInEmail]);

  useEffect(() => {
    const qTrip = searchParams.get('trip');
    const qFrom = searchParams.get('from');
    const qTo = searchParams.get('to');
    const qDepart = searchParams.get('depart');
    const qBack = searchParams.get('back');
    const qCabin = searchParams.get('cabin');
    const qAdults = Number.parseInt(searchParams.get('adults') || '', 10);
    const qChildren = Number.parseInt(searchParams.get('children') || '', 10);
    const qInfants = Number.parseInt(searchParams.get('infants') || '', 10);

    // eslint-disable-next-line react-hooks/set-state-in-effect -- prefill the form from the URL query when it changes
    if (qTrip === 'return' || qTrip === 'oneway') setTripType(qTrip);
    if (qFrom) setFrom(qFrom);
    if (qTo) setTo(qTo);
    if (qDepart) setDepart(qDepart);
    if (qBack) setBack(qBack);
    if (qCabin && (CABINS as readonly string[]).includes(qCabin)) {
      setCabin(qCabin as (typeof CABINS)[number]);
    }
    if (qAdults >= 1 && qAdults <= 9) setAdults(qAdults);
    if (qChildren >= 0 && qChildren <= 9) setChildren(qChildren);
    if (qInfants >= 0 && qInfants <= 9) setInfants(qInfants);

    window.history.replaceState({ step: 1 }, '');

    // "Show flights" on the home page has already asked for the trip, so go straight to the list.
    if (searchParams.get('go') !== '1') return;
    const result = readTrip({
      trip: qTrip, from: qFrom, to: qTo, depart: qDepart, back: qBack, cabin: qCabin,
      adults: qAdults, children: qChildren, infants: qInfants,
    });
    if ('field' in result) {
      setError(result.error);
      return;
    }
    setValidatedTrip(result);
    setStep(2);
    window.history.pushState({ step: 2 }, '');
    // Bring the flights into view instead of leaving the visitor at the page heading.
    requestAnimationFrame(() => progressRef.current?.scrollIntoView({ block: 'start' }));
  }, [searchParams]);

  // Keep the half-filled request for this tab, so a refresh or accidental close does not lose it.
  const draftRestored = useRef(false);
  useEffect(() => {
    if (draftRestored.current) return;
    draftRestored.current = true;
    try {
      const raw = sessionStorage.getItem(BOOK_DRAFT_KEY);
      if (!raw) return;
      const d = JSON.parse(raw) as Record<string, unknown>;
      const str = (v: unknown) => (typeof v === 'string' ? v : '');
      const num = (v: unknown, min: number, max: number, fallback: number) =>
        typeof v === 'number' && v >= min && v <= max ? v : fallback;
      // sessionStorage can only be read after mount, so the draft has to be applied from an effect.
      const saved = d.details as Partial<TravellerDetails> | undefined;
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (saved && typeof saved === 'object') setDetails({ ...NO_DETAILS, ...saved });
      // The trip in a link wins over an old draft; the names and phone number above are still kept.
      if (searchParams.get('to')) return;
      if (d.tripType === 'return' || d.tripType === 'oneway') setTripType(d.tripType);
      if (str(d.from)) setFrom(str(d.from));
      setTo(str(d.to));
      setDepart(str(d.depart));
      setBack(str(d.back));
      setAdults(num(d.adults, 1, 9, 1));
      setChildren(num(d.children, 0, 9, 0));
      setInfants(num(d.infants, 0, 9, 0));
      if ((CABINS as readonly string[]).includes(str(d.cabin))) {
        setCabin(d.cabin as (typeof CABINS)[number]);
      }
    } catch {
      // storage blocked or old draft: start fresh
    }
  }, [searchParams]);

  useEffect(() => {
    try {
      if (sentRef) {
        sessionStorage.removeItem(BOOK_DRAFT_KEY);
        return;
      }
      sessionStorage.setItem(
        BOOK_DRAFT_KEY,
        JSON.stringify({ tripType, from, to, depart, back, adults, children, infants, cabin, details }),
      );
    } catch {
      // private browsing: no draft
    }
  }, [tripType, from, to, depart, back, adults, children, infants, cabin, details, sentRef]);

  useEffect(() => {
    const onPopState = (e: PopStateEvent) => {
      setError('');
      // Back from the "sent" page starts a new request, which is kept as a draft again.
      if (!tripRef.current) {
        setSentRef(null);
        setFare(null);
      }
      const target = e.state?.step;
      if (tripRef.current && (target === 1 || target === 2 || target === 3 || target === 4)) {
        setStep(target);
      } else {
        setStep(1);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (paxRef.current && !e.composedPath().includes(paxRef.current)) {
        setPaxOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPaxOpen(false);
    };
    document.addEventListener('click', onDocClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('click', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const say = (text: string) => {
    setError(text);
    requestAnimationFrame(() => errorRef.current?.scrollIntoView({ block: 'nearest' }));
  };

  // Anyone can search and see flights; booking (Travellers onwards) needs an account.
  const mustSignIn = !signedInEmail;
  // After signing in, come back to the same flight list.
  const signInHref = () => {
    const q = new URLSearchParams({ trip: tripType, from, to, depart, cabin, adults: String(adults), children: String(children), infants: String(infants), go: '1' });
    if (tripType === 'return' && back) q.set('back', back);
    return `/account/?next=${encodeURIComponent(`/book/?${q.toString()}`)}`;
  };

  const go = (nextStep: 1 | 2 | 3 | 4) => {
    setError('');
    window.history.pushState({ step: nextStep }, '');
    setStep(nextStep);
    requestAnimationFrame(() =>
      progressRef.current?.scrollIntoView({
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
        block: 'nearest',
      }),
    );
  };

  const adjustCount = (field: 'adults' | 'children' | 'infants', delta: number) => {
    if (field === 'adults') {
      const next = Math.max(1, Math.min(9, adults + delta));
      setAdults(next);
      if (infants > next) setInfants(next);
    } else if (field === 'children') {
      setChildren(Math.max(0, Math.min(9, children + delta)));
    } else {
      setInfants(Math.max(0, Math.min(adults, infants + delta)));
    }
  };

  const handleStep1Submit = (e: React.FormEvent) => {
    e.preventDefault();
    const result = readTrip({
      trip: tripType,
      from,
      to,
      depart,
      back: tripType === 'return' ? back : '',
      cabin,
      adults,
      children,
      infants,
    });
    if ('field' in result) {
      say(result.error);
      const el = searchFormRef.current?.elements.namedItem(result.field) as HTMLElement | null;
      if (el instanceof HTMLElement) flagField(el, result.error);
      else paxRef.current?.querySelector('summary')?.focus();
      return;
    }
    setValidatedTrip(result);
    setFare(null);
    go(2);
  };

  const setQuickDeparture = (days: number) => {
    const val = addDays(todayIso(), days);
    setDepart(val);
    if (back && back < val) setBack('');
    setError('');
  };

  const passengerLabels = validatedTrip
    ? [
        ...Array.from({ length: validatedTrip.adults }, (_, i) => `Adult ${i + 1} full name`),
        ...Array.from({ length: validatedTrip.children }, (_, i) => `Child ${i + 1} full name`),
        ...Array.from({ length: validatedTrip.infants }, (_, i) => `Infant ${i + 1} full name`),
      ]
    : [];

  const handleStep2Submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const cleaned = passengerLabels.map((_, i) => (details.passengers[i] || '').trim());
    setDetails((prev) => ({ ...prev, passengers: cleaned }));
    const missing = cleaned.findIndex((n) => !n);
    if (missing >= 0) {
      say('Enter every traveller’s name.');
      flagField(form.querySelectorAll('input[name="passenger"]')[missing], 'Enter this name.');
      return;
    }
    if (details.phone.replace(/\D/g, '').length < 10) {
      say('Enter a mobile number with at least 10 digits.');
      flagField(form.elements.namedItem('phone') as Element, 'At least 10 digits, like 0300 1234567.');
      return;
    }
    const emailField = form.elements.namedItem('email') as HTMLInputElement;
    if (!emailField.validity.valid) {
      say('Check the email address, or leave it empty.');
      flagField(emailField, 'Like name@example.com');
      return;
    }
    go(4);
  };

  const handleSendBooking = async () => {
    if (!validatedTrip || sending) return;
    setSending(true);
    setError('');

    const tripLabel = validatedTrip.trip === 'return' ? 'Round trip' : 'One way';
    const tripLegs = [
      ['Outward', validatedTrip.from, validatedTrip.to, validatedTrip.depart],
      ...(validatedTrip.trip === 'return'
        ? [['Return', validatedTrip.to, validatedTrip.from, validatedTrip.back]]
        : []),
    ];

    const emailVal = details.email || signedInEmail || '';
    const lines = [
      `FLIGHT REQUEST (${tripLabel})`,
      ...tripLegs.map(([name, f, t, d]) => `${name}: ${f} → ${t}, ${formatWeekdayDate(d)}`),
      `${travellerText(validatedTrip)} · ${validatedTrip.cabin}`,
      `Travellers: ${details.passengers.join(', ')}`,
      emailVal ? `Email: ${emailVal}` : '',
      !fare && details.time !== 'Any time' ? `Preferred time: ${details.time}` : '',
      !fare && details.direct ? 'Direct flights only' : '',
      fare
        ? `Chosen flight: ${fare.airline} ${fare.flightNumbers}, ${fareTime(fare.departs, validatedTrip.depart)} → ${fareTime(fare.arrives, validatedTrip.depart)}, ${fareStops(fare.stops)}. Online price when chosen: ${formatPKR(fare.price)}`
        : '',
      addOnLine(details.addOns),
      details.notes ? `Notes: ${details.notes}` : '',
    ].filter(Boolean);

    const ref = newRef();
    const signedIn = Boolean(getCustomerSession());

    try {
      if (signedIn) {
        await asCustomer('/rest/v1/bookings', {
          method: 'POST',
          prefer: 'return=minimal',
          body: {
            ref,
            product_type: 'flight',
            amount: 0,
            product_title: `Flight: ${validatedTrip.from} ${validatedTrip.trip === 'return' ? '⇄' : '→'} ${validatedTrip.to}`,
            travel_date: validatedTrip.depart,
            travellers: validatedTrip.adults + validatedTrip.children + validatedTrip.infants,
            lead_name: details.passengers[0],
            phone: details.phone,
            details: { lines: lines.slice(1) },
          },
        });
      } else {
        await request('/rest/v1/quote_requests', {
          method: 'POST',
          prefer: 'return=minimal',
          body: {
            ref,
            name: details.passengers[0],
            email: emailVal || null,
            service: 'Flight',
            phone: details.phone,
            details: lines.join('\n'),
          },
        });
      }
      setValidatedTrip(null);
      setDetails(NO_DETAILS);
      setSentRef({ ref, signedIn });
      setCopied(false);
      setStep(5);
    } catch (e) {
      const err = e as SupabaseError;
      if (signedIn && err.status === 401) {
        setSignedInEmail(null);
        say('Your sign-in expired. Sign in again from My account to send this.');
      } else if (/^(Too many requests|That request is too long|Please press send again)/.test(err.message)) {
        say(`Your request was not sent. ${err.message}.`);
      } else {
        say('Your request was not sent. Check your connection and try again, or call us.');
      }
    } finally {
      setSending(false);
    }
  };

  const resetWizard = () => {
    setValidatedTrip(null);
    setFare(null);
    setDetails(NO_DETAILS);
    setSentRef(null);
    setError('');
    setStep(1);
    window.history.replaceState({ step: 1 }, '');
  };

  const fullPax = adults + children >= 9;
  const paxSummary = `${travellerText({ adults, children, infants })} · ${cabin}`;

  const tripSummaryCard = validatedTrip ? (
    <div className="summary">
      <div>
        <b>
          {validatedTrip.from} {validatedTrip.trip === 'return' ? '⇄' : '→'} {validatedTrip.to}
        </b>
        <span>
          {validatedTrip.trip === 'return' ? 'Round trip' : 'One way'} ·{' '}
          {formatWeekdayDate(validatedTrip.depart)}
          {validatedTrip.back ? ` to ${formatWeekdayDate(validatedTrip.back)}` : ''} ·{' '}
          {travellerText(validatedTrip)} · {validatedTrip.cabin}
        </span>
      </div>
      <button type="button" className="btn ghost" onClick={() => go(1)}>
        Change trip
      </button>
    </div>
  ) : null;

  const tripButtons = (
    <fieldset className="segmented">
      <legend>Trip type</legend>
      <label>
        <input type="radio" name="trip" value="oneway" checked={!multi && tripType === 'oneway'} onChange={() => {
          setMulti(false);
          setTripType('oneway');
          setBack('');
        }} />
        <span>One way</span>
      </label>
      <label>
        <input type="radio" name="trip" value="return" checked={!multi && tripType === 'return'} onChange={() => {
          setMulti(false);
          setTripType('return');
        }} />
        <span>Round trip</span>
      </label>
      <label>
        <input type="radio" name="trip" value="multi" checked={multi} onChange={() => setMulti(true)} />
        <span>Multi-city</span>
      </label>
    </fieldset>
  );

  return (
    <section className="sec booking">
      <div className="wrap">
        <h1>Book a flight</h1>
        <p>Pick your flight and send your details. You pay only after we confirm the price.</p>
        <p id="who" className="note">
          {signedInEmail ? (
            <>
              Signed in as {signedInEmail}. This request will be saved to{' '}
              <Link href="/account/">your account</Link>.
            </>
          ) : (
            <>
              See flights and prices freely. You sign in only when you book.
            </>
          )}
        </p>

        <ol ref={progressRef} className="progress" hidden={multi}>
          {['Trip', 'Flights', 'Travellers', 'Review'].map((label, i) => (
            <li
              key={label}
              className={step > i + 1 ? 'done' : undefined}
              aria-current={step === i + 1 ? 'step' : undefined}
            >
              {label}
            </li>
          ))}
        </ol>

        <form
          ref={searchFormRef}
          id="search"
          className="panel-card"
          noValidate
          hidden={step !== 1 || multi}
          onSubmit={handleStep1Submit}
          onInput={() => setError('')}
        >
          {tripButtons}

          <div className="route">
            <PlacesInput
              kind="air"
              label="From"
              name="from"
              required
              value={from}
              onValueChange={setFrom}
              exclude={to}
            />
            <button
              type="button"
              className="swap"
              aria-label="Swap From and To"
              onClick={() => {
                setFrom(to);
                setTo(from);
              }}
            >
              ⇄
            </button>
            <PlacesInput
              kind="air"
              label="To"
              name="to"
              placeholder="City or code, e.g. DXB"
              required
              value={to}
              onValueChange={setTo}
              exclude={from}
            />
          </div>

          <div className="when">
            <label>
              Departure
              <DateField
                name="depart"
                required
                min={today || undefined}
                value={depart}
                till={back}
                onRange={(start, end) => {
                  setDepart(start);
                  setBack(end);
                  setTripType(end ? 'return' : 'oneway');
                }}
              />
            </label>

            <label hidden={tripType !== 'return'}>
              Return
              <DateField
                name="back"
                min={depart || today || undefined}
                required={tripType === 'return'}
                value={back}
                from={depart}
                onChange={setBack}
              />
            </label>

            <div className="pax-wrap">
              <span className="cap">Travellers and class</span>
              <details
                ref={paxRef}
                className="pax"
                open={paxOpen}
                onToggle={(e) => setPaxOpen(e.currentTarget.open)}
              >
                <summary>
                  <span>{paxSummary}</span>
                </summary>
                <div className="pax-menu">
                  <div className="stepper">
                    <span>
                      <b>Adults</b>
                      <small>12 years and over</small>
                    </span>
                    <span>
                      <button
                        type="button"
                        disabled={adults <= 1}
                        aria-label="Fewer adults"
                        onClick={() => adjustCount('adults', -1)}
                      >
                        −
                      </button>
                      <output>{adults}</output>
                      <button
                        type="button"
                        disabled={fullPax}
                        aria-label="More adults"
                        onClick={() => adjustCount('adults', 1)}
                      >
                        +
                      </button>
                    </span>
                  </div>

                  <div className="stepper">
                    <span>
                      <b>Children</b>
                      <small>2 to 11 years</small>
                    </span>
                    <span>
                      <button
                        type="button"
                        disabled={children <= 0}
                        aria-label="Fewer children"
                        onClick={() => adjustCount('children', -1)}
                      >
                        −
                      </button>
                      <output>{children}</output>
                      <button
                        type="button"
                        disabled={fullPax}
                        aria-label="More children"
                        onClick={() => adjustCount('children', 1)}
                      >
                        +
                      </button>
                    </span>
                  </div>

                  <div className="stepper">
                    <span>
                      <b>Infants</b>
                      <small>Under 2, on lap</small>
                    </span>
                    <span>
                      <button
                        type="button"
                        disabled={infants <= 0}
                        aria-label="Fewer infants"
                        onClick={() => adjustCount('infants', -1)}
                      >
                        −
                      </button>
                      <output>{infants}</output>
                      <button
                        type="button"
                        disabled={infants + 1 > adults}
                        aria-label="More infants"
                        onClick={() => adjustCount('infants', 1)}
                      >
                        +
                      </button>
                    </span>
                  </div>

                  <label>
                    Class
                    <select
                      name="cabin"
                      value={cabin}
                      onChange={(e) => setCabin(e.target.value as (typeof CABINS)[number])}
                    >
                      {CABINS.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button type="button" className="btn" onClick={() => setPaxOpen(false)}>
                    Done
                  </button>
                </div>
              </details>
            </div>
          </div>

          <div className="row quick">
            <span className="note">Quick departure:</span>
            {QUICK_DAYS.map(([label, d]) => (
              <button key={label} type="button" onClick={() => setQuickDeparture(d)}>
                {label}
              </button>
            ))}
          </div>

          <div className="actions">
            <button className="btn" type="submit">
              Show flights
            </button>
          </div>
        </form>

        {multi && step === 1 ? (
          <MultiCity today={today} className="panel-card" header={tripButtons} first={{ from, to, date: depart }} />
        ) : null}

        <div id="stage">
          {step === 2 && validatedTrip ? (
            <>
              {tripSummaryCard}
              <LiveFares
                key={JSON.stringify(validatedTrip)}
                trip={validatedTrip}
                chosen={fare}
                onList={setFlightsListed}
                onChoose={(picked) => {
                  setFare(picked);
                  go(3);
                }}
              />
              <div className="actions">
                <button type="button" className="btn ghost" onClick={() => go(1)}>
                  Back
                </button>
                {/* Plain until a flight is picked, so Select stays the main choice. */}
                <button type="button" className={fare || !flightsListed ? 'btn' : 'btn ghost'} onClick={() => go(3)}>
                  {fare || !flightsListed ? 'Continue' : 'Skip this step'}
                </button>
              </div>
            </>
          ) : null}

          {(step === 3 || step === 4) && validatedTrip && mustSignIn ? (
            <>
              {tripSummaryCard}
              <div className="panel-card center">
                <h2>Sign in to book this flight</h2>
                <p>You need an account to book. Our price, your payment and your ticket stay in My account.</p>
                <div className="actions middle">
                  <button type="button" className="btn ghost" onClick={() => go(2)}>
                    Back to flights
                  </button>
                  <Link className="btn" href={signInHref()}>
                    Sign in or register
                  </Link>
                </div>
              </div>
            </>
          ) : null}

          {step === 3 && validatedTrip && !mustSignIn ? (
            <>
              {tripSummaryCard}
              {fare ? (
                <div className="chosen-flight">
                  <AirlineLogo flightNumbers={fare.flightNumbers} icon={fare.logo} />
                  <span>
                    <b>
                      {fareTime(fare.departs, validatedTrip.depart)} →{' '}
                      <ArrivalTime time={fare.arrives} startDay={validatedTrip.depart} />
                    </b>
                    <small>
                      {fare.airline} · {fareStops(fare.stops)}
                    </small>
                  </span>
                  <b>{formatPKR(fare.price)}</b>
                  <button type="button" className="textlink mini" onClick={() => go(2)}>
                    Change flight
                  </button>
                </div>
              ) : null}
              <form className="panel-card" noValidate onSubmit={handleStep2Submit}>
                <h2>Who is travelling?</h2>
                <p className="note">Names exactly as on the passport or CNIC.</p>
                <div className="two">
                  {passengerLabels.map((label, i) => (
                    <label key={label}>
                      {label}
                      <input
                        name="passenger"
                        required
                        maxLength={80}
                        autoComplete={i ? 'off' : 'name'}
                        value={details.passengers[i] || ''}
                        onChange={(e) => {
                          const next = [...details.passengers];
                          next[i] = e.target.value;
                          setDetails((prev) => ({ ...prev, passengers: next }));
                        }}
                      />
                    </label>
                  ))}
                </div>

                <h2>How do we reach you?</h2>
                <div className="two">
                  <label>
                    Mobile / WhatsApp
                    <input
                      name="phone"
                      type="tel"
                      required
                      autoComplete="tel"
                      placeholder="03xx xxxxxxx"
                      value={details.phone}
                      onChange={(e) =>
                        setDetails((prev) => ({ ...prev, phone: e.target.value }))
                      }
                    />
                  </label>
                  <label>
                    Email (optional)
                    <input
                      name="email"
                      type="email"
                      autoComplete="email"
                      value={details.email || signedInEmail || ''}
                      onChange={(e) =>
                        setDetails((prev) => ({ ...prev, email: e.target.value }))
                      }
                    />
                  </label>
                </div>

                {/* The time and stops are already settled once a flight is picked. */}
                <h2>Preferences</h2>
                <div className="two">
                  {fare ? null : <label>
                    Preferred departure time
                    <select
                      name="time"
                      value={details.time}
                      onChange={(e) =>
                        setDetails((prev) => ({ ...prev, time: e.target.value }))
                      }
                    >
                      {['Any time', 'Morning', 'Afternoon', 'Evening', 'Night'].map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </label>}
                  <label>
                    Anything else (optional)
                    <input
                      name="notes"
                      maxLength={500}
                      placeholder="Airline, baggage, budget…"
                      value={details.notes}
                      onChange={(e) =>
                        setDetails((prev) => ({ ...prev, notes: e.target.value }))
                      }
                    />
                  </label>
                </div>

                {fare ? null : <label className="check">
                  <input
                    type="checkbox"
                    name="direct"
                    checked={details.direct}
                    onChange={(e) =>
                      setDetails((prev) => ({ ...prev, direct: e.target.checked }))
                    }
                  />
                  Direct flights only
                </label>}

                <AddOns
                  options={FLIGHT_ADDONS}
                  chosen={details.addOns}
                  onChange={(addOns) => setDetails((prev) => ({ ...prev, addOns }))}
                />

                <div className="actions">
                  <button type="button" className="btn ghost" onClick={() => go(2)}>
                    Back
                  </button>
                  <button type="submit" className="btn">
                    Check my request
                  </button>
                </div>
              </form>
            </>
          ) : null}

          {step === 4 && validatedTrip && !mustSignIn ? (
            <>
              {tripSummaryCard}
              <div className="panel-card">
                <h2>Check your request</h2>
                <div className="leg">
                  <b>Outward</b>
                  <span>
                    {validatedTrip.from} → {validatedTrip.to}
                  </span>
                  <span>{formatWeekdayDate(validatedTrip.depart)}</span>
                </div>
                {validatedTrip.trip === 'return' ? (
                  <div className="leg">
                    <b>Return</b>
                    <span>
                      {validatedTrip.to} → {validatedTrip.from}
                    </span>
                    <span>{formatWeekdayDate(validatedTrip.back)}</span>
                  </div>
                ) : null}

                <dl className="review">
                  <dt>Travellers</dt>
                  <dd>{details.passengers.join(', ')}</dd>
                  {fare ? (
                    <>
                      <dt>Flight</dt>
                      <dd>
                        {fare.airline} {fare.flightNumbers}, {fareTime(fare.departs, validatedTrip.depart)} →{' '}
                        <ArrivalTime time={fare.arrives} startDay={validatedTrip.depart} />
                      </dd>
                      <dt>Price seen online</dt>
                      <dd>
                        <b>{formatPKR(fare.price)}</b>
                        {validatedTrip.adults + validatedTrip.children + validatedTrip.infants > 1
                          ? ' for all travellers'
                          : ''}
                      </dd>
                    </>
                  ) : (
                    <>
                      <dt>Flight</dt>
                      <dd>Not chosen. We will find your flights and send you the fare.</dd>
                    </>
                  )}
                  <dt>Class</dt>
                  <dd>{validatedTrip.cabin}</dd>
                  <dt>Mobile</dt>
                  <dd>{details.phone}</dd>
                  {(details.email || signedInEmail) ? (
                    <>
                      <dt>Email</dt>
                      <dd>{details.email || signedInEmail}</dd>
                    </>
                  ) : null}
                  {fare ? null : (
                    <>
                      <dt>Preferred time</dt>
                      <dd>{details.time}</dd>
                      <dt>Stops</dt>
                      <dd>{details.direct ? 'Direct only' : 'Any'}</dd>
                    </>
                  )}
                  {details.addOns.length ? (
                    <>
                      <dt>Add-ons</dt>
                      <dd>{details.addOns.join(', ')}</dd>
                    </>
                  ) : null}
                  {details.notes ? (
                    <>
                      <dt>Notes</dt>
                      <dd>{details.notes}</dd>
                    </>
                  ) : null}
                </dl>

                <p className="note">
                  We check the seat and confirm the price by email or by phone. Nothing is booked
                  or charged until you agree. See our <Link href="/terms/" target="_blank">terms</Link> and{' '}
                  <Link href="/refund-policy/" target="_blank">refund policy</Link>.
                </p>

                <div className="actions">
                  <button type="button" className="btn ghost" onClick={() => go(3)}>
                    Edit travellers
                  </button>
                  <button
                    type="button"
                    className="btn"
                    disabled={sending}
                    onClick={() => void handleSendBooking()}
                  >
                    {sending ? 'Sending…' : 'Send request'}
                  </button>
                </div>
              </div>
            </>
          ) : null}

          {step === 5 && sentRef ? (
            <div className="panel-card center" role="status">
              <h2>Request sent</h2>
              <p>Your reference</p>
              <p className="ref">{sentRef.ref}</p>
              <p className="note">
                {sentRef.signedIn
                  ? 'Our price and your next step will appear under My account.'
                  : 'Keep it to check your request under Track booking.'}
              </p>
              <div className="actions middle">
                <button
                  type="button"
                  className="btn ghost"
                  onClick={() => {
                    void navigator.clipboard.writeText(sentRef.ref).then(() => setCopied(true));
                  }}
                >
                  {copied ? 'Copied' : 'Copy reference'}
                </button>
                <Link className="btn ghost" href={sentRef.signedIn ? '/account/' : '/track/'}>
                  {sentRef.signedIn ? 'My account' : 'Track booking'}
                </Link>
                <button type="button" className="btn ghost" onClick={resetWizard}>
                  New request
                </button>
              </div>
            </div>
          ) : null}
        </div>

        <p ref={errorRef} id="message" className="error" role="alert">
          {error}
        </p>

        <noscript>
          <p>
            Please{' '}
            <a href={SITE.wa('Salam TripnTravel. I need a flight.')}>send your trip on WhatsApp</a>.
          </p>
        </noscript>
      </div>
    </section>
  );
}
