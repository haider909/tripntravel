'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AIRLINES, formatShortDate, SITE, todayIso } from '@/lib/site';
import { newRef, request, trackEvent } from '@/lib/supabase';
import { PlacesInput } from './PlacesInput';
import { showDatePicker } from './PackageSection';

type TabId = 'flights' | 'hotels' | 'umrah' | 'visa' | 'tour' | 'status';

const TABS: ReadonlyArray<{ id: TabId; label: string }> = [
  { id: 'flights', label: 'Flights' },
  { id: 'hotels', label: 'Hotels' },
  { id: 'umrah', label: 'Umrah & Hajj' },
  { id: 'visa', label: 'Visa' },
  { id: 'tour', label: 'Tour' },
  { id: 'status', label: 'Flight status' },
];

type FieldDef =
  | {
      kind: 'select';
      label: string;
      name: string;
      options: ReadonlyArray<readonly [string, string]>;
    }
  | {
      kind: 'places';
      label: string;
      placeholder: string;
      placeKind: 'air' | 'city' | 'country';
      name?: string;
    }
  | {
      kind: 'date';
      label: string;
      name?: string;
    }
  | {
      kind: 'text';
      label: string;
      placeholder: string;
      name?: string;
    };

const LEAD_PANELS: ReadonlyArray<{
  id: 'hotels' | 'umrah' | 'visa' | 'tour';
  title: string;
  service: string;
  submitLabel: string;
  fields: FieldDef[];
}> = [
  {
    id: 'hotels',
    title: 'Hotels',
    service: 'Hotel',
    submitLabel: 'Get prices',
    fields: [
      { kind: 'places', label: 'City', placeholder: 'Makkah, Dubai, Istanbul…', placeKind: 'city' },
      { kind: 'date', label: 'Check-in' },
      { kind: 'text', label: 'Nights', placeholder: '3' },
      { kind: 'text', label: 'Rooms', placeholder: '1 room, 2 adults' },
    ],
  },
  {
    id: 'umrah',
    title: 'Umrah & Hajj',
    service: 'Umrah or Hajj',
    submitLabel: 'Get packages',
    fields: [
      { kind: 'text', label: 'Month', placeholder: 'Ramadan, March…' },
      { kind: 'places', label: 'Flying from', placeholder: 'Karachi', placeKind: 'city' },
      { kind: 'text', label: 'Days', placeholder: '15' },
      { kind: 'text', label: 'Travellers', placeholder: '4' },
    ],
  },
  {
    id: 'visa',
    title: 'Visa',
    service: 'Visa',
    submitLabel: 'Ask about this visa',
    fields: [
      { kind: 'places', label: 'Country', placeholder: 'Where you are going', placeKind: 'country' },
      { kind: 'text', label: 'Visa type', placeholder: 'Tourist / visit' },
      { kind: 'date', label: 'Travel date' },
      { kind: 'text', label: 'Travellers', placeholder: '1' },
    ],
  },
  {
    id: 'tour',
    title: 'Tour',
    service: 'Tour',
    submitLabel: 'Plan my tour',
    fields: [
      { kind: 'places', label: 'Destination', placeholder: 'Baku, Istanbul, Hunza…', placeKind: 'city' },
      { kind: 'text', label: 'Date', placeholder: 'Month or dates' },
      { kind: 'text', label: 'Days', placeholder: '7' },
      { kind: 'text', label: 'Travellers', placeholder: '2' },
    ],
  },
];

function readFlightsHistory(): Record<string, string[]> {
  if (typeof window === 'undefined') return {};
  try {
    return (JSON.parse(localStorage.getItem('tt-flights') || '{}') as Record<string, string[]>) || {};
  } catch {
    return {};
  }
}

