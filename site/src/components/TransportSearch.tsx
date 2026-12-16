'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { formatShortDate, SITE } from '@/lib/site';
import { DateField } from './Calendar';
import { ListSelect } from './ListSelect';

const VEHICLES = ['Car', 'Van', 'Coaster', 'Coach'];
const COUNTS = Array.from({ length: 50 }, (_, i) => String(i + 1));

/** Asks for a transport price. Staff find the vehicle and reply; nothing is booked from here. */
export function TransportSearch({ today }: { today: string }) {
  const router = useRouter();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [date, setDate] = useState('');
  const [vehicle, setVehicle] = useState('Car');
  const [passengers, setPassengers] = useState('2');

  const details = () =>
    [
      `Transport from ${from.trim()} to ${to.trim()}`,
      date ? `on ${formatShortDate(date)}` : '',
      `vehicle ${vehicle}`,
      `passengers ${passengers}`,
    ]
      .filter(Boolean)
      .join(', ');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    router.push(`/request/?${new URLSearchParams({ about: 'Transport request', details: details() })}`);
  };

  return (
    <form className="panel" onSubmit={submit}>
      <h2 className="panel-title">Transport</h2>
      <div className="fields">
        <label>
          Pick up
          <input
            required
            maxLength={80}
            placeholder="Karachi airport…"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </label>
        <label>
          Drop off
          <input
            required
            maxLength={80}
            placeholder="Hotel, area or city"
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </label>
        <label>
          Date
          <DateField name="transport-date" min={today || undefined} required value={date} onChange={setDate} />
        </label>
        <ListSelect label="Vehicle" name="vehicle" options={VEHICLES} value={vehicle} onChange={setVehicle} />
        <ListSelect label="Passengers" name="passengers" options={COUNTS} value={passengers} onChange={setPassengers} />
        <button className="btn" type="submit">
          Request transport price
        </button>
      </div>
      <p className="note">
        <a href={SITE.wa('Salam TripnTravel. I would like a transport price.')} target="_blank" rel="noopener">
          Or ask on WhatsApp
        </a>
      </p>
    </form>
  );
}
