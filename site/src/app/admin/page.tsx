import type { Metadata } from 'next';
import { StaffPortal } from '@/components/portal/StaffPortal';
import { PAGE_META } from '@/lib/content';
import { buildPageMetadata } from '@/lib/seo';

// Its own manifest, so staff can add the portal to their phone's home screen as a separate app.
export const metadata: Metadata = {
  ...buildPageMetadata(PAGE_META.portal),
  manifest: '/staff.webmanifest',
  appleWebApp: { capable: true, title: 'TT Staff' },
};

export default function AdminPortalPage() {
  return (
    <StaffPortal />
  );
}
