import { Suspense } from 'react';
import type { Metadata } from 'next';
import { NoticeLanding } from '@/components/NoticeLanding';
import { PAGE_META } from '@/lib/content';
import { buildPageMetadata } from '@/lib/seo';

export const metadata: Metadata = buildPageMetadata(PAGE_META.notice);

export default function NoticePage() {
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
      <NoticeLanding />
    </Suspense>
  );
}
