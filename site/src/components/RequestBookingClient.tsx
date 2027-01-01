'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRevealOnChange } from './useReveal';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { flagField } from '@/lib/form';
import { asCustomer, getCustomerSession, myContact } from '@/lib/auth';
import { canBuy, cityPricesNow, isGroupPrice, seatsText, smallPicture, tripDays, type PackageRecord } from '@/lib/packages';
import { WasPrice } from './WasPrice';
import { formatPKR, formatShortDate, todayIso } from '@/lib/site';
import { newRef, request, type SupabaseError } from '@/lib/supabase';
import { DateField } from './Calendar';
import { usePayWays } from './PayWays';
import { CouponBox, type Coupon } from './CouponBox';
import { AddOns } from './AddOns';
import { addOnLine, PACKAGE_ADDONS } from '@/lib/addons';

const METHODS = [
  {
    name: 'Online bank transfer',
    text: 'Pay from your banking app after we confirm the total, then upload the receipt in My account.',
    ready: true,
    covers: ['Bank transfer', 'Raast'],
    logos: ['bank', 'raast'],
  },
  {
    name: 'JazzCash',
    text: 'Send to our JazzCash number after we confirm the total, then upload a screenshot in My account.',
    ready: true,
    covers: ['JazzCash'],
    logos: ['jazzcash'],
  },
  {
    name: 'Easypaisa',
    text: 'Send to our Easypaisa number after we confirm the total, then upload a screenshot in My account.',
    ready: true,
    covers: ['Easypaisa'],
    logos: ['easypaisa'],
  },
] as const;

interface OrderDraft {
  date: string;
  room: string;
  lead: string;
  phone: string;
  email: string;
  notes: string;
  travellers: number;
  /** Where the trip starts, for a package with a price for each city. */
  city: string;
}

/** What the customer typed is kept for this tab, so a refresh or a trip to another page does not lose it. */
const DRAFT_KEY = 'tt-request-draft';

function savedDraft(about: string): Partial<OrderDraft> {
  try {
    const kept = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || 'null') as { about: string; draft: OrderDraft } | null;
    if (!kept) return {};
    const { lead, phone, email, notes, travellers, date, room, city } = kept.draft;
    // Name and number suit any request. The rest only fits the one it was typed for.
    return kept.about === about ? { lead, phone, email, notes, travellers, date, room, city } : { lead, phone, email };
  } catch {
    return {};
  }
}

function ProgressBar({ step }: { step: 1 | 2 | 4 }) {
  return (
    <ol className="progress">
      {(['Details', 'Checkout', 'Done'] as const).map((label, i) => (
        <li
          key={label}
          className={i < step - 1 ? 'done' : undefined}
          aria-current={i === step - 1 ? 'step' : undefined}
        >
          {label}
        </li>
      ))}
    </ol>
  );
}

