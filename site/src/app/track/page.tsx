import type { Metadata } from 'next';
import { JsonLd } from '@/components/JsonLd';
import { TrackRequestClient } from '@/components/TrackRequestClient';
import { PAGE_META } from '@/lib/content';
import { buildPageJsonLd, buildPageMetadata } from '@/lib/seo';

export const metadata: Metadata = buildPageMetadata(PAGE_META.track);

export default function TrackPage() {
  return (
    <>
      <JsonLd json={buildPageJsonLd(PAGE_META.track)} />
      <TrackRequestClient />
    </>
  );
}
