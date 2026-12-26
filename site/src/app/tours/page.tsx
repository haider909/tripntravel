import type { Metadata } from 'next';
import Link from 'next/link';
import { BookingSteps } from '@/components/BookingSteps';
import { FaqSection } from '@/components/FaqSection';
import { HeroPhoto, HeroSection, RelatedServices } from '@/components/HeroSection';
import { Glyph } from '@/components/Icons';
import { JsonLd } from '@/components/JsonLd';
import { PackageSection } from '@/components/PackageSection';
import { FAQ_CHANGE, FAQ_HOW, FAQ_PAY, PAGE_META, type FaqItem } from '@/lib/content';
import { cityPricesNow, filterOpenPackages, packageHref, soonestDeparture, type PackageRecord } from '@/lib/packages';
import { fetchActivePackages } from '@/lib/packages.server';
import { buildPageJsonLd, buildPageMetadata } from '@/lib/seo';
import { formatPKR, formatShortDate, requestLink, todayIso } from '@/lib/site';
import { countryOf, inWords, leavesFrom, tripLength, tripPlaces } from '@/lib/tour-facts';

// Rebuilt at most once a minute, so visitors get a ready page and staff changes still show quickly.
export const revalidate = 60;
export const metadata: Metadata = buildPageMetadata(PAGE_META.tours);

const POPULAR: ReadonlyArray<readonly [string, string]> = [
  ['Turkey', 'Istanbul city tour and Bosphorus cruise, Bursa, Antalya and Cappadocia.'],
  ['Baku', 'Old City, Flame Towers, Heydar Aliyev Center and Shahdag, in Azerbaijan.'],
  ['Malaysia', 'Kuala Lumpur, Putrajaya, Genting Highlands, Langkawi and Penang.'],
  ['Thailand', 'Bangkok, Phuket, Phi Phi Island, Pattaya and Coral Island.'],
  ['Bali', 'Ubud, Mount Batur, Gili Island, Seminyak and Nusa Penida.'],
  ['Dubai', 'On its own, or together with Baku in one trip.'],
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

/** "From" when the price depends on the city. */
const priceText = (p: PackageRecord) => `${cityPricesNow(p).length ? 'From ' : ''}${formatPKR(p.price)}`;

/** "Malaysia, Singapore and Thailand, 11 nights, leaves 21 Mar 2027" */
function tripLine(p: PackageRecord, today: string): string {
  const next = soonestDeparture(p, today);
  return [tripLength(p.duration), next === '9999' ? '' : `leaves ${formatShortDate(next)}`].filter(Boolean).join(', ');
}

/** Answers built from the packages that are open now, so they never name a trip that has gone. */
function tourFaqs(tours: PackageRecord[], today: string): FaqItem[] {
  const three = tours.filter((p) => tripPlaces(p).length === 3);
  const cities = ['Karachi', 'Lahore', 'Islamabad'].filter((city) => tours.some((p) => leavesFrom(p).includes(city)));
  return [
    ...(three.length
      ? [
          {
            q: 'Do you have 3 country tour packages from Pakistan?',
            a: `Yes. ${three
              .map((p) => `${inWords(tripPlaces(p))}: ${[priceText(p), tripLine(p, today)].filter(Boolean).join(', ')}.`)
              .join(' ')} You can also ask us to plan your own mix of countries.`,
          },
        ]
      : []),
    ...(cities.length > 1
      ? [
          {
            q: 'Which cities do the tours leave from?',
            a: `Our listed tours leave from ${inWords(cities, 'or')}. Ask us if a package does not name its city, or if you want to leave from another one.`,
          },
        ]
      : []),
    {
      q: 'Are the visa and flights included?',
      a: 'In many packages, yes. Each package page lists what is included, so check it before you book, or ask us.',
    },
  ];
}

export default async function ToursPage() {
  const today = todayIso();
  const packages = await fetchActivePackages();
  // Fully booked groups still show in the package list above, but are not offered again below it.
  const tours = filterOpenPackages(packages, today).filter((p) => p.type === 'tour' && p.seats_left !== 0);
  const byCountries = [2, 3, 4]
    .map((n) => ({ n, trips: tours.filter((p) => tripPlaces(p).length === n) }))
    .filter((group) => group.trips.length);
  // The lowest priced open tour that goes only to this place.
  const cheapest = (place: string) =>
    tours.filter((p) => tripPlaces(p).map(countryOf).join() === String(countryOf(place))).sort((a, b) => a.price - b.price)[0];

  return (
    <>
      <JsonLd json={buildPageJsonLd({ ...PAGE_META.tours, packages, today })} />

      <HeroSection
        crumb={PAGE_META.tours.crumb}
        title="Tour packages from Karachi and Pakistan"
        intro="Ready packages with prices below, or a trip planned around your days and budget: Northern Pakistan, the Gulf, Central Asia, the Far East and Europe."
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

      {byCountries.length ? (
        <section className="sec">
          <div className="wrap">
            <h2>Tours to more than one country</h2>
            <div className="grid country-trips">
              {byCountries.map(({ n, trips }) => (
                <div key={n} className="box">
                  <h3>{n} country tour packages</h3>
                  <ul className="trip-links">
                    {trips.map((p) => (
                      <li key={p.id}>
                        <Link href={packageHref(p)} prefetch={false}>
                          {inWords(tripPlaces(p))}
                        </Link>{' '}
                        <span>{[priceText(p), tripLine(p, today)].filter(Boolean).join(', ')}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      <section className="sec">
        <div className="wrap">
          <h2>Popular destinations and what to see</h2>
          <div className="grid corp-cards tour-places">
            {POPULAR.map(([name, text]) => {
              const trip = cheapest(name);
              return (
                <div key={name} className="box">
                  <h3>{name}</h3>
                  <p>{text}</p>
                  {trip ? (
                    <Link className="more" href={packageHref(trip)} prefetch={false} aria-label={`${name} tour from ${formatPKR(trip.price)}`}>
                      From {formatPKR(trip.price)}
                    </Link>
                  ) : null}
                </div>
              );
            })}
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
      <FaqSection items={[...tourFaqs(tours, today), FAQ_PAY, FAQ_HOW, FAQ_CHANGE]} />
      <RelatedServices path={PAGE_META.tours.path} />
    </>
  );
}
