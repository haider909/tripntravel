import type { Metadata } from 'next';
import Link from 'next/link';
import { BookingSteps } from '@/components/BookingSteps';
import { FaqSection } from '@/components/FaqSection';
import { HeroPhoto, HeroSection, RelatedServices } from '@/components/HeroSection';
import { Glyph, type GlyphName } from '@/components/Icons';
import { JsonLd } from '@/components/JsonLd';
import { PackageSection } from '@/components/PackageSection';
import { FAQ_CHANGE, FAQ_HOW, FAQ_PAY, PAGE_META } from '@/lib/content';
import { fetchActivePackages } from '@/lib/packages.server';
import { buildPageJsonLd, buildPageMetadata } from '@/lib/seo';
import { requestLink, todayIso } from '@/lib/site';

// Rebuilt at most once a minute, so visitors get a ready page and staff changes still show quickly.
export const revalidate = 60;
export const metadata: Metadata = buildPageMetadata(PAGE_META.tours);

const REGIONS: Array<{ glyph: GlyphName; title: string; text: string }> = [
  { glyph: 'pin', title: 'Northern Pakistan', text: 'Northern trips, planned on request.' },
  { glyph: 'plane', title: 'The Gulf', text: 'Gulf trips, planned around your days and budget.' },
  { glyph: 'suitcase', title: 'Central Asia', text: 'Including Baku and the wider region.' },
  { glyph: 'hotel', title: 'Far East and Europe', text: 'Including Turkey. Planned around your dates.' },
];

const POPULAR: ReadonlyArray<readonly [string, string]> = [
  ['Turkey', 'Istanbul city tour and Bosphorus cruise, Bursa, Antalya and Cappadocia.'],
  ['Azerbaijan', 'Baku Old City, Flame Towers, Heydar Aliyev Center and Shahdag.'],
  ['Malaysia', 'Kuala Lumpur, Putrajaya, Genting Highlands, Langkawi and Penang.'],
  ['Indonesia', 'Bali: Ubud, Mount Batur, Gili Island, Seminyak and Nusa Penida.'],
  ['Japan', 'Tokyo, Mount Fuji, Osaka, Kyoto and Nara.'],
  ['China', 'Beijing, Xi’an, Chongqing, Zhangjiajie, Furong and Shanghai.'],
  ['Uzbekistan', 'Tashkent, Samarkand and Bukhara.'],
  ['Egypt', 'Sharm el Sheikh, the Red Sea and Cairo.'],
];

const IDEAS: ReadonlyArray<readonly [string, string]> = [
  ['France', 'romance, culture and history'],
  ['UAE', 'luxury, modern cities and adventure'],
  ['Turkey', 'history, food and nature'],
  ['Switzerland', 'the Alps, lakes and scenery'],
  ['Malaysia', 'beaches, cities and variety'],
];

const WINTER = ['Switzerland', 'Finland', 'Austria', 'Norway', 'Canada'];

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
          <div className="grid corp-cards">
            {REGIONS.map((r) => (
              <div key={r.title} className="box">
                <Glyph name={r.glyph} />
                <h3>{r.title}</h3>
                <p>{r.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="sec">
        <div className="wrap">
          <h2>Popular destinations and what to see</h2>
          <div className="grid corp-cards tour-places">
            {POPULAR.map(([name, text]) => (
              <div key={name} className="box">
                <h3>{name}</h3>
                <p>{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="sec">
        <div className="wrap">
          <h2>More places to ask about</h2>
          <h3 className="country-chips-title">Five countries to put on your list</h3>
          <ul className="corp-sectors tour-ideas">
            {IDEAS.map(([name, why]) => (
              <li key={name}>
                <b>{name}</b> <span>{why}</span>
              </li>
            ))}
          </ul>
          <h3 className="country-chips-title">Winter: snow and mountain views</h3>
          <ul className="corp-sectors">
            {WINTER.map((name) => (
              <li key={name}>{name}</li>
            ))}
          </ul>
        </div>
      </section>

      <section className="sec">
        <div className="wrap split-2 tour-brief">
          <div className="corp-mice">
            <Glyph name="chat" />
            <div>
              <h2>What to tell us</h2>
              <ul className="ticks">
                <li>Destination</li>
                <li>Month or dates</li>
                <li>Number of days</li>
                <li>Number of travellers</li>
                <li>Your budget</li>
              </ul>
              <Link className="btn" href={requestLink('Tour planning. Destination, days, budget')}>
                Plan a tour
              </Link>
            </div>
          </div>
          <HeroPhoto
            file="mountain-lake.webp"
            alt="A person sitting on a wooden jetty facing a mountain lake"
            width={800}
            height={500}
            lazy
          />
        </div>
      </section>

      <section className="sec">
        <div className="wrap">
          <div className="corp-cta">
            <div>
              <h2>Travelling as a group?</h2>
              <p>Groups of 10 or more: students, delegations, families and company teams.</p>
            </div>
            <Link className="btn" href={requestLink('Group tour rates. Destination and group size')}>
              Request group rates
            </Link>
          </div>
        </div>
      </section>

      <BookingSteps />
      <FaqSection items={[FAQ_PAY, FAQ_HOW, FAQ_CHANGE]} />
      <RelatedServices path={PAGE_META.tours.path} />
    </>
  );
}
