import type { Metadata } from 'next';
import { HeroSection } from '@/components/HeroSection';
import { JsonLd } from '@/components/JsonLd';
import { NewsCards } from '@/components/NewsCards';
import { fetchTravelNews } from '@/lib/news.server';
import { buildPageJsonLd, buildPageMetadata } from '@/lib/seo';

const INFO = {
  path: '/news/',
  crumb: 'Travel news',
  title: 'Travel News | TripnTravel',
  description: 'Latest headlines on visas, airlines, airports, tourism and Umrah from established news websites.',
};

export const revalidate = 3600;
// Only links to other websites, so search engines are asked not to list it.
export const metadata: Metadata = { ...buildPageMetadata(INFO), robots: { index: false, follow: true } };

export default async function NewsPage() {
  const items = await fetchTravelNews();
  return (
    <>
      <JsonLd json={buildPageJsonLd(INFO)} />
      <HeroSection crumb={INFO.crumb} title="Travel news" intro="Visas, airlines, airports, tourism and Umrah." />
      <section className="sec">
        <div className="wrap">
          {items.length ? (
            <>
              <NewsCards items={items} />
              <p className="note">
                Headlines come from each publisher’s own news feed and
                belong to them. Check visa and entry rules with us before you travel.
              </p>
            </>
          ) : (
            <p className="note">News could not be loaded just now. Please try again later.</p>
          )}
        </div>
      </section>
    </>
  );
}
