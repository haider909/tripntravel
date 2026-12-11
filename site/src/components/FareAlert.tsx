'use client';

import { useState } from 'react';
import { flagField } from '@/lib/form';
import { formatPKR, formatWeekdayDate } from '@/lib/site';
import { newRef, request } from '@/lib/supabase';
import type { ValidatedTrip } from '@/lib/trip';

/** "Tell me if it gets cheaper": the request goes to the staff, who watch the fare and message back. */
export function FareAlert({ trip, price }: { trip: ValidatedTrip; price: number }) {
  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle');

  if (state === 'sent') {
    return (
      <p className="sent" role="status">
        Done. We will message you if this fare drops.
      </p>
    );
  }

  if (!open) {
    return (
      <p>
        <button type="button" className="textlink" onClick={() => setOpen(true)}>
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
            name: 'Fare alert',
            service: 'Flight',
            phone,
            details: [
              'FARE ALERT: message this customer if the price drops',
              `${trip.from} → ${trip.to}, ${formatWeekdayDate(trip.depart)}${trip.back ? `, back ${formatWeekdayDate(trip.back)}` : ''}`,
              `Cheapest seen: ${formatPKR(price)}`,
            ].join('\n'),
          },
        })
          .then(() => setState('sent'))
          .catch(() => setState('failed'));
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
          Not sent. Check your connection and try again.
        </p>
      ) : null}
    </form>
  );
}
