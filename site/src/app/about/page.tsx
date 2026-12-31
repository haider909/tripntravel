import type { Metadata } from 'next';
import Link from 'next/link';
import { BookingSteps } from '@/components/BookingSteps';
import { HeroSection } from '@/components/HeroSection';
import { JsonLd } from '@/components/JsonLd';
import { PAGE_META } from '@/lib/content';
import { buildPageJsonLd, buildPageMetadata } from '@/lib/seo';
import { SITE } from '@/lib/site';

const SERVICES: ReadonlyArray<readonly [string, string, string]> = [
  ['/air-tickets/', 'Flights', 'Tickets inside Pakistan and abroad, with fares from different airlines side by side.'],
  ['/umrah-packages/', 'Umrah and Hajj', 'Visa, flight, hotels near the Haram, transport and ziyarat, for groups and families.'],
  ['/visa-services/', 'Visas', 'We check your papers, help with the form and follow it up. The embassy decides.'],
  ['/tours/', 'Tours', 'Group tours and private family trips, with the visas and hotels arranged.'],
  ['/hotels/', 'Hotels', 'Rooms in Makkah, Madinah, Dubai and other cities, for the dates you need.'],
  ['/transport/', 'Transport', 'Airport transfers and cars, on their own or with your package.'],
  ['/insurance/', 'Travel insurance', 'For your trip, or for a visa that asks for it.'],
  ['/corporate-travel/', 'Company travel', 'One contact person for your staff’s flights, hotels and visas.'],
];

export const metadata: Metadata = buildPageMetadata(PAGE_META.about);

export default function AboutPage() {
  return (
    <>
      <JsonLd json={buildPageJsonLd(PAGE_META.about)} />

      <HeroSection
        crumb={PAGE_META.about.crumb}
        title="Your travel agency in PECHS, Karachi"
        intro="TripnTravel.pk is a travel agency on Kashmir Road in PECHS, Karachi, open since 2024."
        actions={
          <Link className="btn" href="/contact/">
            Contact us
          </Link>
        }
      />

      <section className="sec">
        <div className="wrap">
          <h2>What we do</h2>
          <div className="grid">
            {SERVICES.map(([href, name, text]) => (
              <div className="box" key={href}>
                <h3>
                  <Link href={href}>{name}</Link>
                </h3>
                <p>{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="sec">
        <div className="wrap">
          <h2>How we work</h2>
          <ul className="ticks">
            <li>You see the price before you pay, and you pay only after we confirm it</li>
            <li>Every booking has a number, so you can follow it online at any time</li>
            <li>Your tickets, visas and receipts are kept in your account</li>
            <li>We never promise a visa: the embassy or authority decides</li>
            <li>A real person answers, in English or Urdu</li>
          </ul>
          <p>
            Our logo is a
            tick that takes off, and our line is the job in three steps:{' '}
            <mark>Booked. Confirmed. Airborne.</mark>
          </p>
        </div>
      </section>

      <BookingSteps />

      <section className="sec">
        <div className="wrap">
          <h2>Visit our office</h2>
          <p>
            {SITE.address}. We are open Monday to Saturday, 10am to 9pm, and closed on Sunday. Bring your
            passport if you want us to check it for a visa or a ticket.
          </p>
          <p className="row link-grid">
            <Link className="btn ghost" href="/contact/">
              Map and phone numbers
            </Link>
            <Link className="btn ghost" href="/guides/">
              Travel guides
            </Link>
            <Link className="btn ghost" href="/track/">
              Track a booking
            </Link>
            <Link className="btn ghost" href="/refund-policy/">
              Refund policy
            </Link>
          </p>
        </div>
      </section>
    </>
  );
}
