'use client';

import React, { useEffect, useRef, useState } from 'react';
import { asCustomer, getCustomerSession } from '@/lib/auth';
import { checkCardPayment, payByCard, useCardPayment } from '@/lib/card-pay';
import { checkFile, downloadFile, uploadFile } from '@/lib/files';
import { formatPKR, IS_LOCAL_MODE, SITE } from '@/lib/site';
import { BookingTimeline } from './BookingTimeline';
import { ReviewForm } from './ReviewForm';
import { BookingReceipt } from './BookingReceipt';
import { FLIGHT_NOTICE_KINDS } from '@/lib/notices';
import { newRef, request } from '@/lib/supabase';

export interface CustomerBooking {
  id: string;
  ref: string;
  product_type: string;
  product_title: string;
  travel_date: string | null;
  amount: number;
  status: string;
  lead_name?: string;
  travellers?: number;
  payment_method?: string | null;
  phone?: string;
  details: { lines?: string[]; notice?: { kind: string; message: string; at: string }; ticket_link?: { url: string; page?: string; expires: string } } | null;
  created_at: string;
}

const REFUND_REASONS = [
  'Change of plans',
  'Duplicate payment',
  'Service not delivered',
  'Flight or trip cancelled',
  'Visa refused',
  'Other',
] as const;

const PAY_METHODS = ['Bank transfer', 'JazzCash', 'Easypaisa'] as const;

