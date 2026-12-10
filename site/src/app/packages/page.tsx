import type { Metadata } from 'next';
import Link from 'next/link';
import { HeroSection } from '@/components/HeroSection';
import { JsonLd } from '@/components/JsonLd';
import { PackageSection } from '@/components/PackageSection';
import { PAGE_META } from '@/lib/content';
import { fetchActivePackages } from '@/lib/packages.server';
import { buildPageJsonLd, buildPageMetadata } from '@/lib/seo';
import { requestLink, todayIso } from '@/lib/site';

// Rebuilt at most once a minute, so visitors get a ready page and staff changes still show quickly.
export const revalidate = 60;
export const metadata: Metadata = buildPageMetadata(PAGE_META.packages);

export default async function PackagesPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string }>;
}) {
  const today = todayIso();
  const [{ type }, packages] = await Promise.all([searchParams, fetchActivePackages()]);

  return (
    <>
      <JsonLd json={buildPageJsonLd({ ...PAGE_META.packages, packages, today })} />

      <HeroSection
        crumb={PAGE_META.packages.crumb}
        title="All packages and prices"
        intro="Every Umrah, tour and visa offer we have open now. Filter by type, search a country, and book online."
        actions={
          <Link
            className="btn"
            href={requestLink('Custom trip. Where, when and how many people')}
          >
            Ask for something else
          </Link>
        }
      />

      <PackageSection
        mode="all"
        heading="Every package we have open"
        packages={packages}
        initialToday={today}
        initialType={type || ''}
      />
    </>
  );
}
