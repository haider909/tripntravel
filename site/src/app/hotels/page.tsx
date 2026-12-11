import type { Metadata } from 'next';
import Link from 'next/link';
import { HeroSection } from '@/components/HeroSection';
import { JsonLd } from '@/components/JsonLd';
import { PackageSection } from '@/components/PackageSection';
import { fetchActivePackages } from '@/lib/packages.server';
import { buildPageJsonLd, buildPageMetadata } from '@/lib/seo';
import { requestLink, todayIso } from '@/lib/site';

// Rebuilt at most once a minute, so visitors get a ready page and staff changes still show quickly.
export const revalidate = 60;

const INFO = {
  path: '/hotels/',
  crumb: 'Hotels',
  title: 'Hotel Booking from Karachi | TripnTravel',
  description: 'Hotels for Umrah, holidays and business trips, booked through TripnTravel in Karachi.',
};

export const metadata: Metadata = buildPageMetadata(INFO);

export default async function HotelsPage() {
  const today = todayIso();
  const packages = await fetchActivePackages();

  return (
    <>
      <JsonLd json={buildPageJsonLd({ ...INFO, packages, today })} />
      <HeroSection
        crumb={INFO.crumb}
        title="Hotels"
        intro="Pick one of our hotels, or tell us the city and dates and we will find one."
        actions={
          <Link className="btn" href={requestLink('Hotel booking. City, dates, rooms')}>
            Ask for a hotel
          </Link>
        }
      />
      <PackageSection mode="hotel" heading="Hotels and prices" packages={packages} initialToday={today} />
    </>
  );
}
