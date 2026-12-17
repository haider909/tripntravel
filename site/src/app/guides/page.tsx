import type { Metadata } from 'next';
import Link from 'next/link';
import { HeroSection } from '@/components/HeroSection';
import { JsonLd } from '@/components/JsonLd';
import { GUIDES, guidePath } from '@/lib/guides';
import { buildPageJsonLd, buildPageMetadata } from '@/lib/seo';

const INFO = {
  path: '/guides/',
  crumb: 'Travel guides',
  title: 'Travel Guides: Umrah, Visas and Flying | TripnTravel',
  description: 'Simple guides from TripnTravel in Karachi: preparing for Umrah, what to pack, ziyarat, visa files and first flights.',
};

export const metadata: Metadata = buildPageMetadata(INFO);

export default function GuidesPage() {
  return (
    <>
      <JsonLd json={buildPageJsonLd(INFO)} />
      <HeroSection crumb={INFO.crumb} title="Travel guides" intro="Simple advice before you travel." />
      <section className="sec">
        <div className="wrap">
          <div className="grid">
            {GUIDES.map((g) => (
              <div key={g.slug} className="box">
                <h2>{g.title}</h2>
                <p>{g.description}</p>
                <Link className="btn ghost" href={guidePath(g)}>
                  Read
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
