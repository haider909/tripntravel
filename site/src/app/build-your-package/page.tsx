import type { Metadata } from 'next';
import { BuildPackageClient, type PackageOption } from '@/components/BuildPackageClient';
import { JsonLd } from '@/components/JsonLd';
import { PAGE_META } from '@/lib/content';
import { isGroupPrice, type PackageRecord } from '@/lib/packages';
import { fetchActivePackages } from '@/lib/packages.server';
import { buildPageJsonLd, buildPageMetadata } from '@/lib/seo';

export const metadata: Metadata = buildPageMetadata(PAGE_META.buildPackage);
export const revalidate = 60;

const slim = (p: PackageRecord): PackageOption => ({
  id: p.id,
  title: p.title,
  location: p.location,
  duration: p.duration,
  price: p.price,
  group: isGroupPrice(p),
});

export default async function BuildPackagePage() {
  const packages = await fetchActivePackages();
  const of = (type: PackageRecord['type']) => packages.filter((p) => p.type === type).map(slim);
  return (
    <>
      <JsonLd json={buildPageJsonLd(PAGE_META.buildPackage)} />
      <BuildPackageClient options={{ hotels: of('hotel'), transport: of('transport'), visas: of('visa') }} />
    </>
  );
}
