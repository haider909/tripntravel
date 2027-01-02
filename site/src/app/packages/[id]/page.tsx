import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { JsonLd } from '@/components/JsonLd';
import { ReviewsSection } from '@/components/ReviewsSection';
import { CityPrices } from '@/components/CityPrices';
import { WasPrice } from '@/components/WasPrice';
import { PriceCalendar } from '@/components/PriceCalendar';
import { TripHelp, VisaPackageInfo } from '@/components/PackageHelp';
import { ShareButton } from '@/components/ShareButton';
import { SavingsPlan } from '@/components/SavingsPlan';
import { cityPricesNow, filterOpenPackages, startsFrom, orderLink, otherDetails, packageHref, packageIdFromSlug, pictureSet, seatsText, tripDays, type PackageRecord } from '@/lib/packages';
import { fetchActivePackages } from '@/lib/packages.server';
import { AGENCY_SCHEMA, brandTitle, buildPageMetadata, clip, hasFixedPrice, stockOf } from '@/lib/seo';
import { formatPKR, formatShortDate, SITE, todayIso } from '@/lib/site';
import { aboutTrip, countryOf, inWords, searchTitle, sortDetails, tripPlaces } from '@/lib/tour-facts';

// Each package page is built on its first visit, then rebuilt at most once a minute.
export const revalidate = 60;
export function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ id: string }> };

async function findPackage(id: string) {
  const packages = await fetchActivePackages();
  const wanted = packageIdFromSlug(id);
  return packages.find((p) => p.id === wanted) || null;
}

/** The trip in a sentence or two, for tours only. */
function aboutText(p: PackageRecord, today: string, withPrice = true): string {
  if (p.type !== 'tour') return '';
  const next = (p.departures || []).filter((d) => d >= today).sort()[0];
  const cities = cityPricesNow(p).map((c) => `${formatPKR(c.price)} from ${c.city}`);
  const price = cities.length ? `${inWords(cities)},` : formatPKR(p.price);
  return aboutTrip(p, { price: withPrice ? price : undefined, date: next ? formatShortDate(next) : undefined });
}

/** Other open tours that share a country with this one, the most alike first. */
async function similarTours(p: PackageRecord, today: string): Promise<PackageRecord[]> {
  if (p.type !== 'tour') return [];
  const places = tripPlaces(p).map(countryOf);
  const shared = (other: PackageRecord) => tripPlaces(other).filter((name) => places.includes(countryOf(name))).length;
  return filterOpenPackages(await fetchActivePackages(), today)
    .filter((other) => other.type === 'tour' && other.id !== p.id && other.seats_left !== 0 && shared(other) > 0)
    .sort((a, b) => shared(b) - shared(a))
    .slice(0, 4);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await findPackage((await params).id);
  if (!p) return { title: 'Package not found | TripnTravel', robots: { index: false } };
  const trip = aboutText(p, todayIso(), false);
  const about = trip ? `${trip} From ${formatPKR(p.price)}` : [p.title, p.location, p.duration, hasFixedPrice(p) ? `from ${formatPKR(p.price)}` : '']
    .filter(Boolean)
    .join(' · ');
  // The trip itself matters more than our closing line, which is left out when there is no room.
  const closing = '. Book with TripnTravel in Karachi. Pay after we confirm.';
  const description = clip(about.length + closing.length <= 155 ? about + closing : about);
  const meta = buildPageMetadata({
    title: brandTitle(p.type === 'tour' ? searchTitle(p) : p.title),
    description,
    path: packageHref(p),
  });
  // Shows the package poster when the link is shared on WhatsApp.
  if (p.image_url) {
    const image = new URL(p.image_url, SITE.url).href;
    meta.openGraph = { ...meta.openGraph, images: [{ url: image, ...p.posterSize, alt: p.title }] };
    meta.twitter = { ...meta.twitter, images: [image] };
  }
  return meta;
}

