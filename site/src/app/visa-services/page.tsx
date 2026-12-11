import type { Metadata } from 'next';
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
          <p>
            Ask us about visas for the UAE, Saudi Arabia, Turkey, Azerbaijan, Uzbekistan, Malaysia,
            Thailand, Singapore, Indonesia, Sri Lanka, Cambodia, the Philippines, South Korea, Hong
            Kong, China, the UK, the USA, Canada, Australia, Spain, Morocco and Egypt.
          </p>
          <p className="row">
            {VISA_COUNTRIES.map((v) => (
              <Link key={v.slug} className="btn ghost" href={visaPath(v)}>
                {v.title}
              </Link>
            ))}
          </p>
        </div>
      </section>

      <section className="sec">
        <div className="wrap">
          <h2>What to send us first</h2>
          <ul className="ticks">
            <li>The country you want to visit</li>
            <li>Type of visa: tourist, business or visit</li>
            <li>Your travel dates</li>
            <li>Number of travellers</li>
            <li>A passport copy</li>
          </ul>
        </div>
      </section>

      <section className="sec">
        <div className="wrap">
          <h2>First international trip? Check these five things</h2>
          <ul className="ticks">
            <li>Passport validity</li>
            <li>Visa requirements</li>
            <li>Travel insurance</li>
            <li>Baggage rules</li>
            <li>Local currency</li>
          </ul>
        </div>
      </section>

      <section className="sec">
        <div className="wrap">
          <h2>Travel insurance</h2>
          <p>
            We also arrange medical and Schengen-compliant cover where the trip or visa needs it.
          </p>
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
