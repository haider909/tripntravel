'use client';

import React, { useEffect, useState } from 'react';
import { formatPKR } from '@/lib/site';
import type { PortalTools } from './types';

interface Pick {
  id: string;
  title: string;
  price: number;
  next_departure: string;
}

// The email goes out by itself every Monday. This only shows who gets it and what is in it.
export function NewsletterPanel({ tools }: { tools: PortalTools }) {
  const [subs, setSubs] = useState<number | null>(null);
  const [picks, setPicks] = useState<Pick[] | null>(null);

  useEffect(() => {
    let live = true;
    tools
      .db<number>('rpc/newsletter_stats', { method: 'POST', body: {} })
      .then((n) => live && setSubs(Number(n)))
      .catch(() => live && setSubs(null));
    tools
      .db<Pick[]>('rpc/newsletter_preview', { method: 'POST', body: {} })
      .then((rows) => live && setPicks(rows))
      .catch(() => live && setPicks(null));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once
  }, []);

  return (
    <details className="box newsletter-panel">
      <summary>
        Weekly email to subscribers
        {subs !== null ? ` (${subs} subscriber${subs === 1 ? '' : 's'})` : ''}
      </summary>
      <p className="note">
        Sent automatically every Monday at 11 am: your most booked packages first, then the ones
        leaving soonest.
      </p>
      {picks?.length ? (
        <>
          <p>
            <b>Next email:</b>
          </p>
          <ul>
            {picks.map((p) => (
              <li key={p.id}>
                {p.title} · departs{' '}
                {new Date(p.next_departure).toLocaleDateString('en-GB', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                  timeZone: 'UTC',
                })}{' '}
                · from {formatPKR(p.price)}
              </li>
            ))}
          </ul>
        </>
      ) : picks ? (
        <p className="note">No package has a coming departure date, so nothing will be sent.</p>
      ) : null}
    </details>
  );
}
