import type { Metadata } from 'next';
import Link from 'next/link';
import { AirlineStrip } from '@/components/AirlineStrip';
import { BookingSteps } from '@/components/BookingSteps';
import { FaqSection } from '@/components/FaqSection';
import { Destinations } from '@/components/Destinations';
import { Glyph } from '@/components/Icons';
import { JsonLd } from '@/components/JsonLd';
import { PackageSection } from '@/components/PackageSection';
import { QuoteBox } from '@/components/QuoteBox';
import { ReviewsSection } from '@/components/ReviewsSection';
import { TrustStrip } from '@/components/TrustStrip';
import { VideoAds } from '@/components/VideoAds';
import { HOME_FAQS, PAGE_META, SERVICE_CARDS } from '@/lib/content';
import { fetchActivePackages } from '@/lib/packages.server';
import { buildPageJsonLd, buildPageMetadata } from '@/lib/seo';
import { todayIso } from '@/lib/site';
import { fetchVideoAds } from '@/lib/video-ads.server';

// Rebuilt at most once a minute, so visitors get a ready page and staff changes still show quickly.
export const revalidate = 60;
export const metadata: Metadata = buildPageMetadata(PAGE_META.home);

export default async function HomePage() {
  const today = todayIso();
  const [packages, videoAds] = await Promise.all([fetchActivePackages(), fetchVideoAds()]);

  return (
    <>
      <JsonLd json={buildPageJsonLd({ ...PAGE_META.home, packages, today })} />

      <section className="hero banner">
        <div className="wrap banner-in">
          <div>
            <p className="eyebrow">Travel agency · PECHS, Karachi · since 2024</p>
            <h1>
              Umrah, air tickets, visas and tours. <span>Booked from Karachi.</span>
            </h1>
            <p className="lead">
              Tell us where you want to go and when. Book here, we confirm the price, and you pay
              once you say yes. English or{' '}
              <span className="ur" lang="ur" dir="rtl">
                اردو
              </span>
              .
            </p>
          </div>
        </div>
        <QuoteBox />
      </section>

      <TrustStrip />

      <PackageSection
        mode="featured"
        heading="Featured packages"
        packages={packages}
        initialToday={today}
      />

      <VideoAds ads={videoAds} />

      <Destinations packages={packages} today={today} />

      <AirlineStrip />

      <ReviewsSection />

      <section className="sec feature services">
        <div className="wrap">
          <h2>What we book</h2>
          <p>For individuals, families, groups and companies.</p>
          <div className="grid">
            {SERVICE_CARDS.map((card) => (
              <div key={card.title} className="box">
                <Glyph name={card.glyph} />
                <h3>{card.title}</h3>
                <p>{card.text}</p>
                <Link className="more" href={card.href}>
                  {card.link}
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      <BookingSteps />

      <FaqSection items={HOME_FAQS} id="faq" />

    </>
  );
}
