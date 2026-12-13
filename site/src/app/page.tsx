import type { Metadata } from 'next';
import Link from 'next/link';
import { AirlineStrip } from '@/components/AirlineStrip';
import { BookingSteps } from '@/components/BookingSteps';
import { FaqSection } from '@/components/FaqSection';
import { Destinations } from '@/components/Destinations';
import { Glyph } from '@/components/Icons';
import { JsonLd } from '@/components/JsonLd';
import { NewsCards } from '@/components/NewsCards';
import { PackageSection } from '@/components/PackageSection';
import { QuoteBox } from '@/components/QuoteBox';
import { ReviewsSection } from '@/components/ReviewsSection';
import { TrustStrip } from '@/components/TrustStrip';
import { HOME_FAQS, PAGE_META, SERVICE_CARDS, WHY_BOOK_CARDS } from '@/lib/content';
import { fetchTravelNews } from '@/lib/news.server';
import { fetchActivePackages } from '@/lib/packages.server';
import { buildPageJsonLd, buildPageMetadata } from '@/lib/seo';
import { todayIso } from '@/lib/site';

// Rebuilt at most once a minute, so visitors get a ready page and staff changes still show quickly.
export const revalidate = 60;
export const metadata: Metadata = buildPageMetadata(PAGE_META.home);

export default async function HomePage() {
  const today = todayIso();
  const [packages, news] = await Promise.all([fetchActivePackages(), fetchTravelNews()]);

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
          <QuoteBox />
        </div>
      </section>

      <TrustStrip />

      <PackageSection
        mode="featured"
        heading="Featured packages"
        packages={packages}
        initialToday={today}
      />

      <Destinations packages={packages} today={today} />

      <AirlineStrip />

      <section className="sec feature why">
        <div className="wrap">
          <h2>Why book with us</h2>
          <div className="grid">
            {WHY_BOOK_CARDS.map((card) => (
              <div key={card.title} className="box">
                <Glyph name={card.glyph} />
                <h3>
                  {'hasUrdu' in card && card.hasUrdu ? (
                    <>
                      English or{' '}
                      <span className="ur" lang="ur" dir="rtl">
                        اردو
                      </span>
                    </>
                  ) : (
                    card.title
                  )}
                </h3>
                <p>{card.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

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

      {news.length ? (
        <section className="sec">
          <div className="wrap">
            <h2>Travel news worldwide</h2>
            <NewsCards items={news.slice(0, 3)} />
            <p>
              <Link className="btn ghost" href="/news/">
                More travel news
              </Link>
            </p>
          </div>
        </section>
      ) : null}

      <BookingSteps />

      <FaqSection items={HOME_FAQS} id="faq" />
    </>
  );
}
