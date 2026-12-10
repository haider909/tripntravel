'use client';

import { useSearchParams } from 'next/navigation';

const NOTES: Record<string, string> = {
  done: 'Card payment received. We will confirm your booking after checking your seats.',
  pending: 'We have not received your card payment yet. If money left your account, do not pay again; contact us.',
  cancelled: 'Card payment was cancelled. Nothing was charged.',
};

/** What happened, after coming back from the card payment page. */
export function PaymentNote() {
  const note = NOTES[useSearchParams().get('payment') || ''];
  return note ? (
    <div className="wrap">
      <p className="payment-note" role="status">
        {note}
      </p>
    </div>
  ) : null;
}