const refundKey = (ref: string) => `tt-refund:${ref}`;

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
  const [payMethod, setPayMethod] = useState<string>(PAY_METHODS[0]);
  const [copied, setCopied] = useState(false);
  const card = useCardPayment();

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

  // PayPro does not send the customer back or tell us, so a waiting booking is checked when it is shown.
  useEffect(() => {
    if (card.name !== 'PayPro' || booking.status !== 'pending_payment') return;
    void checkCardPayment(booking.id)
      .then((paid) => (paid ? onReload() : undefined))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for each booking, not on every reload
  }, [card.name, booking.id, booking.status]);

  const open = ['quote_requested', 'pending_payment'].includes(booking.status);
  const options = offer?.options || [];

  const canRefund = ['payment_review', 'confirmed'].includes(booking.status);
  const [refundOpen, setRefundOpen] = useState(false);
  const [refundRef, setRefundRef] = useState('');
  const [refundReason, setRefundReason] = useState<string>(REFUND_REASONS[0]);
  const [refundNote, setRefundNote] = useState('');
  const [refundError, setRefundError] = useState('');

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the saved refund reference is only readable in the browser, after hydration
    setRefundRef(localStorage.getItem(refundKey(booking.ref)) || '');
  }, [booking.ref]);

  const sendRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    setRefundError('');
    const note = refundNote.trim();
    if (refundReason === 'Other' && note.length < 5) {
      setRefundError('Tell us a little more about the reason.');
      return;
    }
    const phone = (booking.phone || '').trim();
    if (phone.replace(/\D/g, '').length < 10) {
      setRefundError('Add a mobile number to your profile first so we can reach you.');
      return;
    }
    setBusyKey('refund');
    const ref = newRef();
    try {
      await request('/rest/v1/quote_requests', {
        method: 'POST',
        prefer: 'return=minimal',
        body: {
          ref,
          name: booking.lead_name || null,
          email: getCustomerSession()?.email || null,
          service: 'Refund',
          phone,
          details: [
            `REFUND REQUEST for booking ${booking.ref}`,
            booking.product_title,
            booking.amount > 0 ? `Amount paid: ${formatPKR(booking.amount)}` : '',
            `Reason: ${refundReason}`,
            note ? `Details: ${note}` : '',
          ]
            .filter(Boolean)
            .join('\n'),
        },
      });
      localStorage.setItem(refundKey(booking.ref), ref);
      setRefundRef(ref);
      setRefundOpen(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      setRefundError(
        /^Too many requests/.test(msg)
          ? `Not sent. ${msg}.`
          : 'Not sent. Check your connection and try again, or call us.',
      );
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <article className="panel-card">
      <h3>{booking.product_title}</h3>
      <p>
        <span className={`badge st-${booking.status}`}>{BOOKING_STATUS_LABELS[booking.status] || booking.status}</span>
      </p>
      <BookingTimeline
        status={booking.status}
        hasTicket={Boolean(offer?.ticket_path)}
        isFlight={booking.product_type === 'flight'}
      />
      {booking.details?.notice ? (
        <div className="flight-notice" role="status">
          <b>{FLIGHT_NOTICE_KINDS.find((k) => k.value === booking.details?.notice?.kind)?.label || 'Update'}</b>
          <span className="pre">{booking.details.notice.message}</span>
          <small>{new Date(booking.details.notice.at).toLocaleString()}</small>
        </div>
      ) : null}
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
                  aria-label={`${chosen ? 'Chosen' : 'Choose'}: option ${i + 1}, ${formatPKR(opt.price)}`}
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
          <h4>Pay {formatPKR(booking.amount)}</h4>
          {card.enabled ? (
            <>
              <button
                type="button"
                className="btn"
                disabled={busyKey !== null}
                onClick={() => void runAction('card', () => payByCard(booking.id))}
              >
                {busyKey === 'card' ? 'Opening payment page…' : 'Pay by card'}
              </button>
              <p className="note">
                Debit or credit card, on {card.name}’s secure page.
                {card.name === 'PayPro' ? ' After paying, come back to My account.' : ''}
                {card.test ? ' Test mode: no real money is taken.' : ''}
              </p>
              <p>
                <b>Or pay by transfer</b>
              </p>
            </>
          ) : null}
          {offer?.payment_instructions ? (
            <>
              <p className="pre">{offer.payment_instructions}</p>
              <p>
                <button
                  type="button"
                  className="btn ghost"
                  onClick={() => {
                    void navigator.clipboard.writeText(offer.payment_instructions!).then(() => setCopied(true));
                  }}
                >
                  {copied ? 'Copied' : 'Copy payment details'}
                </button>
              </p>
            </>
          ) : (
            <>
              <p>Message us and we will send you the account to pay into.</p>
              <p>
                <a
                  className="btn ghost"
                  href={SITE.wa(
                    `Salam TripnTravel. Please send me the payment details for booking ${booking.ref} (${formatPKR(booking.amount)}).`,
                  )}
                  target="_blank"
                  rel="noopener"
                >
                  Get payment details on WhatsApp
                </a>
              </p>
            </>
          )}
          <label>
            How did you pay?
            <select value={payMethod} onChange={(e) => setPayMethod(e.target.value)}>
              {PAY_METHODS.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </label>
          {payMethod !== 'Bank transfer' ? (
            <p className="note">
              Send the money to our {payMethod} number, then upload a screenshot of the payment.
            </p>
          ) : null}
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
                  body: { p_booking: booking.id, p_path: path, p_method: payMethod },
                });
              })
            }
          >
            {busyKey === 'receipt' ? 'Sending…' : 'Send receipt'}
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
            disabled={busyKey !== null}
            onClick={async () => {
              setError('');
              setBusyKey('ticket');
              try {
                await asCustomer('/auth/v1/user');
                const token = getCustomerSession()?.token;
                if (!token) throw new Error('Please sign in again.');
                await downloadFile(token, offer.ticket_path!);
              } catch (e) {
                setError(e instanceof Error ? e.message : 'Something went wrong.');
              } finally {
                setBusyKey(null);
              }
            }}
          >
            {busyKey === 'ticket'
              ? 'Downloading…'
              : booking.product_type === 'flight'
                ? 'Download e-ticket'
                : 'Download your documents'}
          </button>
        </p>
      ) : null}

      {booking.status === 'confirmed' && booking.amount > 0 ? <BookingReceipt booking={booking} /> : null}

      {booking.status === 'confirmed' && !IS_LOCAL_MODE ? <ReviewForm bookingId={booking.id} /> : null}

      {canRefund ? (
        refundRef ? (
          <p className="note" role="status">
            Refund request sent. Reference <b>{refundRef}</b>. Our team will contact you. You can
            also check it under Track request.
          </p>
        ) : refundOpen ? (
          <form className="refund" onSubmit={(e) => void sendRefund(e)}>
            <h4>Request a refund</h4>
            <label>
              Reason
              <select value={refundReason} onChange={(e) => setRefundReason(e.target.value)}>
                {REFUND_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Details {refundReason === 'Other' ? '' : '(optional)'}
              <textarea
                rows={3}
                maxLength={500}
                value={refundNote}
                onChange={(e) => setRefundNote(e.target.value)}
              />
            </label>
            <p className="note">
              Refunds depend on the airline, hotel or visa rules and may include fees. We will
              confirm the amount before anything is returned to you.
            </p>
            <p className="error" role="alert">
              {refundError}
            </p>
            <div className="actions">
              <button
                type="button"
                className="btn ghost"
                onClick={() => {
                  setRefundOpen(false);
                  setRefundError('');
                }}
              >
                Cancel
              </button>
              <button type="submit" className="btn" disabled={busyKey !== null}>
                {busyKey === 'refund' ? 'Sending…' : 'Send refund request'}
              </button>
            </div>
          </form>
        ) : (
          <p>
            <button type="button" className="textlink" onClick={() => setRefundOpen(true)}>
              Request a refund
            </button>
          </p>
        )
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
