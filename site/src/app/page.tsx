import type { Metadata } from 'next';
import Link from 'next/link';
import { AirlineStrip } from '@/components/AirlineStrip';
import { BookingSteps } from '@/components/BookingSteps';
import { FaqSection } from '@/components/FaqSection';
import { HeroPhoto } from '@/components/HeroSection';
import { Glyph } from '@/components/Icons';
import { JsonLd } from '@/components/JsonLd';
import { PackageSection } from '@/components/PackageSection';
import { QuoteBox } from '@/components/QuoteBox';
import { ReviewsSection } from '@/components/ReviewsSection';
import { TrustStrip } from '@/components/TrustStrip';
import { HOME_FAQS, PAGE_META, SERVICE_CARDS, WHY_BOOK_CARDS } from '@/lib/content';
import { fetchActivePackages } from '@/lib/packages.server';
import { buildPageJsonLd, buildPageMetadata } from '@/lib/seo';
import { todayIso } from '@/lib/site';

// Rebuilt at most once a minute, so visitors get a ready page and staff changes still show quickly.
export const revalidate = 60;
export const metadata: Metadata = buildPageMetadata(PAGE_META.home);

export default async function HomePage() {
  const today = todayIso();
  const packages = await fetchActivePackages();

  return (
    <>
      <JsonLd json={buildPageJsonLd({ ...PAGE_META.home, packages, today })} />

      <section className="hero">
        <div className="wrap hero-in split">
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
          <HeroPhoto
            file="travellers.webp"
            alt="A group of travellers at sunset"
            width={800}
            height={533}
            lazy={false}
          />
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

      <BookingSteps />

      <FaqSection items={HOME_FAQS} id="faq" />
    </>
  );
}
