import type { Metadata } from 'next';
import { PolicyPage } from '@/components/PolicyPage';
import { PRIVACY } from '@/lib/policies';
import { buildPageMetadata } from '@/lib/seo';

export const metadata: Metadata = buildPageMetadata(PRIVACY);

export default function Page() {
  return <PolicyPage policy={PRIVACY} />;
}
