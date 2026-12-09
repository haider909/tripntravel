import { Suspense } from 'react';
import type { Metadata } from 'next';
import { BookFlightClient } from '@/components/BookFlightClient';
import { JsonLd } from '@/components/JsonLd';
import { PAGE_META } from '@/lib/content';
import { buildPageJsonLd, buildPageMetadata } from '@/lib/seo';

export const metadata: Metadata = buildPageMetadata(PAGE_META.book);

export default function BookPage() {
  return (
    <>
      <JsonLd json={buildPageJsonLd(PAGE_META.book)} />
      <Suspense fallback={<section className="sec booking"><div className="wrap"><h1>Book a flight</h1><p className="note">Loading…</p></div></section>}>
        <BookFlightClient />
      </Suspense>
    </>
  );
}
