'use client';

import React, { useState } from 'react';
import {
  canvasToJpeg,
  canvasToPdf,
  renderTicket,
  ticketFromBooking,
  type TicketData,
  type TicketSegment,
} from '@/lib/eticket';
import type { StaffBookingRow } from './types';

export function ETicketBuilder({
  booking,
  busy,
  onPublish,
}: {
  booking: StaffBookingRow;
  busy: boolean;
  onPublish: (pdf: Blob, image: Blob) => Promise<void>;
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

  const check = (): string => {
    if (!data.pnr.trim()) return 'Enter the airline booking code (PNR).';
    const names = data.passengers.filter((p) => p.trim()).length;
    if (!names) return 'Add at least one passenger.';
    // The ticket has room for 6 passengers and 2 flights; more would be cut off without warning.
    if (names > 6) return 'One ticket fits up to 6 passengers. Make a second ticket for the others.';
    if (data.segments.length > 2) return 'One ticket fits up to 2 flights. Make a second ticket for the others.';
    for (const s of data.segments) {
      if (!s.from.trim() || !s.to.trim() || !s.airline.trim() || !s.flightNo.trim() || !s.departs.trim()) {
        return `Fill in the route, airline, flight number and departure time for the ${s.label.toLowerCase()} flight.`;
      }
    }
    return '';
  };

  const build = async () => {
    const clean: TicketData = {
      ...data,
      passengers: data.passengers.map((p) => p.trim()).filter(Boolean),
    };
    const canvas = await renderTicket(clean);
    return { pdf: canvasToPdf(canvas), image: await canvasToJpeg(canvas) };
  };

  const preview = async () => {
    setError('');
    const problem = check();
    if (problem) return setError(problem);
    setWorking('preview');
    try {
      const { pdf } = await build();
      window.open(URL.createObjectURL(pdf), '_blank', 'noopener');
    } catch {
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
      const { pdf, image } = await build();
      await onPublish(pdf, image);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The ticket could not be sent.');
    } finally {
      setWorking('');
    }
  };

  const disabled = busy || working !== '';

  return (
    <details className="staff-offer eticket-builder">
      <summary>Create the branded e-ticket</summary>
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
              <input value={s.date} onChange={(e) => setSeg(i, { date: e.target.value })} />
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
              <input value={s.arrives} placeholder="16:10" onChange={(e) => setSeg(i, { arrives: e.target.value })} />
            </label>
          </div>
        </fieldset>
      ))}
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
    </details>
  );
}
