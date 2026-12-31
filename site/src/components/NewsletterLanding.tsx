'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { NewsletterForm } from './NewsletterForm';
import { packageHref } from '@/lib/packages';
import { request } from '@/lib/supabase';
import { SITE, formatPKR } from '@/lib/site';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface Featured {
  id: string;
  title: string;
  location: string | null;
  duration: string | null;
  price: number;
  type: string;
}

type State = 'working' | 'confirmed' | 'unsubscribed' | 'invalid' | 'error';

export function NewsletterLanding() {
  const params = useSearchParams();
  const ids = (params.get('p') || '')
    .split(',')
    .filter((x) => UUID.test(x))
    .slice(0, 12);
  if (ids.length && !params.get('c') && !params.get('u')) {
    return <FeaturedPackages ids={ids} />;
  }
  if (!params.get('c') && !params.get('u')) return <Join />;
  return <Subscription />;
}

/** The page opened by itself, without a link from one of our emails. */
function Join() {
  return (
    <section className="sec">
      <div className="wrap">
        <h1>Trips and offers by email</h1>
        <NewsletterForm />
        <div className="actions">
          <Link className="btn ghost" href="/packages/">
            See all packages
          </Link>
        </div>
      </div>
    </section>
  );
}

function FeaturedPackages({ ids }: { ids: string[] }) {
  const [items, setItems] = useState<Featured[] | null>(null);
  const [failed, setFailed] = useState(false);
  const key = ids.join(',');

  useEffect(() => {
    let active = true;
    request<Featured[]>(
      `/rest/v1/products?select=id,type,title,location,duration,price&active=eq.true&id=in.(${key})&order=price`,
    )
      .then((rows) => {
        if (active) setItems(rows);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [key]);

  return (
    <>
      <section className="hero">
        <div className="wrap">
          <p className="eyebrow">Newsletter</p>
          <h1>
            Featured <span>packages</span> this month
          </h1>
          <p className="crumb">Umrah, tours and visas, handled by TripnTravel.pk.</p>
        </div>
      </section>
      <section className="sec">
        <div className="wrap">
          {failed ? (
            <p className="note" role="alert">
              We could not load the packages right now. Please try again in a few minutes.
            </p>
          ) : !items ? (
            <p className="note" role="status">
              Loading…
            </p>
          ) : items.length === 0 ? (
            <p className="note">These packages are no longer available. See our current ones below.</p>
          ) : (
            <div className="cards newsletter-cards">
              {items.map((p) => (
                <article className="card" key={p.id}>
                  <p className="eyebrow">{p.type}</p>
                  <h2>
                    <Link className="card-title" href={packageHref(p)}>
                      {p.title}
                    </Link>
                  </h2>
                  <p className="note">{[p.location, p.duration].filter(Boolean).join(' · ')}</p>
                  <p>
                    <strong>{p.price > 0 ? `From ${formatPKR(p.price)}` : 'Price on request'}</strong>
                  </p>
                  <Link className="btn" href={`/request/?package=${p.id}`}>
                    Request this package
                  </Link>
                </article>
              ))}
            </div>
          )}
          <div className="actions middle">
            <Link className="btn ghost" href="/packages/">
              See all packages
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}

function Subscription() {
  const params = useSearchParams();
  const confirmToken = params.get('c') || '';
  const stopToken = params.get('u') || '';
  const action = UUID.test(confirmToken) ? 'confirm' : UUID.test(stopToken) ? 'stop' : '';
  const token = action === 'confirm' ? confirmToken : stopToken;
  const [state, setState] = useState<State>(!action ? 'invalid' : 'working');

  useEffect(() => {
    if (!action) return;
    let active = true;
    request<boolean>(
      `/rest/v1/rpc/${action === 'confirm' ? 'confirm_newsletter' : 'unsubscribe_newsletter'}`,
      { method: 'POST', body: { p_token: token } },
    )
      .then((ok) => {
        if (active) setState(ok ? (action === 'confirm' ? 'confirmed' : 'unsubscribed') : 'invalid');
      })
      .catch(() => {
        if (active) setState('error');
      });
    return () => {
      active = false;
    };
  }, [action, token]);

  const copy: Record<State, { eyebrow: string; title: string; text: string; alert?: boolean }> = {
    working: { eyebrow: 'Newsletter', title: 'One moment…', text: 'We are updating your subscription.' },
    confirmed: {
      eyebrow: 'Subscribed',
      title: 'You are on the list',
      text: 'Thank you. We will email you featured Umrah, tour and travel packages from time to time.',
    },
    unsubscribed: {
      eyebrow: 'Unsubscribed',
      title: 'You are unsubscribed',
      text: 'You will not get our newsletter any more. Your bookings and requests are not affected.',
    },
    invalid: {
      eyebrow: 'Newsletter',
      title: 'This link is not valid',
      text: 'It may be incomplete or already used. You can subscribe again from the bottom of any page.',
      alert: true,
    },
    error: {
      eyebrow: 'Newsletter',
      title: 'We could not do that right now',
      text: 'Please try the link again in a few minutes, or message us.',
      alert: true,
    },
  };
  const c = copy[state];

  return (
    <section className={`sec notice-page ${c.alert ? 'tone-alert' : 'tone-good'}`}>
      <div className="wrap">
        <div className="notice-card">
          <span className="notice-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              {c.alert ? (
                <>
                  <path d="M12 4l9 16H3z" />
                  <path d="M12 10v4.5M12 17.5v.1" />
                </>
              ) : (
                <path d="M5 12.5l4.5 4.5L19 7.5" />
              )}
            </svg>
          </span>
          <p className="eyebrow">{c.eyebrow}</p>
          <h1>{c.title}</h1>
          <p className="notice-text" role="status">
            {c.text}
          </p>
          <div className="actions middle">
            <Link className="btn" href="/packages/">
              See packages
            </Link>
            <Link className="btn ghost" href="/">
              Home
            </Link>
          </div>
          <p className="notice-help">
            Questions? Message us on{' '}
            <a href={SITE.wa('Hi, I have a question about the newsletter')} target="_blank" rel="noopener">
              WhatsApp
            </a>
            .
          </p>
        </div>
      </div>
    </section>
  );
}
