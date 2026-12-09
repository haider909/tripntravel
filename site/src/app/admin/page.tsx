import type { Metadata } from 'next';
import { StaffPortal } from '@/components/portal/StaffPortal';
import { PAGE_META } from '@/lib/content';
import { buildPageMetadata } from '@/lib/seo';

export const metadata: Metadata = buildPageMetadata(PAGE_META.portal);

export default function AdminPortalPage() {
  return (
    <StaffPortal />
  );
}
