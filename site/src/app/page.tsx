import type { Metadata } from "next";
import { BannerDoodles, Doodles } from "@/components/Doodles";
import Link from "next/link";
import { AirlineStrip } from "@/components/AirlineStrip";
import { BookingSteps } from "@/components/BookingSteps";
import { FaqSection } from "@/components/FaqSection";
import { Destinations } from "@/components/Destinations";
import { Glyph, NavIcon } from "@/components/Icons";
import { JsonLd } from "@/components/JsonLd";
import { PackageSection } from "@/components/PackageSection";
import { QuoteBox } from "@/components/QuoteBox";
import { ReviewsSection } from "@/components/ReviewsSection";
import { TrustStrip } from "@/components/TrustStrip";
import { HOME_FAQS, PAGE_META, SERVICE_CARDS } from "@/lib/content";
import { fetchActivePackages } from "@/lib/packages.server";
import { buildPageJsonLd, buildPageMetadata } from "@/lib/seo";
import { todayIso } from "@/lib/site";

// Rebuilt at most once a minute, so visitors get a ready page and staff changes still show quickly.
export const revalidate = 60;
export const metadata: Metadata = buildPageMetadata(PAGE_META.home);

export default async function HomePage() {
  const today = todayIso();
  const packages = await fetchActivePackages();

  return (
    <>
      <JsonLd json={buildPageJsonLd({ ...PAGE_META.home, packages, today })} />
      <link rel="preload" as="image" href="/img/banner-wing-sm.webp" media="(max-width: 760px)" fetchPriority="high" />
      <link rel="preload" as="image" href="/img/banner-wing.webp" media="(min-width: 761px)" fetchPriority="high" />

      <section className="hero banner">
        <div className="wrap banner-in">
          <div>
            <h1>
              Umrah, Hajj and international travel.{" "}
              <span>Booked from Karachi.</span>
            </h1>
            <p className="lead">
              Air tickets, visas and tours worldwide. Tell us where you want to go and when. Book here, we confirm the
              price, and you pay once you say yes. Our office is in PECHS,
              Karachi, since 2024. English or{" "}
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

      <section className="build-banner" aria-labelledby="build-banner-title">
        <div className="wrap">
          <div className="build-banner-card">
            <div>
              <h2 id="build-banner-title">Build your own package</h2>
              <p>Pick what you want. We check it all and send you one price.</p>
              <ul>
                <li><NavIcon name="flights" />Flight</li>
                <li><Glyph name="hotel" />Hotel</li>
                <li><Glyph name="bus" />Transport</li>
                <li><Glyph name="passport" />Visa</li>
              </ul>
            </div>
            <BannerDoodles />
            <Link className="btn" href="/build-your-package/">
              Start building <span aria-hidden="true">→</span>
            </Link>
          </div>
        </div>
      </section>

      <PackageSection
        mode="featured"
        heading="Featured packages"
        packages={packages}
        initialToday={today}
      />

      <Destinations packages={packages} today={today} />

      <AirlineStrip />

      <ReviewsSection />

      <section className="sec feature services">
        <div className="wrap">
          <div className="doodle-head">
            <Doodles />
            <h2>What we book</h2>
            <p>For individuals, families, groups and companies.</p>
          </div>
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
