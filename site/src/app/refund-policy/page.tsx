import type { Metadata } from 'next';
import { PolicyPage } from '@/components/PolicyPage';
import { REFUNDS } from '@/lib/policies';
import { buildPageMetadata } from '@/lib/seo';

export const metadata: Metadata = buildPageMetadata(REFUNDS);

export default function Page() {
  return <PolicyPage policy={REFUNDS} />;
}
