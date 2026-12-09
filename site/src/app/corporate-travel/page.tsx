import type { Metadata } from 'next';
import Link from 'next/link';
import { HeroSection, RelatedServices } from '@/components/HeroSection';
import { JsonLd } from '@/components/JsonLd';
import { PAGE_META } from '@/lib/content';
import { buildPageJsonLd, buildPageMetadata } from '@/lib/seo';
import { requestLink } from '@/lib/site';

export const metadata: Metadata = buildPageMetadata(PAGE_META.corporate);

export default function CorporateTravelPage() {
  return (
    <>
      <JsonLd json={buildPageJsonLd(PAGE_META.corporate)} />

      <HeroSection
        crumb={PAGE_META.corporate.crumb}
        title="Corporate travel agency in Karachi"
        intro="One coordinator for your staff's flights, hotels and visas. We keep each traveller's passport, visa and seat preferences on file, handle changes and reissues, and give you the full trip history."
        actions={
          <Link
            className="btn"
            href={requestLink(
              'Company travel proposal. Company, travellers per year, usual routes',
            )}
          >
            Request a company proposal
          </Link>
        }
      />

      <section className="sec">
        <div className="wrap">
          <h2>What you get</h2>
          <ul className="ticks">
            <li>Business itineraries planned around your meetings</li>
            <li>Hotels close to offices, plants and venues</li>
            <li>Teams moved together for trainings and conferences</li>
            <li>Changes, reissues and updates with a record of every trip</li>
          </ul>
        </div>
      </section>

      <section className="sec">
        <div className="wrap">
          <h2>Meetings, incentives, conferences and exhibitions</h2>
          <p>
            We arrange MICE travel, including international exhibition participation. Tell us the
            city, dates and headcount.
          </p>
        </div>
      </section>

      <section className="sec">
        <div className="wrap">
          <h2>Sectors we work with</h2>
          <p>FMCG, pharmaceuticals, banking, technology, engineering, insurance and education.</p>
        </div>
      </section>

      <RelatedServices path={PAGE_META.corporate.path} />
    </>
  );
}
