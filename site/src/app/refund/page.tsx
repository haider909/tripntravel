import type { Metadata } from 'next';
import { RefundRequestClient } from '@/components/RefundRequestClient';
import { PAGE_META } from '@/lib/content';
import { buildPageMetadata } from '@/lib/seo';

export const metadata: Metadata = buildPageMetadata(PAGE_META.refund);

export default function RefundPage() {
  return <RefundRequestClient />;
}
