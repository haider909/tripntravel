import Link from 'next/link';
import { POLICY_UPDATED, PRIVACY, REFUNDS, TERMS, type Policy } from '@/lib/policies';
import { buildPageJsonLd } from '@/lib/seo';
import { SITE } from '@/lib/site';
import { JsonLd } from './JsonLd';
import { HeroSection } from './HeroSection';

export function PolicyPage({ policy }: { policy: Policy }) {
  return (
    <>
      <JsonLd json={buildPageJsonLd(policy)} />
      <HeroSection crumb={policy.crumb} title={policy.heading} intro={policy.intro} />
      <section className="sec">
        <div className="wrap prose">
          {policy.sections.map((s) => (
            <div key={s.h}>
              <h2>{s.h}</h2>
              {s.text ? <p>{s.text}</p> : null}
              {s.list ? (
                <ul className="ticks">
                  {s.list.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          ))}
          <h2>Questions</h2>
          <p>
            Call <a href={`tel:+${SITE.callDigits}`}>{SITE.callPhone}</a>, WhatsApp{' '}
            <a href={SITE.wa('Salam TripnTravel.')} target="_blank" rel="noopener">{SITE.phone}</a>, email{' '}
            <a href={`mailto:${SITE.email}`}>{SITE.email}</a>, or visit us at {SITE.address}.
          </p>
          <p className="note">Last updated {POLICY_UPDATED}.</p>
          <p className="row">
            {[PRIVACY, TERMS, REFUNDS]
              .filter((p) => p.path !== policy.path)
              .map((p) => (
                <Link key={p.path} className="btn ghost" href={p.path}>
                  {p.crumb}
                </Link>
              ))}
          </p>
        </div>
      </section>
    </>
  );
}
