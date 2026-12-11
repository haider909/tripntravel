import type { CityPrayers } from '@/lib/umrah-info.server';

export function PrayerTimes({ cities }: { cities: CityPrayers[] }) {
  return (
    <div className="box prayer-box">
      <h3>Prayer times today</h3>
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
                <td key={t.name}>{t.time}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="note">Saudi time. From AlAdhan.</p>
    </div>
  );
}
