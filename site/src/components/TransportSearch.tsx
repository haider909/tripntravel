'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { formatShortDate, SITE } from '@/lib/site';
import { flagField } from '@/lib/form';
import { samePlace } from '@/lib/trip';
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
    const fields = (e.currentTarget as HTMLFormElement).elements;
    if (!from.trim()) return flagField(fields.namedItem('pickup') as Element, 'Enter the pick up place.');
    if (!to.trim()) return flagField(fields.namedItem('dropoff') as Element, 'Enter the drop off place.');
    if (samePlace(from, to)) {
      return flagField(fields.namedItem('dropoff') as Element, 'Pick up and drop off are the same place. Pick a different one.');
    }
    router.push(`/request/?${new URLSearchParams({ about: 'Transport request', details: details(), people: passengers })}`);
  };

  return (
    <form className="panel" onSubmit={submit}>
      <h2 className="panel-title">Transport</h2>
      <div className="fields transport">
        <label>
          Pick up
          <input
            required
            name="pickup"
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
            name="dropoff"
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
          Get price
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
