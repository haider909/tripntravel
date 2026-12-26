'use client';

import { useEffect, useRef, useSyncExternalStore } from 'react';
import { useRouter } from 'next/navigation';
import type { CityPrayers } from '@/lib/umrah-info.server';

// "15:19" becomes ["3:19", "PM"].
function twelveHour(time: string): [string, string] {
  const [hour, minute] = time.split(':').map(Number);
  return [`${hour % 12 || 12}:${String(minute).padStart(2, '0')}`, hour < 12 ? 'AM' : 'PM'];
}

// The date and time in Saudi Arabia, as "2026-12-11 15:19".
const saudiNow = () => new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Riyadh' }).slice(0, 16);

function everyFewSeconds(update: () => void) {
  const timer = setInterval(update, 5000);
  return () => clearInterval(timer);
}

export function PrayerTimes({ cities }: { cities: CityPrayers[] }) {
  const router = useRouter();
  // Empty on the server, because the saved page may be a little old.
  const [date, time] = useSyncExternalStore(everyFewSeconds, saudiNow, () => '').split(' ');

  // A page left open past midnight fetches the new day's times.
  const day = useRef('');
  useEffect(() => {
    if (!date) return;
    if (day.current && day.current !== date) router.refresh();
    day.current = date;
  }, [date, router]);

  // After Isha, the next prayer is tomorrow's Fajr.
  const next = (c: CityPrayers) => (time ? (c.times.find((t) => t.time > time) ?? c.times[0]).name : '');

  return (
    <div className="box prayer-box">
      <h3>Prayer times today</h3>
      {/* The line is there from the start, so the table does not move down when the clock appears. */}
      <p className="saudi-clock">
        Time now in Makkah: <b>{time ? twelveHour(time).join(' ') : '--:--'}</b>
      </p>
      <table>
        <thead>
          <tr>
            <th scope="col">City</th>
            {cities[0].times.map((t) => (
              <th key={t.name} scope="col">
                {t.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {cities.map((c) => (
            <tr key={c.city}>
              <th scope="row">{c.city}</th>
              {c.times.map((t) => (
                <td key={t.name} className={t.name === next(c) ? 'next' : undefined}>
                  {twelveHour(t.time)[0]} <span>{twelveHour(t.time)[1]}</span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="note">The next prayer is in yellow. Saudi time, from AlAdhan.</p>
    </div>
  );
}
