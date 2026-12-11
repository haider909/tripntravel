import Link from 'next/link';
import { fetchActivePackages } from '@/lib/packages.server';
import { buildPageJsonLd } from '@/lib/seo';
import { requestLink, todayIso } from '@/lib/site';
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

  return (
    <>
      <JsonLd json={buildPageJsonLd({ ...info, packages, today })} />
      <HeroSection
        crumb={info.crumb}
        title={title}
        intro={intro}
        actions={
          <Link className="btn" href={requestLink(request)}>
            {ask}
          </Link>
        }
      />
      <PackageSection mode={mode} heading={heading} packages={packages} initialToday={today} />
    </>
  );
}
