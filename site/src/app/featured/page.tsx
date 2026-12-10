import type { Metadata } from 'next';
import Link from 'next/link';
import { HeroSection } from '@/components/HeroSection';
import { PackageSection } from '@/components/PackageSection';
import { PAGE_META } from '@/lib/content';
import { fetchActivePackages } from '@/lib/packages.server';
import { buildPageMetadata } from '@/lib/seo';
import { todayIso } from '@/lib/site';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = buildPageMetadata(PAGE_META.featured);

export default async function FeaturedPage() {
  const today = todayIso();
  const packages = await fetchActivePackages();

  return (
    <>
      <HeroSection
        crumb={PAGE_META.featured.crumb}
        title="Featured Umrah and tour packages from Karachi"
        intro="Our current picks: Umrah, tours and visas from Karachi, with prices and departure dates."
        actions={
          <Link className="btn ghost" href="/packages/">
            See all packages
          </Link>
        }
      />
      <PackageSection mode="featured" heading="This month's picks" packages={packages} initialToday={today} />
    </>
  );
}