export function RequestBookingClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawPkg = searchParams.get('package') || '';
  const packageId = /^[0-9a-f-]{36}$/i.test(rawPkg) ? rawPkg : '';
  const about = (searchParams.get('about') || '').slice(0, 80);
  const hint = (searchParams.get('hint') || '').slice(0, 120);
  const wantsToBuy = searchParams.get('buy') === '1';
  const askedDate = searchParams.get('date') || '';
  // How many people were typed in a search box elsewhere on the site.
  const askedPeople = Math.min(50, Math.max(0, Number.parseInt(searchParams.get('people') || '', 10) || 0));

  const [today, setToday] = useState('');
  const [loading, setLoading] = useState(true);
  const [item, setItem] = useState<PackageRecord | null>(null);
  const [notFoundPkg, setNotFoundPkg] = useState(false);
  const [signedIn, setSignedIn] = useState(false);

  const [step, setStep] = useState<'form' | 'checkout' | 'done'>('form');
  const [draft, setDraft] = useState<OrderDraft>({
    date: '',
    room: 'Sharing',
    lead: '',
    phone: '',
    email: '',
    // A search box elsewhere on the site can fill in what was already asked.
    notes: (searchParams.get('details') || '').slice(0, 300),
    travellers: askedPeople || 1,
    city: '',
  });
  const [picked, setMethod] = useState('');
  // The page may be a minute old, so the saved ways to pay are asked for again.
  const [payNames, setPayNames] = useState<string[]>(usePayWays());
  const [coupon, setCoupon] = useState<Coupon | null>(null);
  const [addOns, setAddOns] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [doneData, setDoneData] = useState<{ ref: string; signedIn: boolean } | null>(null);
  const [error, setError] = useState('');
  const errorRef = useRef<HTMLParagraphElement>(null);
  useRevealOnChange(errorRef, error);

  const stageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- client-only values are read after hydration to avoid a server/client mismatch
    setToday(todayIso());
    let active = true;

    (async () => {
      const session = getCustomerSession();
      if (active) setSignedIn(Boolean(session));

      let loadedItem: PackageRecord | null = null;
      if (packageId) {
        try {
          const rows = await request<PackageRecord[]>(
            `/rest/v1/products?select=id,type,title,location,duration,price,old_price,departures,highlights,image_url,seats_left&active=eq.true&id=eq.${packageId}`,
          );
          loadedItem = rows[0] || null;
        } catch {
          loadedItem = null;
        }
        if (!loadedItem) {
          if (active) {
            setNotFoundPkg(true);
            setLoading(false);
          }
          return;
        }
      }

      const me = session ? await myContact() : {};

      if (!active) return;
      const openDates = (loadedItem?.departures || []).filter((d) => d >= todayIso()).sort();
      setItem(loadedItem);
      const cities = loadedItem ? cityPricesNow(loadedItem) : [];
      const kept = savedDraft(packageId || about);
      const keptDate = kept.date && openDates.includes(kept.date) ? kept.date : '';
      setDraft((prev) => ({
        ...prev,
        date: openDates.includes(askedDate) ? askedDate : keptDate || openDates[0] || '',
        room: loadedItem?.type === 'umrah' ? kept.room || 'Sharing' : '',
        lead: kept.lead || me.full_name || '',
        phone: kept.phone || me.phone || '',
        email: session?.email || kept.email || '',
        // What the link asks for wins over what was typed earlier.
        notes: prev.notes || kept.notes || '',
        travellers: askedPeople || kept.travellers || prev.travellers,
        city: cities.find((c) => c.city === kept.city)?.city || cities[0]?.city || '',
      }));
      setLoading(false);
    })();

    return () => {
      active = false;
    };
  }, [packageId, askedDate, askedPeople, about]);

  useEffect(() => {
    let live = true;
    request<string[]>('/rest/v1/rpc/pay_methods', { method: 'POST', body: {} })
      .then((names) => live && setPayNames(names?.length ? names : ['Bank transfer']))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (loading) return;
    try {
      if (step === 'done') sessionStorage.removeItem(DRAFT_KEY);
      else sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ about: packageId || about, draft }));
    } catch {
      // private browsing: nothing is kept
    }
  }, [loading, step, draft, packageId, about]);

  // The phone's or browser's Back button goes from the checkout to the form instead of leaving the page.
  useEffect(() => {
    const onPopState = () => {
      setError('');
      setStep((now) => (now === 'checkout' ? 'form' : now));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const futureDates = useMemo(
    () => (item?.departures || []).filter((d) => !today || d >= today).sort(),
    [item, today],
  );

  const subject = item ? item.title : about || 'Travel request';
  // Buying: the price is fixed now and the customer pays straight away, so they need an account.
  const buying = Boolean(wantsToBuy && item && today && canBuy(item, today));
  const cities = item ? cityPricesNow(item) : [];
  // The price for one person, from the chosen city when the package has a price for each.
  const each = cities.find((c) => c.city === draft.city)?.price ?? item?.price ?? 0;
  const eachBefore = item?.old_price && item.old_price > item.price ? Math.round((each * item.old_price) / item.price) : 0;
  const fullTotal = each * draft.travellers;
  // The database works this out again when the order is saved.
  const couponOff = buying && coupon ? Math.round((fullTotal * coupon.percent) / 100) : 0;
  const orderTotal = fullTotal - couponOff;
  // Only the ways to pay the agency has saved details for. Bank transfer while none are saved.
  const usable = METHODS.filter((m) => m.covers.some((name) => payNames.includes(name)));
  const methods = usable.length ? usable : METHODS.slice(0, 1);
  // Until the customer picks, the first method is chosen. Staff check every payment by hand.
  const method = methods.find((m) => m.name === picked)?.name || methods[0].name;
  const setTravellers = (n: number) => setDraft((p) => ({ ...p, travellers: Math.min(50, Math.max(1, n || 1)) }));
  const headingText = notFoundPkg
    ? 'Package not available'
    : step === 'done'
      ? buying
        ? 'Order placed'
        : 'Request sent'
      : step === 'checkout'
        ? 'Checkout'
        : item
          ? `${buying ? 'Buy' : 'Book'}: ${item.title}`
          : subject;

  const placeBooking = async (order: OrderDraft, payMethod?: string) => {
    const lines = [
      subject,
      item ? (buying ? `Bought online at ${formatPKR(each)} per person` : `Listed price: from ${formatPKR(each)}`) : '',
      order.city ? `Leaving from: ${order.city}` : '',
      order.date ? `Date: ${formatShortDate(order.date)}` : '',
      `Travellers: ${order.travellers}`,
      order.room ? `Room: ${order.room}` : '',
      payMethod ? `Payment method: ${payMethod}` : '',
      item ? addOnLine(addOns) : '',
      order.email || getCustomerSession()?.email ? `Email: ${order.email || getCustomerSession()?.email}` : '',
      order.notes ? `Notes: ${order.notes}` : '',
    ].filter(Boolean);

    setError('');
    setSubmitting(true);
    const ref = newRef();
    const isAuthed = Boolean(getCustomerSession());
    if (buying && !isAuthed) {
      setSignedIn(false);
      setSubmitting(false);
      return;
    }

    try {
      if (isAuthed) {
        await asCustomer('/rest/v1/bookings', {
          method: 'POST',
          prefer: 'return=minimal',
          body: {
            ref,
            // For a package type the database sets the price itself and asks for payment.
            product_type: buying && item ? item.type : 'custom',
            amount: 0,
            product_title: subject,
            travel_date: order.date || null,
            travellers: order.travellers,
            lead_name: order.lead,
            phone: order.phone,
            details: { lines, product_id: item?.id || null, ...(order.city ? { city: order.city } : {}), ...(buying && coupon ? { coupon: coupon.code } : {}) },
          },
        });
      } else {
        await request('/rest/v1/quote_requests', {
          method: 'POST',
          prefer: 'return=minimal',
          body: {
            ref,
            name: order.lead,
            email: order.email || null,
            service: item ? 'Package' : 'Request',
            phone: order.phone,
            details: lines.join('\n'),
          },
        });
      }
      setDoneData({ ref, signedIn: isAuthed });
      setStep('done');
      requestAnimationFrame(() => stageRef.current?.scrollIntoView({ block: 'nearest' }));
    } catch (e) {
      const err = e as SupabaseError;
      if (isAuthed && err.status === 401) {
        setError('Your sign-in expired. Please sign in again from My account.');
      } else if (/coupon code is not valid/.test(err.message)) {
        setCoupon(null);
        setError('That coupon code has stopped working, so it was removed. Check the new total and try again.');
      } else if (/^That departure date is not available/.test(err.message)) {
        setError('Not sent. That departure date is no longer available. Go back and pick another date, or call us.');
      } else if (/^Package not available/.test(err.message)) {
        setError('Not sent. This package is no longer offered. Please choose another one, or call us.');
      } else if (/^Please press send again/.test(err.message)) {
        setError('Not sent. Please press send again.');
      } else if (/^(Too many requests|That request is too long|Choose the city you leave from|This package needs a price from us first|Only \d+ seats? left|This group is fully booked)/.test(err.message)) {
        setError(`Not sent. ${err.message}.`);
      } else {
        setError('Not sent. Check your connection and try again, or call us.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleaned: OrderDraft = {
      ...draft,
      lead: draft.lead.trim(),
      phone: draft.phone.trim(),
      email: draft.email.trim(),
      notes: draft.notes.trim(),
      travellers: Math.min(50, Math.max(1, Number(draft.travellers) || 1)),
    };
    const fields = (e.currentTarget as HTMLFormElement).elements;
    if (!cleaned.lead) {
      setError('Enter your name.');
      flagField(fields.namedItem('lead') as Element, 'Enter your name.');
      return;
    }
    if (cleaned.phone.replace(/\D/g, '').length < 10) {
      setError('Enter a mobile number with at least 10 digits.');
      flagField(fields.namedItem('phone') as Element, 'At least 10 digits, like 0300 1234567.');
      return;
    }
    const seats = item?.seats_left;
    if (buying && item && typeof seats === 'number' && cleaned.travellers > seats) {
      setError(`${seatsText(item)} in this group. Lower the number of travellers, or call us.`);
      return;
    }
    setDraft(cleaned);
    if (item) {
      window.history.pushState({ checkout: true }, '');
      setStep('checkout');
      requestAnimationFrame(() => stageRef.current?.scrollIntoView({ block: 'start' }));
    } else {
      void placeBooking(cleaned);
    }
  };

  // Hotel and transport prices are per night or per trip, so they are not multiplied by travellers.
  const perPerson = item
    ? item.type !== 'hotel' && item.type !== 'transport' && !isGroupPrice(item)
    : true;

  const nextUrl =
    typeof window !== 'undefined'
      ? encodeURIComponent(window.location.pathname + window.location.search)
      : encodeURIComponent('/request/');

  return (
    <section className="sec booking">
      <div className="wrap">
        <h1 id="request-title">{headingText}</h1>

        <div ref={stageRef} id="stage">
          {loading ? (
            <p className="note">Loading…</p>
          ) : notFoundPkg ? (
            <>
              <p>This package could not be loaded. It may no longer be offered.</p>
              <Link className="btn" href="/packages/">
                See packages
              </Link>
            </>
          ) : buying && !signedIn && item ? (
            <div className="panel-card center">
              <p className="total">
                {cities.length ? <small>From</small> : null} {formatPKR(item.price)} <small>per person</small>
              </p>
              <WasPrice p={item} />
              <p>Sign in or register to buy. Your order, payment and documents stay in My account.</p>
              <div className="actions middle">
                <Link className="btn" href={`/account/?next=${nextUrl}`}>
                  Sign in to buy
                </Link>
              </div>
            </div>
          ) : step === 'form' ? (
            <>
              {item ? <ProgressBar step={1} /> : null}
              <form className="panel-card" onSubmit={handleFormSubmit}>
                {item ? (
                  <p>
                    <b>{buying ? `${formatPKR(each)} per person` : `From ${formatPKR(each)}`}</b>{' '}
                    {[item.location, item.duration].filter(Boolean).join(' · ')}{' '}
                    <WasPrice p={{ price: each, old_price: eachBefore || null }} />
                  </p>
                ) : null}
                {item && seatsText(item) ? (
                  <p className="note">
                    {item.seats_left === 0 ? 'This group is fully booked. Send a request and we will tell you if a seat opens.' : seatsText(item)}
                  </p>
                ) : null}

                <div className="two">
                  {futureDates.length ? (
                    <label>
                      Departure date
                      <DateField
                        name="date"
                        required
                        dates={futureDates}
                        days={tripDays(item?.duration ?? null) ?? undefined}
                        price={buying && item ? each : undefined}
                        value={draft.date}
                        onChange={(date) => setDraft((p) => ({ ...p, date }))}
                      />
                    </label>
                  ) : (
                    <label>
                      Travel date (if you know it)
                      <DateField
                        name="date"
                        min={today || undefined}
                        value={draft.date}
                        onChange={(date) => setDraft((p) => ({ ...p, date }))}
                      />
                    </label>
                  )}

                  <div className="field">
                    <span id="travellers-label">Number of travellers</span>
                    <div className="qty" role="group" aria-labelledby="travellers-label">
                      <button
                        type="button"
                        aria-label="One traveller less"
                        disabled={draft.travellers <= 1}
                        onClick={() => setTravellers(draft.travellers - 1)}
                      >
                        −
                      </button>
                      <output aria-live="polite">{draft.travellers}</output>
                      <button
                        type="button"
                        aria-label="One traveller more"
                        disabled={draft.travellers >= 50}
                        onClick={() => setTravellers(draft.travellers + 1)}
                      >
                        +
                      </button>
                    </div>
                  </div>

                  {cities.length ? (
                    <label>
                      Leaving from
                      <select
                        name="city"
                        value={draft.city}
                        onChange={(e) => setDraft((p) => ({ ...p, city: e.target.value }))}
                      >
                        {cities.map((c) => (
                          <option key={c.city} value={c.city}>
                            {c.city}: {formatPKR(c.price)}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : null}

                  {item?.type === 'umrah' ? (
                    <label>
                      Room
                      <select
                        name="room"
                        value={draft.room}
                        onChange={(e) => setDraft((p) => ({ ...p, room: e.target.value }))}
                      >
                        {(buying ? ['Sharing'] : ['Sharing', 'Quad', 'Triple', 'Double']).map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : null}

                  <label>
                    Your full name (as on passport)
                    <input
                      name="lead"
                      required
                      maxLength={80}
                      autoComplete="name"
                      value={draft.lead}
                      onChange={(e) => setDraft((p) => ({ ...p, lead: e.target.value }))}
                    />
                  </label>

                  <label>
                    Mobile
                    <input
                      name="phone"
                      type="tel"
                      required
                      maxLength={30}
                      autoComplete="tel"
                      placeholder="03xx xxxxxxx"
                      value={draft.phone}
                      onChange={(e) => setDraft((p) => ({ ...p, phone: e.target.value }))}
                    />
                  </label>

                  <label>
                    Email (optional)
                    <input
                      name="email"
                      type="email"
                      maxLength={120}
                      autoComplete="email"
                      value={draft.email}
                      onChange={(e) => setDraft((p) => ({ ...p, email: e.target.value }))}
                    />
                  </label>
                </div>

                <label>
                  {item ? 'Other traveller names or notes (optional)' : 'What do you need?'}
                  <textarea
                    name="notes"
                    rows={3}
                    maxLength={600}
                    required={!item}
                    placeholder={hint}
                    value={draft.notes}
                    onChange={(e) => setDraft((p) => ({ ...p, notes: e.target.value }))}
                  />
                </label>

                {item && (item.type === 'umrah' || item.type === 'tour') ? (
                  <AddOns options={PACKAGE_ADDONS} chosen={addOns} onChange={setAddOns} />
                ) : null}

                {buying && item?.type === 'umrah' ? (
                  <p className="note">
                    This price is for a sharing room. For another room,{' '}
                    <Link href={`/request/?package=${item.id}`}>ask for a price</Link>.
                  </p>
                ) : null}
                {buying && item && cities.length ? (
                  <p className="note">
                    Flying from another city? <Link href={`/request/?package=${item.id}`}>Ask for a price</Link>.
                  </p>
                ) : null}
                <p className="note">{buying ? 'You pay after placing the order.' : 'Nothing is charged now.'}</p>
                {!signedIn ? (
                  <p className="note">
                    <Link href={`/account/?next=${nextUrl}`}>Sign in or register</Link> to
                    send this.
                  </p>
                ) : null}

                <div className="actions">
                  <button
                    type="button"
                    className="btn ghost"
                    onClick={() =>
                      window.history.length > 1
                        ? window.history.back()
                        : router.push('/')
                    }
                  >
                    Back
                  </button>
                  <button type="submit" className="btn" disabled={submitting}>
                    {submitting ? 'Sending…' : item ? 'Continue to checkout' : 'Send request'}
                  </button>
                </div>
              </form>
            </>
          ) : step === 'checkout' && item ? (
            <>
              <ProgressBar step={2} />
              <div className="checkout">
                <form
                  className="checkout-pay"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void placeBooking(draft, method);
                  }}
                >
                  <section className="checkout-box">
                    <div className="checkout-box-head">
                      <h2>Your details</h2>
                      <button
                        type="button"
                        className="textlink mini"
                        onClick={() => window.history.back()}
                      >
                        Edit
                      </button>
                    </div>
                    <p>
                      <b>{draft.lead}</b>
                      <span>{[draft.phone, draft.email].filter(Boolean).join(' · ')}</span>
                    </p>
                  </section>

                  <h2>{buying ? 'How would you like to pay?' : 'How will you pay later?'}</h2>
                  <div className="pay-list" role="radiogroup" aria-label="Payment method">
                    {methods.map((m) => {
                      const ready = m.ready;
                      const chosen = method === m.name;
                      const text = buying ? m.text.replace(' after we confirm the total', '') : m.text;
                      return (
                        <label key={m.name} className={`pay-row${chosen ? ' on' : ''}${ready ? '' : ' off'}`}>
                          <input
                            type="radio"
                            name="method"
                            value={m.name}
                            checked={chosen}
                            disabled={!ready}
                            onChange={() => setMethod(m.name)}
                          />
                          <b>{m.name}</b>
                          <span className="pay-logos" aria-hidden="true">
                            {m.logos.filter((_, i) => payNames.includes(m.covers[i])).map((file) => (
                              <img key={file} src={`/img/pay/${file}.webp`} alt="" />
                            ))}
                          </span>
                          {chosen || !ready ? <small>{text}</small> : null}
                        </label>
                      );
                    })}
                  </div>

                  <p className="note">
                    By continuing you agree to our <Link href="/terms/" target="_blank">terms</Link> and{' '}
                    <Link href="/refund-policy/" target="_blank">refund policy</Link>.
                  </p>
                  <button type="submit" className="btn pay-now" disabled={submitting}>
                    {submitting
                      ? 'Sending…'
                      : !buying
                        ? 'Place booking'
                        : `Place order · ${formatPKR(orderTotal)}`}
                  </button>
                  <p className="secure">
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                      <rect x="5" y="11" width="14" height="10" rx="2" />
                      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                    </svg>
                    {!buying
                      ? 'Nothing is charged now.'
                      : 'Next: pay from your phone and upload the receipt in My account.'}
                  </p>
                </form>

                <aside className="checkout-summary" aria-label="Your order">
                  <div className="summary-item">
                    {item.image_url ? (
                      <span className="summary-pic">
                        <img src={smallPicture(item.image_url)} alt="" />
                      </span>
                    ) : null}
                    <div>
                      <b>{item.title}</b>
                      <small>{[item.location, item.duration].filter(Boolean).join(' · ')}</small>
                    </div>
                  </div>
                  <ul className="summary-chips">
                    {draft.date ? <li>{formatShortDate(draft.date)}</li> : null}
                    <li>
                      {draft.travellers} {draft.travellers === 1 ? 'traveller' : 'travellers'}
                    </li>
                    {draft.city ? <li>From {draft.city}</li> : null}
                    {draft.room ? <li>{draft.room} room</li> : null}
                    {addOns.map((name) => (
                      <li key={name}>+ {name}</li>
                    ))}
                  </ul>
                  {buying ? <CouponBox coupon={coupon} onChange={setCoupon} /> : null}
                  <dl className="summary-sums">
                    <dt>
                      {perPerson ? `${formatPKR(each)} × ${draft.travellers}` : 'Listed price'}
                    </dt>
                    <dd>{formatPKR(perPerson ? fullTotal : each)}</dd>
                    {perPerson && eachBefore ? (
                      <>
                        <dt className="summary-save">You save</dt>
                        <dd className="summary-save">{formatPKR((eachBefore - each) * draft.travellers)}</dd>
                      </>
                    ) : null}
                    {couponOff ? (
                      <>
                        <dt className="summary-save">Coupon {coupon?.code}</dt>
                        <dd className="summary-save">− {formatPKR(couponOff)}</dd>
                      </>
                    ) : null}
                    {perPerson ? (
                      <>
                        <dt className="summary-total">{buying ? 'Total' : 'Estimated total'}</dt>
                        <dd className="summary-total">{formatPKR(orderTotal)}</dd>
                      </>
                    ) : null}
                  </dl>
                  <p className="note">
                    {!perPerson
                      ? item.type === 'hotel'
                        ? 'This price is for one night. We will confirm the total for your dates.'
                        : item.type === 'transport'
                          ? 'The price depends on your route and date. We will confirm the total.'
                          : 'This price depends on your family size. We will confirm the total.'
                      : buying
                        ? 'Your booking is confirmed after we check your payment and seats. Your receipt is then emailed to you.'
                        : 'This is the starting price. Nothing is charged until you accept the confirmed total.'}
                  </p>
                </aside>
              </div>
            </>
          ) : doneData ? (
            <>
              <ProgressBar step={4} />
              <div className="panel-card center" role="status">
                <p>Your reference</p>
                <p className="ref">{doneData.ref}</p>
                <p>
                  {buying
                    ? `Pay ${formatPKR(orderTotal)} in My account and upload your receipt. If our payment details are not shown there yet, we will send them shortly.`
                    : doneData.signedIn
                    ? 'We will check availability and add the confirmed price and our bank details under My account. Pay there and upload your receipt.'
                    : 'Our team will contact you. Keep this reference to check your request under Track booking.'}
                </p>
                <div className="actions middle">
                  <Link className="btn" href={doneData.signedIn ? '/account/' : '/track/'}>
                    {buying ? 'Pay now' : doneData.signedIn ? 'My account' : 'Track booking'}
                  </Link>
                  <Link className="btn ghost" href="/">
                    Home
                  </Link>
                </div>
              </div>
            </>
          ) : null}
        </div>

        <p ref={errorRef} id="message" className="error" role="alert">
          {error}
        </p>
      </div>
    </section>
  );
}
