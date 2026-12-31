import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { FaqSection } from '@/components/FaqSection';
import { HeroSection } from '@/components/HeroSection';
import { JsonLd } from '@/components/JsonLd';
import { FAQ_HOW, FAQ_PAY } from '@/lib/content';
import { routePath, routesFor, VISA_COUNTRIES, visaPath } from '@/lib/destinations';
import { brandTitle, buildPageJsonLd, buildPageMetadata } from '@/lib/seo';
import { requestLink } from '@/lib/site';

export const dynamicParams = false;
export function generateStaticParams() {
  return VISA_COUNTRIES.map((v) => ({ country: v.slug }));
}

type Props = { params: Promise<{ country: string }> };

const find = (slug: string) => VISA_COUNTRIES.find((v) => v.slug === slug);

function pageInfo(v: (typeof VISA_COUNTRIES)[number]) {
  return {
    path: visaPath(v),
    crumb: `${v.country} visa`,
    parent: { name: 'Visa services', path: '/visa-services/' },
    title: brandTitle(`${v.title}: Requirements`),
    description: `${v.title}: requirements, the documents you need and help applying, from TripnTravel in PECHS, Karachi. The embassy decides.`,
    image: v.slug === 'saudi-arabia' ? 'makkah.webp' : v.slug === 'turkey' ? 'istanbul.webp' : 'travellers.webp',
  };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const v = find((await params).country);
  return v ? buildPageMetadata(pageInfo(v)) : {};
}

export default async function VisaCountryPage({ params }: Props) {
  const v = find((await params).country);
  if (!v) notFound();
  const info = pageInfo(v);

  return (
    <>
      <JsonLd json={buildPageJsonLd(info)} />
      <HeroSection
        crumb={info.crumb}
        title={v.title}
        intro={v.intro}
        actions={
          <Link className="btn" href={requestLink(`${v.country} visa. Visa type, travel date, travellers`)}>
            Ask about this visa
          </Link>
        }
      />

      <section className="sec">
        <div className="wrap">
          <h2>Documents usually needed</h2>
          <ul className="ticks">
            {v.documents.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
          <p className="note">
            Requirements change. We send you the current list, fee and expected time before you apply.
          </p>
          <h2>Good to know</h2>
          <ul className="ticks">
            {v.tips.map((tip) => (
              <li key={tip}>{tip}</li>
            ))}
          </ul>
          <p className="row link-grid">
            <Link className="btn ghost" href="/guides/prepare-a-visa-file/">
              How to prepare your visa file
            </Link>
            {routesFor(v).map((r) => (
              <Link key={r.slug} className="btn ghost" href={routePath(r)}>
                Flights from Karachi to {r.city}
              </Link>
            ))}
            <Link className="btn ghost" href={v.slug === 'saudi-arabia' ? '/umrah-packages/' : '/tours/'}>
              {v.slug === 'saudi-arabia' ? 'Umrah packages' : 'Tour packages'}
            </Link>
            {v.slug === 'dubai' ? (
              <Link className="btn ghost" href="/guides/dubai-trip-from-karachi/">
                Planning a Dubai trip
              </Link>
            ) : null}
            <Link className="btn ghost" href="/hotels/">
              Hotels for your trip
            </Link>
            <Link className="btn ghost" href="/contact/">
              Bring your papers to our office
            </Link>
          </p>
        </div>
      </section>

      <FaqSection
        items={[
          { q: 'Can you guarantee my visa?', a: 'No. The embassy or authority decides every visa application.' },
          {
            q: 'How much does it cost and how long does it take?',
            a: 'Both depend on the visa type and change over time. Ask us and we send you the current fee and expected time.',
          },
          FAQ_PAY,
          FAQ_HOW,
        ]}
      />

      <section className="sec">
        <div className="wrap">
          <h2>Other visas</h2>
          <p className="row link-grid">
            {VISA_COUNTRIES.filter((o) => o.slug !== v.slug).map((o) => (
              <Link key={o.slug} className="btn ghost" href={visaPath(o)}>
                {o.country}
              </Link>
            ))}
          </p>
        </div>
      </section>
    </>
  );
}
