'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { formatShortDate, SITE } from '@/lib/site';
import { flagField } from '@/lib/form';
import { DateField } from './Calendar';
import { ListSelect } from './ListSelect';

const COUNTS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'];

/** Asks for a hotel price. Staff find the rooms and reply; nothing is booked from here. */
export function HotelSearch({ today }: { today: string }) {
  const router = useRouter();
  const [where, setWhere] = useState('');
  const [checkIn, setCheckIn] = useState('');
  const [checkOut, setCheckOut] = useState('');
  const [rooms, setRooms] = useState('1');
  const [guests, setGuests] = useState('2');

  const details = () =>
    [
      `Hotel in ${where.trim()}`,
      checkIn ? `check in ${formatShortDate(checkIn)}` : '',
      checkOut ? `check out ${formatShortDate(checkOut)}` : '',
      `rooms ${rooms}`,
      `guests ${guests}`,
    ]
      .filter(Boolean)
      .join(', ');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!where.trim()) {
      return flagField((e.currentTarget as HTMLFormElement).elements.namedItem('where') as Element, 'Enter a city or area.');
    }
    router.push(`/request/?${new URLSearchParams({ about: 'Hotel request', details: details(), people: guests })}`);
  };

  return (
    <form className="panel" onSubmit={submit}>
      <h2 className="panel-title">Hotels</h2>
      <div className="fields">
        <label className="wide">
          City or area
          <input
            required
            name="where"
            maxLength={80}
            placeholder="Makkah, Dubai, Istanbul…"
            value={where}
            onChange={(e) => setWhere(e.target.value)}
          />
        </label>
        <label>
          Check in
          <DateField
            name="checkin"
            min={today || undefined}
            required
            value={checkIn}
            till={checkOut}
            onRange={(start, end) => {
              setCheckIn(start);
              setCheckOut(end);
            }}
          />
        </label>
        <label>
          Check out
          <DateField
            name="checkout"
            min={checkIn || today || undefined}
            required
            value={checkOut}
            from={checkIn}
            onChange={setCheckOut}
          />
        </label>
        <ListSelect label="Rooms" name="rooms" options={COUNTS} value={rooms} onChange={setRooms} />
        <ListSelect label="Guests" name="guests" options={COUNTS} value={guests} onChange={setGuests} />
        <button className="btn" type="submit">
          Get price
        </button>
      </div>
      <p className="note">
        <a href={SITE.wa('Salam TripnTravel. I would like a hotel price.')} target="_blank" rel="noopener">
          Or ask on WhatsApp
        </a>
      </p>
    </form>
  );
}
