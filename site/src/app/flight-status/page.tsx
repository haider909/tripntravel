import type { Metadata } from 'next';
import { FlightStatus } from '@/components/FlightStatus';
import { HeroSection } from '@/components/HeroSection';
import { JsonLd } from '@/components/JsonLd';
import { buildPageJsonLd, buildPageMetadata } from '@/lib/seo';

const INFO = {
  path: '/flight-status/',
  crumb: 'Flight status',
  title: 'Check Live Flight Status | TripnTravel',
  description: 'Check live departure and arrival times for PIA, Airblue, AirSial, Emirates, Saudia and other airlines.',
};

export const metadata: Metadata = buildPageMetadata(INFO);

export default function FlightStatusPage() {
  return (
    <>
      <JsonLd json={buildPageJsonLd(INFO)} />
      <HeroSection crumb={INFO.crumb} title="Flight status" intro="Pick the airline and type the flight number." />
      <section className="sec booking">
        <div className="wrap">
          <FlightStatus />
        </div>
      </section>
    </>
  );
}
