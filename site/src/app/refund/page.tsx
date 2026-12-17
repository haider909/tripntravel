import type { Metadata } from 'next';
import { RefundRequestClient } from '@/components/RefundRequestClient';
import { SignInGate } from '@/components/SignInGate';
import { PAGE_META } from '@/lib/content';
import { buildPageMetadata } from '@/lib/seo';

export const metadata: Metadata = buildPageMetadata(PAGE_META.refund);

export default function RefundPage() {
  return <SignInGate title="Request a refund"><RefundRequestClient /></SignInGate>;
}
