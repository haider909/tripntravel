import type { Metadata } from 'next';
import Link from 'next/link';
import { HeroSection, RelatedServices } from '@/components/HeroSection';
import { Glyph, type GlyphName } from '@/components/Icons';
import { JsonLd } from '@/components/JsonLd';
import { PAGE_META } from '@/lib/content';
import { buildPageJsonLd, buildPageMetadata } from '@/lib/seo';
import { requestLink } from '@/lib/site';

export const metadata: Metadata = buildPageMetadata(PAGE_META.corporate);

const PROPOSAL = requestLink('Company travel proposal. Company, travellers per year, usual routes');

const BENEFITS: Array<{ glyph: GlyphName; title: string; text: string }> = [
  { glyph: 'plane', title: 'Trips around your meetings', text: 'Business itineraries planned around your meetings.' },
  { glyph: 'hotel', title: 'Hotels where you work', text: 'Hotels close to offices, plants and venues.' },
  { glyph: 'group', title: 'Teams moved together', text: 'One plan for staff travelling to trainings and conferences.' },
  { glyph: 'briefcase', title: 'Every trip on record', text: 'Changes, reissues and updates, with a record of every trip.' },
];

const STEPS = [
  { title: 'Tell us', text: 'Your company, how many people travel and the usual routes.' },
  { title: 'We quote', text: 'You get a proposal with options and prices to approve.' },
  { title: 'We book and support', text: 'One coordinator books the trips and handles changes and reissues.' },
];

const SECTORS = ['FMCG', 'Pharmaceuticals', 'Banking', 'Technology', 'Engineering', 'Insurance', 'Education'];

export default function CorporateTravelPage() {
  return (
    <>
      <JsonLd json={buildPageJsonLd(PAGE_META.corporate)} />

      <HeroSection
        crumb={PAGE_META.corporate.crumb}
        title="Corporate travel agency in Karachi"
        intro="One coordinator for your staff's flights, hotels and visas. We keep each traveller's passport, visa and seat preferences on file, handle changes and reissues, and give you the full trip history."
        actions={
          <Link className="btn" href={PROPOSAL}>
            Request a company proposal
          </Link>
        }
      />

      <section className="sec">
        <div className="wrap">
          <h2>What you get</h2>
          <div className="grid corp-cards">
            {BENEFITS.map((b) => (
              <div key={b.title} className="box">
                <Glyph name={b.glyph} />
                <h3>{b.title}</h3>
                <p>{b.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="sec ink">
        <div className="wrap">
          <h2>How it works</h2>
          <ol className="steps corp-steps">
            {STEPS.map((step) => (
              <li key={step.title}>
                <b>{step.title}</b>
                {step.text}
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="sec">
        <div className="wrap">
          <div className="corp-mice">
            <Glyph name="suitcase" />
            <div>
              <h2>Meetings, incentives, conferences and exhibitions</h2>
              <p>
                We arrange MICE travel, including international exhibition participation. Tell us
                the city, dates and headcount.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="sec">
        <div className="wrap">
          <h2>Sectors we work with</h2>
          <ul className="corp-sectors">
            {SECTORS.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </div>
      </section>

      <section className="sec">
        <div className="wrap">
          <div className="corp-cta">
            <div>
              <h2>Planning travel for your company?</h2>
              <p>Tell us how your team travels and we will send a proposal.</p>
            </div>
            <Link className="btn" href={PROPOSAL}>
              Request a company proposal
            </Link>
          </div>
        </div>
      </section>

      <RelatedServices path={PAGE_META.corporate.path} />
    </>
  );
}
