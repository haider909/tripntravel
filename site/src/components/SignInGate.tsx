'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { getCustomerSession } from '@/lib/auth';
import { IS_LOCAL_MODE } from '@/lib/site';

/** Booking and sending a request need a customer account. After signing in, the visitor comes back to the same page. */
export function SignInGate({ title, children }: { title: string; children: React.ReactNode }) {
  // null until the browser has been asked, as the server cannot know
  const [next, setNext] = useState<string | null>(null);
  const [allowed, setAllowed] = useState(false);

  useEffect(() => {
    const check = () => {
      setAllowed(IS_LOCAL_MODE || Boolean(getCustomerSession()));
      const query = new URLSearchParams(window.location.search).toString();
      setNext(window.location.pathname + (query ? `?${query}` : ''));
    };
    check();
    window.addEventListener('tt-auth', check);
    return () => window.removeEventListener('tt-auth', check);
  }, []);

  if (allowed) return <>{children}</>;

  return (
    <section className="sec booking">
      <div className="wrap">
        <h1>{title}</h1>
        {next === null ? (
          <p className="note" role="status">
            Loading…
          </p>
        ) : (
          <div className="panel-card center">
            <h2>Sign in to continue</h2>
            <p>You need an account to book or send a request. Our reply, your payment and your documents stay in My account.</p>
            <div className="actions middle">
              <Link className="btn" href={`/account/?next=${encodeURIComponent(next)}`}>
                Sign in or register
              </Link>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
