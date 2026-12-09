import type { Metadata } from 'next';
import { JsonLd } from '@/components/JsonLd';
import { StaffPortal } from '@/components/portal/StaffPortal';
import { PAGE_META } from '@/lib/content';
import { buildPageJsonLd, buildPageMetadata } from '@/lib/seo';

export const metadata: Metadata = buildPageMetadata(PAGE_META.portal);

export default function AdminPortalPage() {
  return (
    <>
      <JsonLd json={buildPageJsonLd(PAGE_META.portal)} />
      <StaffPortal />
    </>
  );
}
