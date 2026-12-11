'use client';

import React, { useEffect, useState } from 'react';
import { AIRLINES } from '@/lib/site';

function readFlightsHistory(): Record<string, string[]> {
  if (typeof window === 'undefined') return {};
  try {
    return (JSON.parse(localStorage.getItem('tt-flights') || '{}') as Record<string, string[]>) || {};
  } catch {
    return {};
  }
}

/** Opens a flight's live times on FlightAware, and remembers the numbers checked on this device. */
export function FlightStatus() {
  const [statusAirline, setStatusAirline] = useState(AIRLINES[0][2]);
  const [statusNumber, setStatusNumber] = useState('');
  const [recentFlights, setRecentFlights] = useState<Record<string, string[]>>({});

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- client-only values are read after hydration to avoid a server/client mismatch
    setRecentFlights(readFlightsHistory());
  }, []);

  const airlineInfo = AIRLINES.find(([, , icao]) => icao === statusAirline) || AIRLINES[0];
  const recentNumbers = (recentFlights[statusAirline] || []).filter((n) => /^\d{1,4}$/.test(n));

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
    <form className="panel-card" onSubmit={handleStatusSubmit}>
      <div className="two">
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
      </div>

      <button className="btn" type="submit">
        Check live status
      </button>
      <p className="note">
        <a href={`https://www.flightaware.com/live/fleet/${airlineInfo[2]}`} target="_blank" rel="noopener">
          See {airlineInfo[1]} flights now
        </a>
      </p>
      <p className="note">
        Opens live times on FlightAware, a flight-tracking site. Check with the airline before you leave.
      </p>
    </form>
  );
}
