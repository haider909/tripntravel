'use client';

import React, { useState } from 'react';
import {
  blankSegment,
  MAX_FLIGHTS,
  MAX_PEOPLE,
  pagesToPdf,
  pageToJpeg,
  renderTicket,
  splitArrival,
  ticketFromBooking,
  type TicketData,
  type TicketSegment,
} from '@/lib/eticket';
import { chosenFlight } from '@/lib/flights';
import type { StaffBookingRow } from './types';

export function ETicketBuilder({
  booking,
  busy,
  onPublish,
}: {
  booking: StaffBookingRow;
  busy: boolean;
  onPublish: (pdf: Blob, images: Blob[]) => Promise<void>;
}) {
  const [data, setData] = useState<TicketData>(() =>
    ticketFromBooking(booking.ref, booking.details?.lines, booking.lead_name),
  );
  const [working, setWorking] = useState<'' | 'preview' | 'publish'>('');
  const [error, setError] = useState('');

  const setSeg = (i: number, patch: Partial<TicketSegment>) =>
    setData((d) => ({
      ...d,
      segments: d.segments.map((s, idx) => (idx === i ? { ...s, ...patch } : s)),
    }));

  // With more than an outward and a return flight, or a multi-city trip, the flights are numbered.
  const numbered = (list: TicketSegment[]) =>
    list.length > 2 || (list.length > 1 && list.some((s) => s.label.startsWith('Flight')))
      ? list.map((s, i) => ({ ...s, label: `Flight ${i + 1}` }))
      : list;

  const addFlight = () =>
    setData((d) => {
      const last = d.segments[d.segments.length - 1];
      const next = d.segments.length === 1 && last.label === 'Outward'
        ? { ...blankSegment('Return'), from: last.to, to: last.from, airline: last.airline }
        : { ...blankSegment('Flight'), from: last.to, airline: last.airline };
      return { ...d, segments: numbered([...d.segments, next]) };
    });

  const removeFlight = (i: number) =>
    setData((d) => ({ ...d, segments: numbered(d.segments.filter((_, idx) => idx !== i)) }));

  const setArrival = (i: number, time: string, later: number) =>
    setSeg(i, { arrives: later ? `${time} +${later}` : time });

  const check = (): string => {
    if (!data.pnr.trim()) return 'Enter the airline booking code (PNR).';
    const names = data.passengers.filter((p) => p.trim()).length;
    if (!names) return 'Add at least one passenger.';
    if (names > MAX_PEOPLE) return `One ticket file fits up to ${MAX_PEOPLE} passengers. Make a second ticket for the others.`;
    for (const s of data.segments) {
      if (!s.date.trim()) return `Enter the date of the ${s.label.toLowerCase()}${s.label.startsWith('Flight') ? '' : ' flight'}.`;
      if (!s.from.trim() || !s.to.trim() || !s.airline.trim() || !s.flightNo.trim() || !s.departs.trim()) {
        return `Fill in the route, airline, flight number and departure time for the ${s.label.toLowerCase()}${s.label.startsWith('Flight') ? '' : ' flight'}.`;
      }
    }
    return '';
  };

  const build = async () => {
    const clean: TicketData = {
      ...data,
      passengers: data.passengers.map((p) => p.trim()).filter(Boolean),
    };
    const pages = await renderTicket(clean);
    // The ticket page in the email shows the first four pages as pictures; the PDF always has all of them.
    return { pdf: pagesToPdf(pages), images: await Promise.all(pages.slice(0, 4).map(pageToJpeg)) };
  };

  const preview = async () => {
    setError('');
    const problem = check();
    if (problem) return setError(problem);
    // The tab opens on the tap itself: iPads and iPhones refuse one that opens after the ticket is drawn.
    const tab = window.open('', '_blank');
    setWorking('preview');
    try {
      const { pdf } = await build();
      const address = URL.createObjectURL(pdf);
      if (tab) {
        tab.opener = null;
        tab.location.href = address;
      } else {
        // No new tab allowed: save the file instead.
        const link = document.createElement('a');
        link.href = address;
        link.download = `${data.ref || 'ticket'}-preview.pdf`;
        link.click();
      }
      setTimeout(() => URL.revokeObjectURL(address), 60000);
    } catch {
      tab?.close();
      setError('The preview could not be made.');
    } finally {
      setWorking('');
    }
  };

  const publish = async () => {
    setError('');
    const problem = check();
    if (problem) return setError(problem);
    setWorking('publish');
    try {
      const { pdf, images } = await build();
      await onPublish(pdf, images);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The ticket could not be sent.');
    } finally {
      setWorking('');
    }
  };

  const disabled = busy || working !== '';
  const prefilled = Boolean(chosenFlight(booking.details?.lines || []));

  return (
    <div className="eticket-builder">
      <label>
        Airline booking code (PNR)
        <input
          maxLength={20}
          value={data.pnr}
          onChange={(e) => setData((d) => ({ ...d, pnr: e.target.value.toUpperCase() }))}
        />
      </label>
      <label>
        Passengers (one per line, as on the passport)
        <textarea
          rows={Math.min(6, Math.max(2, data.passengers.length))}
          value={data.passengers.join('\n')}
          onChange={(e) => setData((d) => ({ ...d, passengers: e.target.value.split('\n') }))}
        />
      </label>
      {data.segments.map((s, i) => (
        <fieldset key={i} className="eticket-seg">
          <legend>{s.label}</legend>
          {i === 0 && prefilled ? (
            <p className="note">Filled in from the flight the customer picked. Check it against the airline&apos;s ticket.</p>
          ) : null}
          <div className="two">
            <label>
              From
              <input value={s.from} placeholder="Karachi (KHI)" onChange={(e) => setSeg(i, { from: e.target.value })} />
            </label>
            <label>
              To
              <input value={s.to} placeholder="Quetta (UET)" onChange={(e) => setSeg(i, { to: e.target.value })} />
            </label>
            <label>
              Date
              <input value={s.date} placeholder="Sun, 10 Jan 2027" onChange={(e) => setSeg(i, { date: e.target.value })} />
            </label>
            <label>
              Airline
              <input value={s.airline} placeholder="PIA" onChange={(e) => setSeg(i, { airline: e.target.value })} />
            </label>
            <label>
              Flight number
              <input value={s.flightNo} placeholder="PK 301" onChange={(e) => setSeg(i, { flightNo: e.target.value })} />
            </label>
            <label>
              Departs
              <input value={s.departs} placeholder="14:30" onChange={(e) => setSeg(i, { departs: e.target.value })} />
            </label>
            <label>
              Arrives
              <input
                value={splitArrival(s.arrives)[0]}
                placeholder="16:10"
                onChange={(e) => setArrival(i, e.target.value, splitArrival(s.arrives)[1])}
              />
            </label>
            <label>
              Arrival day
              <select
                value={splitArrival(s.arrives)[1]}
                onChange={(e) => setArrival(i, splitArrival(s.arrives)[0], Number(e.target.value))}
              >
                <option value={0}>Same day</option>
                <option value={1}>Next day (+1)</option>
                <option value={2}>Two days later (+2)</option>
              </select>
            </label>
          </div>
          {data.segments.length > 1 ? (
            <button type="button" className="btn ghost" disabled={disabled} onClick={() => removeFlight(i)}>
              Remove this flight
            </button>
          ) : null}
        </fieldset>
      ))}
      {data.segments.length < MAX_FLIGHTS ? (
        <p>
          <button type="button" className="btn ghost" disabled={disabled} onClick={addFlight}>
            {data.segments.length === 1 && data.segments[0].label === 'Outward' ? 'Add a return flight' : 'Add another flight'}
          </button>
        </p>
      ) : null}
      <div className="two">
        <label>
          Class
          <input value={data.cabin} onChange={(e) => setData((d) => ({ ...d, cabin: e.target.value }))} />
        </label>
        <label>
          Baggage
          <input
            value={data.baggage}
            placeholder="30 kg checked + 7 kg hand"
            onChange={(e) => setData((d) => ({ ...d, baggage: e.target.value }))}
          />
        </label>
      </div>
      <label>
        Notes (optional)
        <input maxLength={90} value={data.notes} onChange={(e) => setData((d) => ({ ...d, notes: e.target.value }))} />
      </label>
      <p className="error" role="alert">
        {error}
      </p>
      <div className="actions">
        <button type="button" className="btn ghost" disabled={disabled} onClick={() => void preview()}>
          {working === 'preview' ? 'Please wait…' : 'Preview PDF'}
        </button>
        <button type="button" className="btn" disabled={disabled} onClick={() => void publish()}>
          {working === 'publish' ? 'Please wait…' : 'Create ticket, send and confirm'}
        </button>
      </div>
    </div>
  );
}
