import Link from 'next/link';
import { filterOpenPackages } from '@/lib/packages';
import { fetchActivePackages } from '@/lib/packages.server';
import { buildPageJsonLd } from '@/lib/seo';
import { requestLink, SITE, todayIso } from '@/lib/site';
import { BookingSteps } from './BookingSteps';
import { HeroSection } from './HeroSection';
import { JsonLd } from './JsonLd';
import { PackageSection } from './PackageSection';

/** A page listing what staff have added of one kind: hotels, transport or insurance. */
export async function ServiceListPage({
  info,
  mode,
  title,
  intro,
  heading,
  ask,
  request,
}: {
  info: { path: string; crumb: string; title: string; description: string };
  mode: 'hotel' | 'transport' | 'insurance';
  title: string;
  intro: string;
  heading: string;
  ask: string;
  /** What the request form starts with, as "Subject. Hint". */
  request: string;
}) {
  const today = todayIso();
  const packages = await fetchActivePackages();
  const listed = filterOpenPackages(packages, today).some((p) => p.type === mode);

  return (
    <>
      <JsonLd json={buildPageJsonLd({ ...info, packages, today })} />
      <HeroSection
        crumb={info.crumb}
        title={title}
        intro={intro}
        actions={
          <span className="actions">
            <Link className="btn" href={requestLink(request)}>
              {ask}
            </Link>
            <a className="btn ghost" href={SITE.wa(`Hi, I am looking for: ${info.crumb}`)} target="_blank" rel="noopener">
              Ask on WhatsApp
            </a>
          </span>
        }
      />
      {/* With nothing listed yet, the page goes straight to how booking works instead of an empty list. */}
      {listed ? <PackageSection mode={mode} heading={heading} packages={packages} initialToday={today} /> : null}
      <BookingSteps />
    </>
  );
}
