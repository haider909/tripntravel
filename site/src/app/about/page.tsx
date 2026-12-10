import type { Metadata } from 'next';
import Link from 'next/link';
import { HeroSection } from '@/components/HeroSection';
import { JsonLd } from '@/components/JsonLd';
import { PAGE_META } from '@/lib/content';
import { buildPageJsonLd, buildPageMetadata } from '@/lib/seo';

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
          <p>
            We book flights, hotels, visas, Umrah and Hajj, tours and company travel. Our logo is a
            tick that takes off, and our line is the job in three steps:{' '}
            <mark>Booked. Confirmed. Airborne.</mark>
          </p>
        </div>
      </section>
    </>
  );
}
