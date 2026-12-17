import type { Metadata } from 'next';
import Link from 'next/link';
import { FaqSection } from '@/components/FaqSection';
import { HeroSection, RelatedServices } from '@/components/HeroSection';
import { Glyph, type GlyphName } from '@/components/Icons';
import { JsonLd } from '@/components/JsonLd';
import { PackageSection } from '@/components/PackageSection';
import { VISA_COUNTRIES, visaPath } from '@/lib/destinations';
import { FAQ_CHANGE, FAQ_HOW, FAQ_PAY, PAGE_META } from '@/lib/content';
import { fetchActivePackages } from '@/lib/packages.server';
import { buildPageJsonLd, buildPageMetadata } from '@/lib/seo';
import { requestLink, todayIso } from '@/lib/site';

// Countries without a page of their own (those are VISA_COUNTRIES). Each opens a visa request,
// or the page that covers it (Spain is a Schengen country).
const COUNTRIES: ReadonlyArray<readonly [string, string?]> = [
  ['Uzbekistan'], ['Singapore'], ['Indonesia'], ['Sri Lanka'], ['Cambodia'], ['Philippines'], ['South Korea'],
  ['Hong Kong'], ['China'], ['USA'], ['Canada'], ['Australia'], ['Spain', 'schengen'], ['Morocco'], ['Egypt'],
];

// Rebuilt at most once a minute, so visitors get a ready page and staff changes still show quickly.
export const revalidate = 60;
export const metadata: Metadata = buildPageMetadata(PAGE_META.visas);

const HELP: Array<{ glyph: GlyphName; title: string; text: string }> = [
  { glyph: 'passport', title: 'Requirements', text: 'We tell you what the visa you need asks for.' },
  { glyph: 'shield', title: 'Document checklist', text: 'We send you a list so your file is complete.' },
  { glyph: 'pin', title: 'Appointments', text: 'We help arrange your appointment where one is needed.' },
  { glyph: 'plane', title: 'Submission', text: 'We handle the file and its submission.' },
];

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
          <div className="grid corp-cards">
            {HELP.map((h) => (
              <div key={h.title} className="box">
                <Glyph name={h.glyph} />
                <h3>{h.title}</h3>
                <p>{h.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="sec">
        <div className="wrap">
          <h2>Countries we help with</h2>
          <p className="note">Pick a country to see the documents it usually asks for.</p>
          <p className="row link-grid visa-grid">
            {VISA_COUNTRIES.map((v) => (
              <Link key={v.slug} className="btn ghost" href={visaPath(v)}>
                {v.title.replace(/ from Karachi$/, '')}
              </Link>
            ))}
          </p>
          <h3 className="country-chips-title">Other countries</h3>
          <ul className="country-chips">
            {COUNTRIES.map(([name, slug]) => (
              <li key={name}>
                <Link href={slug ? `/visa-services/${slug}/` : requestLink(`${name} visa. Visa type and travel date`)}>
                  {name}
                </Link>
              </li>
            ))}
          </ul>
          <p className="note">
            Not listed?{' '}
            <Link href={requestLink('Visa. Country, visa type and travel date')}>Ask us about any country</Link>.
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
