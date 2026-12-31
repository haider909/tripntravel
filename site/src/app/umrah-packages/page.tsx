import type { Metadata } from 'next';
import Link from 'next/link';
import { BookingSteps } from '@/components/BookingSteps';
import { CurrencyConverter } from '@/components/CurrencyConverter';
import { FaqSection } from '@/components/FaqSection';
import { HeroPhoto, HeroSection, RelatedServices } from '@/components/HeroSection';
import { JsonLd } from '@/components/JsonLd';
import { PackageSection } from '@/components/PackageSection';
import { PrayerTimes } from '@/components/PrayerTimes';
import { FAQ_CHANGE, FAQ_HOW, FAQ_PAY, PAGE_META } from '@/lib/content';
import { fetchActivePackages } from '@/lib/packages.server';
import { buildPageJsonLd, buildPageMetadata } from '@/lib/seo';
import { fetchPrayerTimes, fetchRates } from '@/lib/umrah-info.server';
import { requestLink, todayIso } from '@/lib/site';

// Rebuilt at most once a minute, so visitors get a ready page and staff changes still show quickly.
export const revalidate = 60;
export const metadata: Metadata = buildPageMetadata(PAGE_META.umrah);

export default async function UmrahPackagesPage() {
  const today = todayIso();
  const [packages, prayers, rates] = await Promise.all([fetchActivePackages(), fetchPrayerTimes(), fetchRates()]);

  return (
    <>
      <JsonLd json={buildPageJsonLd({ ...PAGE_META.umrah, packages, today })} />

      <HeroSection
        crumb={PAGE_META.umrah.crumb}
        title="Umrah and Hajj packages from Karachi"
        intro="Umrah and Hajj travel: visa, flights, hotels near the Haram, transport and ziyarat, for individuals, families and groups."
        actions={
          <Link
            className="btn"
            href={requestLink('Umrah package request. Month, days, number of people')}
          >
            Request an Umrah package
          </Link>
        }
        picture={
          <HeroPhoto
            file="makkah.webp"
            alt="Pilgrims around the Kaaba in Makkah"
            width={800}
            height={500}
            lazy={false}
          />
        }
      />

      {prayers.length || rates ? (
        <section className="wrap trip-info" aria-label="Prayer times and currency">
          {prayers.length ? <PrayerTimes cities={prayers} /> : null}
          {rates ? <CurrencyConverter rates={rates} /> : null}
        </section>
      ) : null}

      <div className="wrap">
        <p className="link-row">
          <Link className="btn ghost" href="/umrah-calendar/">
            See all group departure dates
          </Link>
          <Link className="btn ghost" href="/build-your-package/">
            Build your own Umrah package
          </Link>
        </p>
      </div>

      <PackageSection
        mode="umrah"
        heading="Umrah packages and prices"
        packages={packages}
        initialToday={today}
      />

      <section className="sec">
        <div className="wrap">
          <h2>What we can arrange</h2>
          <div className="grid">
            <div className="box">
              <h3>Visa</h3>
              <p>We handle your Umrah or Hajj visa request. Each has its own rules, and the decision rests with the authority.</p>
            </div>
            <div className="box">
              <h3>Flights</h3>
              <p>Flights from Karachi, or from the city you are travelling from.</p>
            </div>
            <div className="box">
              <h3>Hotels</h3>
              <p>Hotels near the Haram in Makkah, and your stay in Madinah.</p>
            </div>
            <div className="box">
              <h3>Transport and ziyarat</h3>
              <p>Transfers between cities and visits to the holy sites.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="sec">
        <div className="wrap">
          <h2>Umrah or Hajj</h2>
          <div className="grid">
            <div className="box">
              <h3>Umrah</h3>
              <p>Can be performed through most of the year. Pick a group package above or ask for your own dates.</p>
              <p>
                <Link className="btn" href={requestLink('Umrah package request. Month, days, number of people')}>
                  Request Umrah
                </Link>
              </p>
            </div>
            <div className="box">
              <h3>Hajj</h3>
              <p>Performed once a year in Dhul Hijjah, with its own visa, rules and limited places. Ask us early and we will tell you what is open this season.</p>
              <p>
                <Link className="btn" href={requestLink('Hajj request. Number of people, city you fly from')}>
                  Ask about Hajj
                </Link>
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="sec">
        <div className="wrap">
          <h2>What to tell us</h2>
          <ul className="ticks">
            <li>The month you want to travel</li>
            <li>The city you fly from</li>
            <li>How many days</li>
            <li>How many people, with ages of any children</li>
          </ul>
        </div>
      </section>

      <section className="sec">
        <div className="wrap">
          <h2>Ziyarat on our group packages</h2>
          <div className="grid">
            <div className="box">
              <h3>Makkah</h3>
              <p>Ziyarat of the holy sites in Makkah.</p>
            </div>
            <div className="box">
              <h3>Madinah</h3>
              <p>Ziyarat in Madinah Munawara.</p>
            </div>
            <div className="box">
              <h3>Taif</h3>
              <p>A visit to Taif.</p>
            </div>
            <div className="box">
              <h3>Badr and Jaranah</h3>
              <p>Visits to Badr and Jaranah.</p>
            </div>
          </div>
          <p className="note">Check the package you choose for what it includes.</p>
        </div>
      </section>

      <section className="sec">
        <div className="wrap">
          <h2>Choosing your room</h2>
          <ul className="ticks">
            <li>Sharing bed: the lowest price</li>
            <li>Quad: four to a room</li>
            <li>Triple: three to a room</li>
            <li>Double: two to a room</li>
          </ul>
          <p className="row link-grid">
            <Link className="btn ghost" href="/guides/choose-an-umrah-package/">
              How to choose a package
            </Link>
            <Link className="btn ghost" href="/guides/umrah-with-family/">
              Umrah with children and elders
            </Link>
            <Link className="btn ghost" href="/hotels/">
              Hotels only
            </Link>
            <Link className="btn ghost" href="/transport/">
              Transport only
            </Link>
          </p>
        </div>
      </section>

      <section className="sec">
        <div className="wrap">
          <h2>Group Umrah</h2>
          <p>Travelling with 10 or more people? One plan and one point of contact.</p>
          <p>
            <Link
              className="btn"
              href={requestLink('Group Umrah rates. Month and group size')}
            >
              Request group rates
            </Link>
          </p>
        </div>
      </section>

      <BookingSteps />
      <FaqSection items={[FAQ_PAY, FAQ_HOW, FAQ_CHANGE]} />
      <RelatedServices path={PAGE_META.umrah.path} />
    </>
  );
}
