import type { Metadata } from 'next';
import { PolicyPage } from '@/components/PolicyPage';
import { TERMS } from '@/lib/policies';
import { buildPageMetadata } from '@/lib/seo';

export const metadata: Metadata = buildPageMetadata(TERMS);

export default function Page() {
  return <PolicyPage policy={TERMS} />;
}