export default async function PackagePage({ params }: Props) {
  const segment = (await params).id;
  const p = await findPackage(segment);
  if (!p) notFound();
  // Older id-only links, and links with an old name, move to the current readable address.
  if (`/packages/${segment}/` !== packageHref(p)) permanentRedirect(packageHref(p));

  const today = todayIso();
  const dates = (p.departures || []).filter((d) => d >= today).sort();
  const meta = [p.location, p.duration].filter(Boolean).join(' · ');
  const url = `${SITE.url}${packageHref(p)}`;
  const order = orderLink(p, today);
  // Staff type "… not included" among the notes; those get their own list.
  const excluded = (p.highlights || []).filter((line) => /\bnot included\b/i.test(line));
  const others = otherDetails(p).filter((line) => !excluded.includes(line));
  const { days, sights, rest: notes } =
    p.type === 'tour' ? sortDetails(p, others) : { days: [], sights: [], rest: others };
  const about = aboutText(p, today);
  const similar = await similarTours(p, today);
  const buyable = order.label === 'Book & pay';

  const jsonLd = JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [
      AGENCY_SCHEMA,
      // Only with a fixed price: hotels, transport and insurance are priced per night, per trip or on request.
      ...(hasFixedPrice(p) ? [{
        '@type': 'Product',
        name: p.title,
        description: about || meta || p.title,
        ...(p.image_url ? { image: new URL(p.image_url, SITE.url).href } : {}),
        brand: { '@id': AGENCY_SCHEMA['@id'] },
              offers: {
                '@type': 'Offer',
                price: p.price,
                priceCurrency: 'PKR',
                url,
                availability: stockOf(p, today),
                ...(dates.length ? { priceValidUntil: dates[dates.length - 1] } : {}),
                seller: { '@id': AGENCY_SCHEMA['@id'] },
              },
      }] : []),
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE.url}/` },
          { '@type': 'ListItem', position: 2, name: 'All packages', item: `${SITE.url}/packages/` },
          { '@type': 'ListItem', position: 3, name: p.title, item: url },
        ],
      },
    ],
  }).replace(/</g, '\\u003c');

  return (
    <>
      <JsonLd json={jsonLd} />
      <section className="sec package-page">
        <div className="wrap">
          <nav className="crumb-line" aria-label="Breadcrumb">
            <Link href="/">Home</Link> / <Link href="/packages/">All packages</Link> /{' '}
            <span aria-current="page">{p.title}</span>
          </nav>

          <div className={p.image_url ? 'package-layout' : undefined}>
            {p.image_url ? (
              <a href={p.image_url} target="_blank" rel="noopener" className="package-poster">
                <img
                  src={p.image_url}
                  srcSet={pictureSet(p)}
                  sizes="(max-width: 760px) 340px, 640px"
                  fetchPriority="high"
                  alt={`${p.title} poster`}
                  width={p.posterSize?.width}
                  height={p.posterSize?.height}
                />
              </a>
            ) : null}

            <div>
              <h1>{p.title}</h1>
              {meta ? <p className="note">{meta}</p> : null}
              {p.haram_distance || seatsText(p) ? (
                <p>
                  <b>
                    {[p.haram_distance ? `Hotel ${p.haram_distance} from the Haram` : '', seatsText(p)].filter(Boolean).join(' · ')}
                  </b>
                </p>
              ) : null}
              <p className="package-price">
                {startsFrom(p, today) ? <small>From</small> : null} {formatPKR(p.price)}
                <WasPrice p={p} />
              </p>
              <CityPrices p={p} />
              {dates.length ? (
                <PriceCalendar dates={dates} price={p.price} href={order.href} label={order.label} days={tripDays(p.duration)} />
              ) : p.departures?.length ? (
                <p>The listed dates have passed. Ask us for new ones.</p>
              ) : null}

              {p.type === 'umrah' && dates.length ? <SavingsPlan title={p.title} price={p.price} departure={dates[0]} /> : null}

              <div className="actions">
                {dates.length ? null : (
                  <Link className="btn" href={order.href}>
                    {order.label}
                  </Link>
                )}
                <a
                  className="btn ghost"
                  href={SITE.wa(`Hi, I am interested in "${p.title}" (${url})`)}
                  target="_blank"
                  rel="noopener"
                >
                  Ask on WhatsApp
                </a>
                <ShareButton title={p.title} />
              </div>

              {about ? <p>{about}</p> : null}

              {sights.length ? (
                <>
                  <h2>Tours and sights</h2>
                  <ul>
                    {sights.map((line, i) => (
                      <li key={i}>{line}</li>
                    ))}
                  </ul>
                </>
              ) : null}
              {days.length ? (
                <>
                  <h2>Day by day</h2>
                  <ul>
                    {days.map((line, i) => (
                      <li key={i}>{line}</li>
                    ))}
                  </ul>
                </>
              ) : null}
              {p.includes?.length ? (
                <>
                  <h2>What is included</h2>
                  <ul className="included">
                    {p.includes.map((line, i) => (
                      <li key={i}>{line}</li>
                    ))}
                  </ul>
                </>
              ) : null}
              {excluded.length ? (
                <>
                  <h2>Not included</h2>
                  <ul className="excluded">
                    {excluded.map((line, i) => (
                      <li key={i}>{line.replace(/\s*(\b(is|are)\s+)?\bnot included\.?\s*$/i, '') || line}</li>
                    ))}
                  </ul>
                </>
              ) : null}
              {notes.length ? (
                <>
                  <h2>Good to know</h2>
                  <ul>
                    {notes.map((line, i) => (
                      <li key={i}>{line}</li>
                    ))}
                  </ul>
                </>
              ) : null}
              {p.type === 'visa' ? <VisaPackageInfo p={p} /> : null}
              <p className="note">
                {buyable
                  ? 'Your booking is confirmed after we check your payment and seats.'
                  : p.type === 'hotel' || p.type === 'transport'
                    ? 'We confirm the price for your dates before you pay.'
                    : 'Ask us to confirm the price and seats before you pay.'}
              </p>
              {similar.length ? (
                <>
                  <h2>Similar tours</h2>
                  <ul className="trip-links">
                    {similar.map((other) => (
                      <li key={other.id}>
                        <Link href={packageHref(other)} prefetch={false}>
                          {other.title}
                        </Link>{' '}
                        <span>{formatPKR(other.price)}</span>
                      </li>
                    ))}
                  </ul>
                </>
              ) : null}
              <TripHelp p={p} />
            </div>
          </div>
        </div>
        <div className="buy-bar">
          <p>
            {startsFrom(p, today) ? <small>From</small> : null}
            <b>{formatPKR(p.price)}</b>
          </p>
          <Link className="btn" href={order.href}>
            {order.label}
          </Link>
        </div>
      </section>
      <ReviewsSection productTitle={p.title} />
    </>
  );
}
