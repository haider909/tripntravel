import type { Metadata } from 'next';
import Link from 'next/link';
import { HeroSection } from '@/components/HeroSection';
import { JsonLd } from '@/components/JsonLd';
import { departureMonths, monthLabel, orderLink, packageHref, seatsText } from '@/lib/packages';
import { fetchActivePackages } from '@/lib/packages.server';
import { buildPageJsonLd, buildPageMetadata } from '@/lib/seo';
import { formatPKR, formatWeekdayDate, requestLink, todayIso } from '@/lib/site';

export const revalidate = 60;

const INFO = {
  path: '/umrah-calendar/',
  crumb: 'Umrah group dates',
  title: 'Umrah Group Departure Dates from Karachi | TripnTravel',
  description: 'Upcoming Umrah group departures from Karachi by month, with prices, seats and hotel distance.',
};

export const metadata: Metadata = buildPageMetadata(INFO);

export default async function UmrahCalendarPage() {
  const today = todayIso();
  const umrah = (await fetchActivePackages()).filter((p) => p.type === 'umrah');
  const months = departureMonths(umrah, today);

  return (
    <>
      <JsonLd json={buildPageJsonLd(INFO)} />
      <HeroSection crumb={INFO.crumb} title="Umrah group dates" intro="Every upcoming departure from Karachi, soonest first." />
      <section className="sec">
        <div className="wrap">
          {months.length ? (
            months.map((month) => (
              <div key={month}>
                <h2>{monthLabel(month)}</h2>
                <ul className="departures">
                  {umrah
                    .flatMap((p) => (p.departures || []).filter((d) => d >= today && d.startsWith(month)).map((d) => ({ p, d })))
                    .sort((a, b) => a.d.localeCompare(b.d) || a.p.price - b.p.price)
                    .map(({ p, d }) => (
                      <li key={`${p.id} ${d}`}>
                        <span>
                          <b>{formatWeekdayDate(d)}</b>
                          <Link href={packageHref(p)} prefetch={false}>{p.title}</Link>
                          <small>
                            {[p.duration, p.haram_distance ? `Hotel ${p.haram_distance} from the Haram` : '', seatsText(p)]
                              .filter(Boolean)
                              .join(' · ')}
                          </small>
                        </span>
                        <b>{formatPKR(p.price)}</b>
                        {p.seats_left === 0 ? (
                          <Link className="btn ghost" href={requestLink(`Umrah waiting list. ${p.title}`)}>
                            Join waiting list
                          </Link>
                        ) : (
                          <Link className="btn" href={`${orderLink(p, today).href}&date=${d}`}>
                            {orderLink(p, today).label}
                          </Link>
                        )}
                      </li>
                    ))}
                </ul>
              </div>
            ))
          ) : (
            <p>
              New group dates are coming. <Link href={requestLink('Umrah dates. Month, travellers')}>Ask us</Link>.
            </p>
          )}
        </div>
      </section>
    </>
  );
}
