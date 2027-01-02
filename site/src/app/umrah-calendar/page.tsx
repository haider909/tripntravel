import type { Metadata } from 'next';
import Link from 'next/link';
import { HeroSection } from '@/components/HeroSection';
import { JsonLd } from '@/components/JsonLd';
import { bookableDates, departureMonths, monthLabel, orderLink, packageHref, seatsText } from '@/lib/packages';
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
      <HeroSection crumb={INFO.crumb} title="Umrah group dates" intro="Every upcoming departure from Karachi, soonest first, with the price, the seats and how far the hotel is from the Haram." />
      <section className="sec">
        <div className="wrap">
          {months.length ? (
            months.map((month) => (
              <div key={month}>
                <h2>{monthLabel(month)}</h2>
                <ul className="departures">
                  {umrah
                    .flatMap((p) => bookableDates(p.departures, today).filter((d) => d.startsWith(month)).map((d) => ({ p, d })))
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

      <section className="sec">
        <div className="wrap prose">
          <h2>How to pick a date</h2>
          <ul className="ticks">
            <li>Leave time for the visa: send your passport copies a few weeks before the departure</li>
            <li>Ramadan and school holidays fill first and cost the most</li>
            <li>The months around winter are cooler for walking, which helps parents and children</li>
            <li>Compare the hotel distance and the number of nights, not only the price</li>
          </ul>
          <h2>Travelling on other dates</h2>
          <p>
            If none of these dates suit you, we can make a package for your own dates, for a couple, a family or a
            group. Tell us the month, the number of days and how many people are going.
          </p>
          <p className="row link-grid">
            <Link className="btn" href={requestLink('Umrah on my own dates. Month, days, number of people')}>
              Ask for my own dates
            </Link>
            <Link className="btn ghost" href="/umrah-packages/">
              All Umrah packages
            </Link>
            <Link className="btn ghost" href="/guides/choose-an-umrah-package/">
              How to choose a package
            </Link>
            <Link className="btn ghost" href="/guides/umrah-with-family/">
              Umrah with children and elders
            </Link>
            <Link className="btn ghost" href="/visa-services/saudi-arabia/">
              Saudi visa papers
            </Link>
          </p>
        </div>
      </section>
    </>
  );
}