export function QuoteBox() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<TabId>('flights');
  const [today, setToday] = useState('');

  // Flights tab state
  const [trip, setTrip] = useState<'oneway' | 'return'>('oneway');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [depart, setDepart] = useState('');
  const [back, setBack] = useState('');
  const [adults, setAdults] = useState('1');
  const [cabin, setCabin] = useState('Economy');

  // Lead panel submission status per panel
  const [sendingPanel, setSendingPanel] = useState<string | null>(null);
  const [panelReply, setPanelReply] = useState<Record<string, { ok: boolean; text: string }>>({});

  // Flight status state
  const [statusAirline, setStatusAirline] = useState(AIRLINES[0][2]);
  const [statusNumber, setStatusNumber] = useState('');
  const [recentFlights, setRecentFlights] = useState<Record<string, string[]>>({});

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- client-only values are read after hydration to avoid a server/client mismatch
    setToday(todayIso());
    setRecentFlights(readFlightsHistory());
  }, []);

  const airlineInfo = AIRLINES.find(([, , icao]) => icao === statusAirline) || AIRLINES[0];
  const recentNumbers = (recentFlights[statusAirline] || []).filter((n) => /^\d{1,4}$/.test(n));

  const handleFlightSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const query = new URLSearchParams({
      trip,
      from: from.trim() || 'Karachi (KHI)',
      to: to.trim(),
      depart,
      back: trip === 'return' ? back : '',
      adults,
      cabin,
    });
    router.push(`/book/?${query.toString()}`);
  };

  const handleLeadSubmit = async (
    e: React.FormEvent<HTMLFormElement>,
    panelId: string,
    service: string,
  ) => {
    e.preventDefault();
    const form = e.currentTarget;
    const details = [...form.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-label]')]
      .filter((i) => i.value.trim())
      .map((i) => {
        const label = i.dataset.label || '';
        if (i.type === 'date') return `${label}: ${formatShortDate(i.value)}`;
        if (i.tagName === 'SELECT') {
          const sel = i as HTMLSelectElement;
          return `${label}: ${sel.selectedOptions[0]?.dataset.en || sel.selectedOptions[0]?.text || sel.value}`;
        }
        return `${label}: ${i.value.trim()}`;
      });

    const leadName = (form.elements.namedItem('lead_name') as HTMLInputElement).value.trim();
    const leadPhone = (form.elements.namedItem('lead_phone') as HTMLInputElement).value.trim();

    setSendingPanel(panelId);
    let ref: string | null = null;
    let timedOutRef: string | null = null;
    const candidate = newRef();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      await request('/rest/v1/quote_requests', {
        method: 'POST',
        prefer: 'return=minimal',
        signal: controller.signal,
        body: {
          ref: candidate,
          name: leadName,
          phone: leadPhone,
          service,
          details: details.join('\n'),
        },
      });
      ref = candidate;
    } catch {
      // A timeout can happen after the server already saved the request, so it is not a plain failure.
      if (controller.signal.aborted) timedOutRef = candidate;
    } finally {
      clearTimeout(timer);
    }
    setSendingPanel(null);

    if (timedOutRef) {
      setPanelReply((prev) => ({
        ...prev,
        [panelId]: {
          ok: false,
          text: `This is taking longer than usual, so we cannot confirm it was sent. Your reference would be ${timedOutRef}. Check it under Track request in a minute before sending again, or call us.`,
        },
      }));
      return;
    }

    if (ref) {
      setPanelReply((prev) => ({
        ...prev,
        [panelId]: {
          ok: true,
          text: `Request sent. Your reference is ${ref}. We will contact you, and you can check it under Track request.`,
        },
      }));
      trackEvent('lead_sent');
      form.reset();
    } else {
      setPanelReply((prev) => ({
        ...prev,
        [panelId]: {
          ok: false,
          text: 'Not sent. Check your connection and try again, or call us.',
        },
      }));
    }
  };

  const handleStatusSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = statusNumber.replace(/\D/g, '').replace(/^0+/, '');
    if (!num) return;
    window.open(
      `https://www.flightaware.com/live/flight/${statusAirline}${num}`,
      '_blank',
      'noopener',
    );
    const all = { ...recentFlights };
    all[statusAirline] = [num, ...(all[statusAirline] || []).filter((n) => n !== num)].slice(0, 6);
    setRecentFlights(all);
    try {
      localStorage.setItem('tt-flights', JSON.stringify(all));
    } catch {
      // private browsing
    }
  };

  return (
    <div className="wrap">
      <div className="quote has-tabs">
        <div className="tabs" role="group" aria-label="What to book">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              data-tab={t.id}
              aria-pressed={activeTab === t.id}
              onClick={() => setActiveTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Flights panel */}
        <form
          className="panel"
          id="panel-flights"
          data-service="Flight"
          action={`https://wa.me/${SITE.phoneDigits}`}
          hidden={activeTab !== 'flights'}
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
            />

            <PlacesInput
              kind="air"
              label="To"
              name="to"
              data-label="To"
              placeholder="Jeddah, Dubai, Lahore…"
              value={to}
              onValueChange={setTo}
              required
            />

            <label>
              Depart
              <input
                name="depart"
                type="date"
                data-label="Depart"
                min={today || undefined}
                required
                value={depart}
                onClick={(e) => showDatePicker(e.currentTarget)}
                onChange={(e) => {
                  const val = e.target.value;
                  setDepart(val);
                  if (back && val && back < val) setBack('');
                }}
              />
            </label>

            <label hidden={trip !== 'return'}>
              Return
              <input
                name="back"
                type="date"
                data-label="Return"
                min={depart || today || undefined}
                required={trip === 'return'}
                value={back}
                onClick={(e) => showDatePicker(e.currentTarget)}
                onChange={(e) => setBack(e.target.value)}
              />
            </label>

            <label>
              Adults
              <select
                name="adults"
                data-label="Adults"
                value={adults}
                onChange={(e) => setAdults(e.target.value)}
              >
                {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                  <option key={n} value={String(n)} data-en={String(n)}>
                    {n}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Class
              <select
                name="cabin"
                data-label="Class"
                value={cabin}
                onChange={(e) => setCabin(e.target.value)}
              >
                <option value="Economy" data-en="Economy">
                  Economy
                </option>
                <option value="Premium economy" data-en="Premium economy">
                  Premium economy
                </option>
                <option value="Business" data-en="Business">
                  Business
                </option>
              </select>
            </label>

            <button className="btn" type="submit">
              Get fares
            </button>
          </div>
          <input type="hidden" name="text" value="Salam TripnTravel. Flight request." />
        </form>

        {/* Lead capture panels (Hotels, Umrah & Hajj, Visa, Tour) */}
        {LEAD_PANELS.map((panel) => {
          const reply = panelReply[panel.id];
          return (
            <form
              key={panel.id}
              className="panel"
              id={`panel-${panel.id}`}
              data-service={panel.service}
              action={`https://wa.me/${SITE.phoneDigits}`}
              hidden={activeTab !== panel.id}
              onSubmit={(e) => void handleLeadSubmit(e, panel.id, panel.service)}
            >
              <h2 className="panel-title">{panel.title}</h2>
              <div className="fields">
                {panel.fields.map((f) => {
                  if (f.kind === 'places') {
                    return (
                      <PlacesInput
                        key={f.label}
                        kind={f.placeKind}
                        label={f.label}
                        data-label={f.label}
                        placeholder={f.placeholder}
                      />
                    );
                  }
                  if (f.kind === 'date') {
                    return (
                      <label key={f.label}>
                        {f.label}
                        <input
                          type="date"
                          data-label={f.label}
                          min={today || undefined}
                          onClick={(e) => showDatePicker(e.currentTarget)}
                        />
                      </label>
                    );
                  }
                  if (f.kind === 'text') {
                    return (
                      <label key={f.label}>
                        {f.label}
                        <input
                          data-label={f.label}
                          placeholder={f.placeholder}
                          inputMode={['Nights', 'Days', 'Travellers'].includes(f.label) ? 'numeric' : undefined}
                        />
                      </label>
                    );
                  }
                  return null;
                })}

                <label>
                  Your name
                  <input
                    name="lead_name"
                    data-label="Name"
                    autoComplete="name"
                    maxLength={100}
                    required
                  />
                </label>

                <label>
                  Mobile / WhatsApp
                  <input
                    name="lead_phone"
                    data-label="Mobile"
                    type="tel"
                    autoComplete="tel"
                    maxLength={30}
                    placeholder="03xx xxxxxxx"
                    pattern="(\D*\d){10,}\D*"
                    title="At least 10 digits"
                    required
                  />
                </label>

                <button className="btn" type="submit" disabled={sendingPanel === panel.id}>
                  {panel.submitLabel}
                </button>
              </div>
              <input
                type="hidden"
                name="text"
                value={`Salam TripnTravel. ${panel.service} request.`}
              />
              {reply ? (
                <p className={reply.ok ? 'sent' : 'error'} role="status">
                  {reply.text}
                </p>
              ) : null}
            </form>
          );
        })}

        {/* Flight status panel */}
        <form
          className="panel"
          id="panel-status"
          data-status=""
          hidden={activeTab !== 'status'}
          onSubmit={handleStatusSubmit}
        >
          <h2 className="panel-title">Flight status</h2>
          <div className="fields">
            <label>
              Airline
              <select
                name="airline"
                translate="no"
                value={statusAirline}
                onChange={(e) => {
                  setStatusAirline(e.target.value);
                  setStatusNumber('');
                }}
              >
                {AIRLINES.map(([c, n, icao]) => (
                  <option key={icao} value={icao}>
                    {n} ({c})
                  </option>
                ))}
              </select>
            </label>

            <label>
              Flight number
              <input
                name="number"
                inputMode="numeric"
                maxLength={4}
                placeholder="e.g. 301"
                autoComplete="off"
                required
                value={statusNumber}
                onChange={(e) => setStatusNumber(e.target.value)}
              />
            </label>

            <label className="recent-flights" hidden={!recentNumbers.length}>
              Recently checked
              <select
                name="recent"
                translate="no"
                value=""
                onChange={(e) => {
                  if (e.target.value) setStatusNumber(e.target.value);
                }}
              >
                <option value="">Choose a flight</option>
                {recentNumbers.map((n) => (
                  <option key={n} value={n}>
                    {airlineInfo[1]} {n}
                  </option>
                ))}
              </select>
            </label>

            <button className="btn" type="submit">
              Check live status
            </button>
          </div>
          <p className="note">
            <a
              data-fleet=""
              href={`https://www.flightaware.com/live/fleet/${airlineInfo[2]}`}
              target="_blank"
              rel="noopener"
            >
              See {airlineInfo[1]} flights now
            </a>
          </p>
          <p className="note">
            Opens live times on FlightAware, a flight-tracking site. Check with the airline before
            you leave.
          </p>
        </form>

        <p className="note">
          Flights continue to our booking page. Other requests are sent to our team and you get a
          reference.
        </p>
      </div>
    </div>
  );
}
