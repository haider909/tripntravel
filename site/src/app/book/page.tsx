import { Suspense } from 'react';
import type { Metadata } from 'next';
import { BookFlightClient } from '@/components/BookFlightClient';
import { SignInGate } from '@/components/SignInGate';
import { JsonLd } from '@/components/JsonLd';
import { PAGE_META } from '@/lib/content';
import { buildPageJsonLd, buildPageMetadata } from '@/lib/seo';

export const metadata: Metadata = buildPageMetadata(PAGE_META.book);

export default function BookPage() {
  return (
    <>
      <JsonLd json={buildPageJsonLd(PAGE_META.book)} />
      <Suspense fallback={<section className="sec booking"><div className="wrap"><h1>Book a flight from Karachi</h1><p>Request a one-way or return flight in three steps. We send you the fare by email before anything is booked.</p><p className="note" role="status">Loading the booking form…</p></div></section>}>
        <SignInGate title="Book a flight"><BookFlightClient /></SignInGate>
      </Suspense>
    </>
  );
}
