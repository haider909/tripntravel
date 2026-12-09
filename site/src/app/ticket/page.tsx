import { Suspense } from 'react';
import type { Metadata } from 'next';
import { TicketLanding } from '@/components/TicketLanding';
import { PAGE_META } from '@/lib/content';
import { buildPageMetadata } from '@/lib/seo';

export const metadata: Metadata = buildPageMetadata(PAGE_META.ticket);

export default function TicketPage() {
  return (
    <Suspense
      fallback={
        <section className="sec notice-page">
          <div className="wrap">
            <p className="note" role="status">
              Loading your ticket…
            </p>
          </div>
        </section>
      }
    >
      <TicketLanding />
    </Suspense>
  );
}
