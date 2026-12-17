import type { Metadata } from 'next';
import Link from 'next/link';
import { AirlineStrip } from '@/components/AirlineStrip';
import { BookingSteps } from '@/components/BookingSteps';
import { FaqSection } from '@/components/FaqSection';
import { HeroSection, RelatedServices } from '@/components/HeroSection';
import { JsonLd } from '@/components/JsonLd';
import { FLIGHT_ROUTES, routePath } from '@/lib/destinations';
import { FAQ_CHANGE, FAQ_HOW, FAQ_PAY, PAGE_META } from '@/lib/content';
import { buildPageJsonLd, buildPageMetadata } from '@/lib/seo';
import { requestLink } from '@/lib/site';

export const metadata: Metadata = buildPageMetadata(PAGE_META.tickets);

export default function AirTicketsPage() {
  return (
    <>
      <JsonLd json={buildPageJsonLd(PAGE_META.tickets)} />

      <HeroSection
        crumb={PAGE_META.tickets.crumb}
        title="Air tickets from Karachi"
        intro="Domestic and international fares, group fares, date changes, reissues and refunds. Airline fare rules apply."
        actions={
          <>
            <Link className="btn" href="/book/">
              Book a flight
            </Link>{' '}
            <Link
              className="btn ghost light"
              href={requestLink('Flight fare request. From, to, dates, travellers')}
            >
              Group or special fare
            </Link>
          </>
        }
      />

      <section className="sec">
        <div className="wrap">
          <h2>What we need to quote your fare</h2>
          <ul className="ticks">
            <li>Where you are flying from and to</li>
            <li>Travel dates, and a return date if you need one</li>
            <li>Number of adults, children and infants</li>
            <li>Cabin class</li>
            <li>Names as written on the passport, when you book</li>
          </ul>
        </div>
      </section>

      <section className="sec">
        <div className="wrap">
          <h2>Changes, reissues and refunds</h2>
          <p>
            Message us with your booking details. What can be changed or refunded, and any fee,
            depends on the rules of your fare.
          </p>
        </div>
      </section>

      <section className="sec">
        <div className="wrap">
          <h2>Popular flights from Karachi</h2>
          <p className="row link-grid">
            {FLIGHT_ROUTES.map((r) => (
              <Link key={r.slug} className="btn ghost" href={routePath(r)}>
                Karachi to {r.city}
              </Link>
            ))}
          </p>
        </div>
      </section>

      <AirlineStrip />
      <BookingSteps />
      <FaqSection items={[FAQ_PAY, FAQ_HOW, FAQ_CHANGE]} />
      <RelatedServices path={PAGE_META.tickets.path} />
    </>
  );
}
