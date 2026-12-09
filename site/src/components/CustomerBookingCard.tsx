'use client';

import React, { useRef, useState } from 'react';
import { asCustomer, getCustomerSession } from '@/lib/auth';
import { checkFile, downloadFile, uploadFile } from '@/lib/files';
import { formatPKR } from '@/lib/site';

export interface CustomerBooking {
  id: string;
  ref: string;
  product_type: string;
  product_title: string;
  travel_date: string | null;
  amount: number;
  status: string;
  details: { lines?: string[] } | null;
  created_at: string;
}

export interface BookingOffer {
  booking_id: string;
  options: Array<{ text: string; price: number }> | null;
  payment_instructions: string | null;
  chosen: number | null;
  ticket_path: string | null;
}

const BOOKING_STATUS_LABELS: Record<string, string> = {
  quote_requested: 'Waiting for our price',
  pending_payment: 'Waiting for your payment',
  payment_review: 'Checking your payment',
  confirmed: 'Confirmed',
  cancelled: 'Cancelled',
};

export function CustomerBookingCard({
  booking,
  offer,
  onReload,
}: {
  booking: CustomerBooking;
  offer?: BookingOffer;
  onReload: () => Promise<void>;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState('');

  const runAction = async (key: string, action: () => Promise<void>) => {
    setError('');
    setBusyKey(key);
    try {
      await action();
      await onReload();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      setBusyKey(null);
    }
  };

  const open = ['quote_requested', 'pending_payment'].includes(booking.status);
  const options = offer?.options || [];

  return (
    <article className="panel-card">
      <h3>{booking.product_title}</h3>
      <p>
        <span className="badge">{BOOKING_STATUS_LABELS[booking.status] || booking.status}</span>
      </p>
      <p className="pre">{(booking.details?.lines || []).join('\n')}</p>

      {booking.amount > 0 && booking.status !== 'pending_payment' ? (
        <p>
          <b>Price: {formatPKR(booking.amount)}</b>
        </p>
      ) : null}

      {open && options.length > 0 ? (
        <div className="offers">
          <h4>{booking.product_type === 'flight' ? 'Choose your flight' : 'Confirm your price'}</h4>
          {options.map((opt, i) => {
            const chosen = booking.status === 'pending_payment' && offer?.chosen === i;
            const key = `opt-${i}`;
            return (
              <div key={i} className={chosen ? 'offer on' : 'offer'}>
                <span className="pre">{opt.text}</span>
                <b>{formatPKR(opt.price)}</b>
                <button
                  type="button"
                  className={chosen ? 'btn' : 'btn ghost'}
                  disabled={chosen || busyKey !== null}
                  onClick={() =>
                    void runAction(key, () =>
                      asCustomer('/rest/v1/rpc/choose_option', {
                        method: 'POST',
                        body: { p_booking: booking.id, p_index: i },
                      }).then(() => undefined),
                    )
                  }
                >
                  {chosen ? 'Chosen' : 'Choose'}
                </button>
              </div>
            );
          })}
        </div>
      ) : null}

      {booking.status === 'pending_payment' && booking.amount > 0 ? (
        <div className="pay">
          <h4>Pay {formatPKR(booking.amount)} by bank transfer</h4>
          <p className="pre">
            {offer?.payment_instructions || 'Contact us for our bank details.'}
          </p>
          <label>
            Upload your payment receipt (PDF or photo, up to 5 MB)
            <input
              ref={fileRef}
              type="file"
              accept=".pdf,image/jpeg,image/png,image/webp"
            />
          </label>
          <button
            type="button"
            className="btn"
            disabled={busyKey !== null}
            onClick={() =>
              void runAction('receipt', async () => {
                const chosenFile = fileRef.current?.files?.[0];
                const ext = checkFile(chosenFile);
                const user = await asCustomer<{ id: string }>('/auth/v1/user');
                const token = getCustomerSession()?.token;
                if (!token) throw new Error('Please sign in again.');
                const path = `${user.id}/receipts/${booking.ref}-${Date.now()}.${ext}`;
                await uploadFile(token, path, chosenFile!);
                await asCustomer('/rest/v1/rpc/submit_receipt', {
                  method: 'POST',
                  body: { p_booking: booking.id, p_path: path, p_method: 'Bank transfer' },
                });
              })
            }
          >
            Send receipt
          </button>
        </div>
      ) : null}

      {booking.status === 'payment_review' ? (
        <p>We have your receipt and will confirm once the payment is checked.</p>
      ) : null}

      {booking.status === 'confirmed' && offer?.ticket_path ? (
        <p>
          <button
            type="button"
            className="btn"
            onClick={async () => {
              setError('');
              try {
                await asCustomer('/auth/v1/user');
                const token = getCustomerSession()?.token;
                if (!token) throw new Error('Please sign in again.');
                await downloadFile(token, offer.ticket_path!);
              } catch (e) {
                setError(e instanceof Error ? e.message : 'Something went wrong.');
              }
            }}
          >
            {booking.product_type === 'flight'
              ? 'Download e-ticket'
              : 'Download your documents'}
          </button>
        </p>
      ) : null}

      <p className="error" role="alert">
        {error}
      </p>
      <p className="note">
        Reference {booking.ref} · sent {new Date(booking.created_at).toLocaleDateString()}
      </p>
    </article>
  );
}
