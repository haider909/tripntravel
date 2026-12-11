import type { Metadata } from 'next';
import { HeroSection } from '@/components/HeroSection';
import { HotelSearch } from '@/components/HotelSearch';
import { JsonLd } from '@/components/JsonLd';
import { buildPageJsonLd, buildPageMetadata } from '@/lib/seo';

const INFO = {
  path: '/hotels/',
  crumb: 'Hotels',
  title: 'Hotel Booking in Makkah, Dubai, Istanbul and More | TripnTravel',
  description: 'Search hotels with today’s prices in rupees, then book through TripnTravel in Karachi.',
};

export const metadata: Metadata = buildPageMetadata(INFO);

export default function HotelsPage() {
  return (
    <>
      <JsonLd json={buildPageJsonLd(INFO)} />
      <HeroSection crumb={INFO.crumb} title="Hotels" intro="See today’s prices, pick a hotel and we book it for you." />
      <section className="sec booking">
        <div className="wrap">
          <HotelSearch />
        </div>
      </section>
    </>
  );
}
