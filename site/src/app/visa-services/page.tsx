import type { Metadata } from 'next';
import { Fragment } from 'react';
import Link from 'next/link';
import { FaqSection } from '@/components/FaqSection';
import { HeroSection, RelatedServices } from '@/components/HeroSection';
import { JsonLd } from '@/components/JsonLd';
import { PackageSection } from '@/components/PackageSection';
import { VISA_COUNTRIES, visaPath } from '@/lib/destinations';
import { FAQ_CHANGE, FAQ_HOW, FAQ_PAY, PAGE_META } from '@/lib/content';
import { fetchActivePackages } from '@/lib/packages.server';
import { buildPageJsonLd, buildPageMetadata } from '@/lib/seo';
import { requestLink, todayIso } from '@/lib/site';

// A country with its own page opens that page; the rest open a visa request for that country.
const COUNTRIES: ReadonlyArray<readonly [string, string?]> = [
  ['UAE', 'dubai'], ['Saudi Arabia', 'saudi-arabia'], ['Turkey', 'turkey'], ['Azerbaijan', 'azerbaijan'], ['Uzbekistan'],
  ['Malaysia', 'malaysia'], ['Thailand', 'thailand'], ['Singapore'], ['Indonesia'], ['Sri Lanka'], ['Cambodia'], ['Philippines'],
  ['South Korea'], ['Hong Kong'], ['China'], ['UK', 'uk'], ['USA'], ['Canada'], ['Australia'], ['Spain'],
  ['Morocco'], ['Egypt'],
];

// Rebuilt at most once a minute, so visitors get a ready page and staff changes still show quickly.
export const revalidate = 60;
export const metadata: Metadata = buildPageMetadata(PAGE_META.visas);

export default async function VisaServicesPage() {
  const today = todayIso();
  const packages = await fetchActivePackages();

  return (
    <>
      <JsonLd json={buildPageJsonLd({ ...PAGE_META.visas, packages, today })} />

      <HeroSection
        crumb={PAGE_META.visas.crumb}
        title="Visa services in Karachi"
        intro="Help with tourist, business and visit visas. The embassy or authority makes the decision."
        actions={
          <Link
            className="btn"
            href={requestLink('Visa application. Country, visa type, travel date')}
          >
            Apply for a visa
          </Link>
        }
      />

      <PackageSection
        mode="visa"
        heading="Visa fees"
        packages={packages}
        initialToday={today}
      />

      <section className="sec">
        <div className="wrap">
          <h2>How we help</h2>
          <div className="grid">
            <div className="box">
              <h3>Requirements</h3>
              <p>We tell you what the visa you need asks for.</p>
            </div>
            <div className="box">
              <h3>Document checklist</h3>
              <p>We send you a list so your file is complete.</p>
            </div>
            <div className="box">
              <h3>Appointments</h3>
              <p>We help arrange your appointment where one is needed.</p>
            </div>
            <div className="box">
              <h3>Submission</h3>
              <p>We handle the file and its submission.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="sec">
        <div className="wrap">
          <h2>Countries we help with</h2>
          <p className="country-links">
            Ask us about visas for{' '}
            {COUNTRIES.map(([name, slug], i) => (
              <Fragment key={name}>
                {i === 0 ? '' : i === COUNTRIES.length - 1 ? ' and ' : ', '}
                {/^(UAE|UK|USA|Philippines)$/.test(name) ? 'the ' : ''}
                <Link
                  href={slug ? `/visa-services/${slug}/` : requestLink(`${name} visa. Visa type and travel date`)}
                >
                  {name}
                </Link>
              </Fragment>
            ))}
            .
          </p>
          <p className="row link-grid">
            {VISA_COUNTRIES.map((v) => (
              <Link key={v.slug} className="btn ghost" href={visaPath(v)}>
                {v.title}
              </Link>
            ))}
          </p>
        </div>
      </section>

      <section className="sec">
        <div className="wrap visa-prep">
          <div className="visa-prep-card">
            <h2>What to send us first</h2>
            <ol className="ticks numbered">
              <li>The country you want to visit</li>
              <li>Type of visa: tourist, business or visit</li>
              <li>Your travel dates</li>
              <li>Number of travellers</li>
              <li>A passport copy</li>
            </ol>
            <Link className="btn" href={requestLink('Visa. Country, visa type, travel dates, travellers')}>
              Send your details
            </Link>
          </div>
          <div className="visa-prep-card">
            <h2>First trip abroad? Check these five things</h2>
            <ul className="ticks">
              <li>Passport validity</li>
              <li>Visa requirements</li>
              <li>Travel insurance</li>
              <li>Baggage rules</li>
              <li>Local currency</li>
            </ul>
            <p className="note">
              We also arrange medical and Schengen-compliant travel insurance when the trip or visa
              needs it. <Link href="/insurance/">See travel insurance</Link>
            </p>
          </div>
        </div>
      </section>

      <FaqSection
        items={[
          {
            q: 'Can you guarantee my visa?',
            a: 'No. The embassy or authority decides every visa application.',
          },
          FAQ_PAY,
          FAQ_HOW,
          FAQ_CHANGE,
        ]}
      />
      <RelatedServices path={PAGE_META.visas.path} />
    </>
  );
}
