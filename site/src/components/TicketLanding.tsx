'use client';

import React from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { SITE } from '@/lib/site';

// Only our own private storage may be linked from here, so this page cannot be used to point
// customers at someone else's file.
function ownSignedUrl(raw: string | null): string {
  if (!raw) return '';
  try {
    const u = new URL(raw);
    const ok =
      u.origin === new URL(SITE.supabaseUrl).origin &&
      u.pathname.startsWith('/storage/v1/object/sign/documents/');
    return ok ? u.toString() : '';
  } catch {
    return '';
  }
}

export function TicketLanding() {
  const params = useSearchParams();
  const rawRef = (params.get('ref') || '').toUpperCase();
  const ref = /^TT-[A-Z0-9]{6}$/.test(rawRef) ? rawRef : '';
  const pdf = ownSignedUrl(params.get('p'));
  const image = ownSignedUrl(params.get('i'));

  if (!pdf) {
    return (
      <section className="sec notice-page tone-alert">
        <div className="wrap">
          <div className="notice-card">
            <p className="eyebrow">E-ticket</p>
            <h1>This ticket link is not valid</h1>
            <p className="notice-text">
              The link may have expired (they work for 7 days) or been copied incompletely. Your
              ticket is always available after you sign in.
            </p>
            <div className="actions middle">
              <Link className="btn" href="/account/">
                Open My account
              </Link>
            </div>
            <p className="notice-help">
              Need help? Message us on{' '}
              <a href={SITE.wa('Hi, I need my e-ticket')} target="_blank" rel="noopener">
                WhatsApp
              </a>
              .
            </p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="sec notice-page tone-good ticket-page">
      <div className="wrap">
        <div className="notice-card ticket-card">
          <span className="notice-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 3L3 10.5l6.5 2.5L12 20l2.5-6.5L21 3zM9.5 13L21 3" />
            </svg>
          </span>
          <p className="eyebrow">Booking confirmed</p>
          <h1>Your e-ticket is ready</h1>
          {ref ? (
            <p className="notice-ref">
              Reference <b>{ref}</b>
            </p>
          ) : null}

          <div className="actions middle no-print">
            <a className="btn" href={pdf} target="_blank" rel="noopener">
              Download PDF
            </a>
            <button type="button" className="btn ghost" onClick={() => window.print()}>
              Print
            </button>
          </div>

          {image ? (
            <a className="ticket-view" href={image} target="_blank" rel="noopener">
              <img src={image} alt={`E-ticket ${ref}`} />
            </a>
          ) : (
            <p className="notice-text">Use the button above to open your ticket.</p>
          )}

          <ol className="notice-steps no-print">
            <li>Check the names and flight times once more.</li>
            <li>Carry your original passport or CNIC and show it with this ticket.</li>
            <li>This link works for 7 days. You can always download it again in My account.</li>
          </ol>

          <p className="notice-help no-print">
            Need help? Message us on{' '}
            <a href={SITE.wa(ref ? `Hi, I need help with my ticket ${ref}` : 'Hi, I need help with my ticket')} target="_blank" rel="noopener">
              WhatsApp
            </a>{' '}
            or call <a href={`tel:${SITE.phone.replace(/\s/g, '')}`}>{SITE.phone}</a>.
          </p>
        </div>
      </div>
    </section>
  );
}
