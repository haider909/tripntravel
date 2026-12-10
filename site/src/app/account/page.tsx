import { Suspense } from 'react';
import type { Metadata } from 'next';
import { AccountClient } from '@/components/AccountClient';
import { JsonLd } from '@/components/JsonLd';
import { PaymentNote } from '@/components/PaymentNote';
import { PAGE_META } from '@/lib/content';
import { buildPageJsonLd, buildPageMetadata } from '@/lib/seo';

export const metadata: Metadata = buildPageMetadata(PAGE_META.account);

export default function AccountPage() {
  return (
    <>
      <JsonLd json={buildPageJsonLd(PAGE_META.account)} />
      <Suspense fallback={<section className="sec booking"><div className="wrap"><h1>My account</h1><p className="note">Loading…</p></div></section>}>
        <PaymentNote />
        <AccountClient />
      </Suspense>
    </>
  );
}
