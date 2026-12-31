import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { FaqSection } from '@/components/FaqSection';
import { HeroSection } from '@/components/HeroSection';
import { JsonLd } from '@/components/JsonLd';
import { FAQ_CHANGE, FAQ_HOW, FAQ_PAY } from '@/lib/content';
import { FLIGHT_ROUTES, routePath, visaFor, visaPath } from '@/lib/destinations';
import { brandTitle, buildPageJsonLd, buildPageMetadata } from '@/lib/seo';
import { requestLink } from '@/lib/site';

export const dynamicParams = false;
export function generateStaticParams() {
  return FLIGHT_ROUTES.map((r) => ({ route: r.slug }));
}

type Props = { params: Promise<{ route: string }> };

const find = (slug: string) => FLIGHT_ROUTES.find((r) => r.slug === slug);

function pageInfo(r: (typeof FLIGHT_ROUTES)[number]) {
  return {
    path: routePath(r),
    crumb: `Karachi to ${r.city}`,
    parent: { name: 'Air tickets', path: '/air-tickets/' },
    title: brandTitle(`Karachi to ${r.city} Flights & Tickets`),
    description: `Karachi to ${r.city} flights and air tickets: see today’s prices and times, then book with TripnTravel in PECHS, Karachi. Pay after we confirm.`,
    image: ['Jeddah', 'Madinah'].includes(r.city) ? 'makkah.webp' : r.city === 'Istanbul' ? 'istanbul.webp' : 'banner-wing.webp',
  };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const r = find((await params).route);
  return r ? buildPageMetadata(pageInfo(r)) : {};
}

export default async function FlightRoutePage({ params }: Props) {
  const r = find((await params).route);
  if (!r) notFound();
  const info = pageInfo(r);
  const visa = visaFor(r);
  const search = `/book/?${new URLSearchParams({ from: 'Karachi (KHI)', to: r.place })}`;

  return (
    <>
      <JsonLd json={buildPageJsonLd(info)} />
      <HeroSection
        crumb={info.crumb}
        title={`Flights from Karachi to ${r.city}`}
        intro={r.intro}
        actions={
          <>
            <Link className="btn" href={search}>
              See flights and prices
            </Link>{' '}
            <Link className="btn ghost light" href={requestLink(`Karachi to ${r.city} group fare. Dates, travellers`)}>
              Group fare
            </Link>
          </>
        }
      />

      <section className="sec">
        <div className="wrap">
          <h2>Flight time</h2>
          <p>
            Karachi to {r.city}: {r.time}. Pick your date to see which airlines fly that day and what
            they charge.
          </p>
          <h2>Before you book</h2>
          <ul className="ticks">
            {r.tips.map((tip) => (
              <li key={tip}>{tip}</li>
            ))}
          </ul>
          <p className="row link-grid">
            {visa ? (
              <>
              <Link className="btn ghost" href={visaPath(visa)}>
                {visa.title}
              </Link>
              {visa.slug === 'saudi-arabia' ? (
                <Link className="btn ghost" href="/umrah-packages/">
                  Umrah packages
                </Link>
              ) : (
                <Link className="btn ghost" href="/tours/">
                  Tour packages
                </Link>
              )}
              {['Dubai', 'Sharjah'].includes(r.city) ? (
                <Link className="btn ghost" href="/guides/dubai-trip-from-karachi/">
                  Planning a Dubai trip
                </Link>
              ) : null}
              <Link className="btn ghost" href="/guides/first-international-flight/">
                First time flying abroad
              </Link>
              </>
            ) : null}
            <Link className="btn ghost" href="/hotels/">
              Hotels in {r.city}
            </Link>
            <Link className="btn ghost" href="/transport/">
              Airport transfers
            </Link>
          </p>
        </div>
      </section>

      <FaqSection
        items={[
          {
            q: `How much is a ticket from Karachi to ${r.city}?`,
            a: 'It changes with the date, airline and how early you book. Search your date to see today’s prices.',
          },
          FAQ_PAY,
          FAQ_HOW,
          FAQ_CHANGE,
        ]}
      />

      <section className="sec">
        <div className="wrap">
          <h2>Other routes</h2>
          <p className="row link-grid">
            {FLIGHT_ROUTES.filter((o) => o.slug !== r.slug).map((o) => (
              <Link key={o.slug} className="btn ghost" href={routePath(o)}>
                Karachi to {o.city}
              </Link>
            ))}
          </p>
        </div>
      </section>
    </>
  );
}
