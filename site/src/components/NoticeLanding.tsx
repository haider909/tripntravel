'use client';

import React from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { FALLBACK_NOTICE, NOTICES, type NoticeInfo } from '@/lib/notices';
import { SITE } from '@/lib/site';

const ICONS: Record<NoticeInfo['icon'], React.ReactNode> = {
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  tag: (
    <>
      <path d="M3 12.5V4h8.5L21 13.5 13.5 21z" />
      <circle cx="7.5" cy="8.5" r="1.2" />
    </>
  ),
  card: (
    <>
      <rect x="3" y="5.5" width="18" height="13" rx="2" />
      <path d="M3 10h18M7 15h4" />
    </>
  ),
  plane: <path d="M21 3L3 10.5l6.5 2.5L12 20l2.5-6.5L21 3zM9.5 13L21 3" />,
  refund: (
    <>
      <path d="M4 12a8 8 0 1 0 2.5-5.8" />
      <path d="M4 4v4.5h4.5" />
    </>
  ),
  alert: (
    <>
      <path d="M12 4l9 16H3z" />
      <path d="M12 10v4.5M12 17.5v.1" />
    </>
  ),
  bell: (
    <>
      <path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" />
      <path d="M10 20.5a2 2 0 0 0 4 0" />
    </>
  ),
};

export function NoticeLanding() {
  const params = useSearchParams();
  const event = params.get('e') || '';
  const rawRef = (params.get('ref') || '').toUpperCase();
  const ref = /^TT-[A-Z0-9]{6}$/.test(rawRef) ? rawRef : '';
  const info = Object.hasOwn(NOTICES, event) ? NOTICES[event] : FALLBACK_NOTICE;

  const cta =
    info.cta === 'track'
      ? { href: '/track/', label: 'Track your request' }
      : { href: '/account/', label: 'Open My account' };

  return (
    <section className={`sec notice-page tone-${info.tone}`}>
      <div className="wrap">
        <div className="notice-card">
          <span className="notice-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              {ICONS[info.icon]}
            </svg>
          </span>
          <p className="eyebrow">{info.eyebrow}</p>
          <h1>{info.title}</h1>
          <p className="notice-text">{info.text}</p>

          {ref ? (
            <p className="notice-ref">
              Reference <b>{ref}</b>
            </p>
          ) : null}

          {info.steps.length ? (
            <>
              <h2 className="notice-sub">What happens next</h2>
              <ol className="notice-steps">
                {info.steps.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ol>
            </>
          ) : null}

          <div className="actions middle">
            <Link className="btn" href={cta.href}>
              {cta.label}
            </Link>
            {info.cta !== 'track' ? (
              <Link className="btn ghost" href="/track/">
                Track a request
              </Link>
            ) : null}
          </div>

          <p className="notice-help">
            Need help? Message us on{' '}
            <a
              href={SITE.wa(ref ? `Hi, I need help with ${ref}` : 'Hi, I need help with my booking')}
              target="_blank"
              rel="noopener"
            >
              WhatsApp
            </a>{' '}
            or call <a href={`tel:${SITE.phone.replace(/\s/g, '')}`}>{SITE.phone}</a>.
          </p>
        </div>
      </div>
    </section>
  );
}
