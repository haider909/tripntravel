'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { request } from '@/lib/supabase';
import { IS_LOCAL_MODE, SITE } from '@/lib/site';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type State = 'working' | 'confirmed' | 'unsubscribed' | 'invalid' | 'error';

export function NewsletterLanding() {
  const params = useSearchParams();
  const confirmToken = params.get('c') || '';
  const stopToken = params.get('u') || '';
  const action = UUID.test(confirmToken) ? 'confirm' : UUID.test(stopToken) ? 'stop' : '';
  const token = action === 'confirm' ? confirmToken : stopToken;
  const [state, setState] = useState<State>(!action || IS_LOCAL_MODE ? 'invalid' : 'working');

  useEffect(() => {
    if (!action || IS_LOCAL_MODE) return;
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
            <Link className="btn" href="/tours/">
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
