import type { Metadata } from 'next';
import Link from 'next/link';
import { BookingSteps } from '@/components/BookingSteps';
import { FaqSection } from '@/components/FaqSection';
import { HeroPhoto, HeroSection, RelatedServices } from '@/components/HeroSection';
import { JsonLd } from '@/components/JsonLd';
import { PackageSection } from '@/components/PackageSection';
import { FAQ_CHANGE, FAQ_HOW, FAQ_PAY, PAGE_META } from '@/lib/content';
import { fetchActivePackages } from '@/lib/packages.server';
import { buildPageJsonLd, buildPageMetadata } from '@/lib/seo';
import { requestLink, todayIso } from '@/lib/site';

// Rebuilt at most once a minute, so visitors get a ready page and staff changes still show quickly.
export const revalidate = 60;
export const metadata: Metadata = buildPageMetadata(PAGE_META.tours);

export default async function ToursPage() {
  const today = todayIso();
  const packages = await fetchActivePackages();

  return (
    <>
      <JsonLd json={buildPageJsonLd({ ...PAGE_META.tours, packages, today })} />

      <HeroSection
        crumb={PAGE_META.tours.crumb}
        title="Tours planned from Karachi"
        intro="Northern Pakistan, the Gulf, Central Asia, the Far East and Europe, planned around your days and budget."
        actions={
          <Link className="btn" href={requestLink('Tour planning. Destination, days, budget')}>
            Plan a tour
          </Link>
        }
        picture={
          <HeroPhoto
            file="istanbul.webp"
            alt="The Blue Mosque in Istanbul"
            width={800}
            height={500}
            lazy={false}
          />
        }
      />

      <PackageSection
        mode="tour"
        heading="Tour packages and prices"
        packages={packages}
        initialToday={today}
      />

      <section className="sec">
        <div className="wrap">
          <h2>Where we plan tours</h2>
          <div className="grid">
            <div className="box">
              <h3>Northern Pakistan</h3>
              <p>Hunza and other northern destinations.</p>
            </div>
            <div className="box">
              <h3>The Gulf</h3>
              <p>Gulf trips, planned around your days and budget.</p>
            </div>
            <div className="box">
              <h3>Central Asia</h3>
              <p>Including Baku and the wider region.</p>
            </div>
            <div className="box">
              <h3>Far East and Europe</h3>
              <p>Including Turkey. Planned around your dates.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="sec">
        <div className="wrap">
          <h2>Popular destinations and what to see</h2>
          <div className="grid">
            <div className="box">
              <h3>Turkey</h3>
              <p>Istanbul city tour and Bosphorus cruise, Bursa, Antalya and Cappadocia.</p>
            </div>
            <div className="box">
              <h3>Azerbaijan</h3>
              <p>Baku Old City, Flame Towers, Heydar Aliyev Center and Shahdag.</p>
            </div>
            <div className="box">
              <h3>Malaysia</h3>
              <p>Kuala Lumpur, Putrajaya, Genting Highlands, Langkawi and Penang.</p>
            </div>
            <div className="box">
              <h3>Indonesia</h3>
              <p>Bali: Ubud, Mount Batur, Gili Island, Seminyak and Nusa Penida.</p>
            </div>
            <div className="box">
              <h3>Japan</h3>
              <p>Tokyo, Mount Fuji, Osaka, Kyoto and Nara.</p>
            </div>
            <div className="box">
              <h3>China</h3>
              <p>Beijing, Xi’an, Chongqing, Zhangjiajie, Furong and Shanghai.</p>
            </div>
            <div className="box">
              <h3>Uzbekistan</h3>
              <p>Tashkent, Samarkand and Bukhara.</p>
            </div>
            <div className="box">
              <h3>Egypt</h3>
              <p>Sharm el Sheikh, the Red Sea and Cairo.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="sec">
        <div className="wrap">
          <h2>Five countries to put on your list</h2>
          <div className="grid">
            <div className="box">
              <h3>France</h3>
              <p>Romance, culture and history.</p>
            </div>
            <div className="box">
              <h3>UAE</h3>
              <p>Luxury, modern cities and adventure.</p>
            </div>
            <div className="box">
              <h3>Turkey</h3>
              <p>History, food and nature.</p>
            </div>
            <div className="box">
              <h3>Switzerland</h3>
              <p>The Alps, lakes and scenery.</p>
            </div>
            <div className="box">
              <h3>Malaysia</h3>
              <p>Beaches, cities and variety.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="sec">
        <div className="wrap">
          <h2>Winter destinations</h2>
          <p>
            For snow and mountain views, ask us about Switzerland, Finland, Austria, Norway and
            Canada.
          </p>
        </div>
      </section>

      <section className="sec">
        <div className="wrap">
          <h2>What to tell us</h2>
          <div className="split-2">
            <ul className="ticks">
              <li>Destination</li>
              <li>Month or dates</li>
              <li>Number of days</li>
              <li>Number of travellers</li>
              <li>Your budget</li>
            </ul>
            <HeroPhoto
              file="mountain-lake.webp"
              alt="A person sitting on a wooden jetty facing a mountain lake"
              width={800}
              height={500}
              lazy
            />
          </div>
        </div>
      </section>

      <section className="sec">
        <div className="wrap">
          <h2>Group tours</h2>
          <p>Groups of 10 or more: students, delegations, families and company teams.</p>
          <p>
            <Link
              className="btn"
              href={requestLink('Group tour rates. Destination and group size')}
            >
              Request group rates
            </Link>
          </p>
        </div>
      </section>

      <BookingSteps />
      <FaqSection items={[FAQ_PAY, FAQ_HOW, FAQ_CHANGE]} />
      <RelatedServices path={PAGE_META.tours.path} />
    </>
  );
}
