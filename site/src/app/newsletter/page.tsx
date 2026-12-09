import { Suspense } from 'react';
import type { Metadata } from 'next';
import { NewsletterLanding } from '@/components/NewsletterLanding';
import { PAGE_META } from '@/lib/content';
import { buildPageMetadata } from '@/lib/seo';

export const metadata: Metadata = buildPageMetadata(PAGE_META.newsletter);

export default function NewsletterPage() {
  return (
    <Suspense
      fallback={
        <section className="sec notice-page">
          <div className="wrap">
            <p className="note" role="status">
              Loading…
            </p>
          </div>
        </section>
      }
    >
      <NewsletterLanding />
    </Suspense>
  );
}
