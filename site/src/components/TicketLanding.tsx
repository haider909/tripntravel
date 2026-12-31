'use client';

import React from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { IS_LOCAL_MODE, SITE } from '@/lib/site';
import { isPicture, MAX_TICKET_FILES } from '@/lib/tickets';

// Only our own private storage may be linked from here, so this page cannot be used to point
// customers at someone else's file.
function ownSignedUrl(raw: string | null): string {
  if (!raw) return '';
  try {
    const u = new URL(raw);
    const ok = IS_LOCAL_MODE
      ? u.origin === window.location.origin && u.pathname.startsWith('/api/local/storage/v1/object/sign/documents/')
      : u.origin === new URL(SITE.supabaseUrl).origin && u.pathname.startsWith('/storage/v1/object/sign/documents/');
    return ok ? u.toString() : '';
  } catch {
    return '';
  }
}

export function TicketLanding() {
  const params = useSearchParams();
  const rawRef = (params.get('ref') || '').toUpperCase();
  const ref = /^TT-[A-Z0-9]{6}$/.test(rawRef) ? rawRef : '';
  const files = params.getAll('p').map(ownSignedUrl).filter(Boolean).slice(0, MAX_TICKET_FILES);
  // Hotel vouchers, visas and other papers, instead of a flight ticket.
  const docs = params.get('docs') === '1';
  const several = files.length > 1;
  const word = docs ? 'document' : 'ticket';
  const images = params.getAll('i').map(ownSignedUrl).filter(Boolean);
  // Our own ticket comes with pictures of its pages; an original that is a picture is shown as it is.
  const pictures = [...images, ...files.filter((file) => isPicture(new URL(file).pathname))];

  if (!files.length) {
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
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
          </span>
          <p className="eyebrow">Booking confirmed</p>
          <h1>{docs ? 'Your documents are ready' : several ? 'Your tickets are ready' : 'Your e-ticket is ready'}</h1>
          {ref ? (
            <p className="notice-ref">
              Reference <b>{ref}</b>
            </p>
          ) : null}

          <div className="actions middle no-print">
            {files.map((file, i) => (
              <a key={file} className="btn" href={file} target="_blank" rel="noopener">
                Open {word}{several ? ` ${i + 1}` : ''}{isPicture(new URL(file).pathname) ? '' : ' (PDF)'}
              </a>
            ))}
            {pictures.length ? (
              <button type="button" className="btn ghost" onClick={() => window.print()}>
                Print
              </button>
            ) : null}
          </div>

          {pictures.length ? (
            pictures.map((image, i) => (
              <a key={image} className="ticket-view" href={image} target="_blank" rel="noopener">
                <img src={image} alt={pictures.length > 1 ? `Your ${word} ${ref}, picture ${i + 1}` : `Your ${word} ${ref}`} />
              </a>
            ))
          ) : (
            <p className="notice-text">Use the {several ? 'buttons' : 'button'} above to open, save or print your {word}{several ? 's' : ''}.</p>
          )}

          <ol className="notice-steps no-print">
            <li>Check the names and {docs ? 'dates' : 'flight times'} once more.</li>
            <li>Carry your original passport or CNIC and show it with {docs || several ? `these ${word}s` : 'this ticket'}.</li>
            <li>This link works for 7 days. You can always download everything again in My account.</li>
          </ol>

          <p className="notice-help no-print">
            Need help? Message us on{' '}
            <a href={SITE.wa(ref ? `Hi, I need help with my ticket ${ref}` : 'Hi, I need help with my ticket')} target="_blank" rel="noopener">
              WhatsApp
            </a>{' '}
            or call <a href={`tel:+${SITE.callDigits}`}>{SITE.callPhone}</a>.
          </p>
        </div>
      </div>
    </section>
  );
}
