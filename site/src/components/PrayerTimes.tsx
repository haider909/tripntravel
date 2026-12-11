import type { CityPrayers } from '@/lib/umrah-info.server';

export function PrayerTimes({ cities }: { cities: CityPrayers[] }) {
  return (
    <div className="box prayer-box">
      <h3>Prayer times today</h3>
      <table>
        <thead>
          <tr>
            <th scope="col">Prayer</th>
            {cities.map((c) => (
              <th key={c.city} scope="col">
                {c.city}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {cities[0].times.map((t, i) => (
            <tr key={t.name}>
              <th scope="row">{t.name}</th>
              {cities.map((c) => (
                <td key={c.city}>{c.times[i].time}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="note">Saudi time. From AlAdhan.</p>
    </div>
  );
}
