import { Suspense } from 'react';
import type { Metadata } from 'next';
import { SignInGate } from '@/components/SignInGate';
import { JsonLd } from '@/components/JsonLd';
import { RequestBookingClient } from '@/components/RequestBookingClient';
import { PAGE_META } from '@/lib/content';
import { buildPageJsonLd, buildPageMetadata } from '@/lib/seo';

export const metadata: Metadata = buildPageMetadata(PAGE_META.request);

export default function RequestPage() {
  return (
    <>
      <JsonLd json={buildPageJsonLd(PAGE_META.request)} />
      <Suspense fallback={<section className="sec booking"><div className="wrap"><h1>Book or send a request</h1><p className="note">Loading…</p></div></section>}>
        <SignInGate title="Book or send a request"><RequestBookingClient /></SignInGate>
      </Suspense>
    </>
  );
}
