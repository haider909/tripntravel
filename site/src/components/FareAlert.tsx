'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { getCustomerSession } from '@/lib/auth';
import { flagField } from '@/lib/form';
import { formatPKR, formatWeekdayDate } from '@/lib/site';
import { newRef, request } from '@/lib/supabase';
import type { ValidatedTrip } from '@/lib/trip';

/** "Tell me if it gets cheaper": the request goes to the staff, who watch the fare and message back. */
export function FareAlert({ trip, price }: { trip: ValidatedTrip; price: number }) {
  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle');
  const [problem, setProblem] = useState('');
  // Fare alerts need an account; the flight list itself is open to everyone.
  const [signInHref, setSignInHref] = useState<string | null>(null);
  useEffect(() => {
    const check = () =>
      setSignInHref(
        getCustomerSession()
          ? null
          : `/account/?next=${encodeURIComponent(`${window.location.pathname}?${new URLSearchParams(window.location.search)}`)}`,
      );
    check();
    window.addEventListener('tt-auth', check);
    return () => window.removeEventListener('tt-auth', check);
  }, []);

  if (state === 'sent') {
    return (
      <p className="sent" role="status">
        Done. We will message you if this fare drops.
      </p>
    );
  }

  if (signInHref) {
    return (
      <p>
        <Link className="textlink mini" href={signInHref}>
          Too expensive? Sign in and we will tell you if it gets cheaper
        </Link>
      </p>
    );
  }

  if (!open) {
    return (
      <p>
        <button type="button" className="textlink mini" onClick={() => setOpen(true)}>
          Too expensive? Tell me if it gets cheaper
        </button>
      </p>
    );
  }

  return (
    <form
      className="fare-alert"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (phone.replace(/\D/g, '').length < 10) {
          flagField(e.currentTarget.elements.namedItem('alert_phone') as Element, 'At least 10 digits, like 0300 1234567.');
          return;
        }
        setState('sending');
        request('/rest/v1/quote_requests', {
          method: 'POST',
          prefer: 'return=minimal',
          body: {
            ref: newRef(),
            name: getCustomerSession()?.name || null,
            // Staff write to customers by email.
            email: getCustomerSession()?.email || null,
            service: 'Fare alert',
            phone,
            details: [
              // The first line is also shown to the customer in their email.
              `Fare alert: ${trip.from} → ${trip.to}, ${formatWeekdayDate(trip.depart)}${trip.back ? `, back ${formatWeekdayDate(trip.back)}` : ''}`,
              `Cheapest seen: ${formatPKR(price)}`,
              'Message this customer if the price drops.',
            ].join('\n'),
          },
        })
          .then(() => setState('sent'))
          .catch((err: Error) => {
            setProblem(/^Too many requests/.test(err.message) ? `Not sent. ${err.message}.` : 'Not sent. Check your connection and try again.');
            setState('failed');
          });
      }}
    >
      <label>
        Your mobile / WhatsApp
        <input
          name="alert_phone"
          type="tel"
          autoComplete="tel"
          maxLength={30}
          placeholder="03xx xxxxxxx"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
        />
      </label>
      <button type="submit" className="btn ghost" disabled={state === 'sending'}>
        {state === 'sending' ? 'Sending…' : 'Alert me'}
      </button>
      {state === 'failed' ? (
        <p className="error" role="alert">
          {problem}
        </p>
      ) : null}
    </form>
  );
}
