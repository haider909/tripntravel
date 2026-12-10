'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { SITE } from '@/lib/site';

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <section className="sec notice-page tone-alert">
      <div className="wrap">
        <div className="notice-card" role="alert">
          <p className="eyebrow">Something went wrong</p>
          <h1>This page did not load</h1>
          <p className="notice-text">Please try again. If it keeps happening, message us and we will help.</p>
          <div className="actions middle">
            <button type="button" className="btn" onClick={() => retry()}>
              Try again
            </button>
            <Link className="btn ghost" href="/">
              Home
            </Link>
          </div>
          <p className="notice-help">
            <a href={SITE.wa('Hi, a page on your website did not load')} target="_blank" rel="noopener">
              Message us on WhatsApp
            </a>
          </p>
        </div>
      </div>
    </section>
  );
}
