import type { Metadata } from 'next';
import Link from 'next/link';
import { JsonLd } from '@/components/JsonLd';
import { PAGE_META } from '@/lib/content';
import { buildPageJsonLd, buildPageMetadata } from '@/lib/seo';

export const metadata: Metadata = buildPageMetadata(PAGE_META.notFound);

export default function NotFound() {
  return (
    <>
      <JsonLd json={buildPageJsonLd(PAGE_META.notFound)} />
      <section className="hero">
        <div className="wrap hero-in">
          <div>
            <h1>Page not found</h1>
            <p className="lead">The page may have moved.</p>
            <p>
              <Link className="btn" href="/">
                Go to the home page
              </Link>{' '}
              <Link className="btn ghost" href="/packages/">
                See packages
              </Link>{' '}
              <Link className="btn ghost" href="/contact/">
                Contact us
              </Link>
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
