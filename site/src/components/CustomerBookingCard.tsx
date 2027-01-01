'use client';

import React, { useEffect, useRef, useState } from 'react';
import { asCustomer, getCustomerSession } from '@/lib/auth';
import { checkFile, downloadFile, uploadFile } from '@/lib/files';
import { formatDay, formatDayTime, formatPKR, IS_LOCAL_MODE, SITE } from '@/lib/site';
import { BookingTimeline } from './BookingTimeline';
import { ReviewForm } from './ReviewForm';
import { BookingReceipt } from './BookingReceipt';
import { FLIGHT_NOTICE_KINDS } from '@/lib/notices';
import { newRef, request } from '@/lib/supabase';
import { accountIn, PAY_METHODS, payMethodsIn } from '@/lib/pay-details';
import { needsTicket, ticketPaths } from '@/lib/tickets';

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
  payment_ref?: string | null;
  /** Why the last receipt could not be accepted. */
  payment_problem?: string | null;
  receipt_path?: string | null;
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


const refundKey = (ref: string) => `tt-refund:${ref}`;

export interface BookingOffer {
  booking_id: string;
  options: Array<{ text: string; price: number }> | null;
  payment_instructions: string | null;
  chosen: number | null;
  ticket_path: string | null;
  ticket_files?: string[] | null;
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
  // Only the ways to pay we gave details for, so nobody looks for a JazzCash number that is not there.
  const payText = offer?.payment_instructions || '';
  const payMethods = payMethodsIn(payText, PAY_METHODS);
  const accountNumber = accountIn(payText);
  const [pickedMethod, setPayMethod] = useState('');
  const payMethod = payMethods.includes(pickedMethod) ? pickedMethod : payMethods[0];
  // The receipt that was chosen, shown before it is sent, so a wrong picture is noticed in time.
  const [proof, setProof] = useState<{ name: string; url: string } | null>(null);
  const [bankNumber, setBankNumber] = useState('');
  useEffect(() => () => {
    if (proof?.url) URL.revokeObjectURL(proof.url);
  }, [proof]);
  const [copied, setCopied] = useState('');
  const copy = (text: string) => void navigator.clipboard.writeText(text).then(() => setCopied(text), () => {});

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

  /** One of the customer's own files. */
  const download = async (key: string, path: string) => {
    setError('');
    setBusyKey(key);
    try {
      await asCustomer('/auth/v1/user');
      const token = getCustomerSession()?.token;
      if (!token) throw new Error('Please sign in again.');
      await downloadFile(token, path);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      setBusyKey(null);
    }
  };

  const open = ['quote_requested', 'pending_payment'].includes(booking.status);
  const options = offer?.options || [];

  const canRefund = ['payment_review', 'confirmed'].includes(booking.status);
  const [refundOpen, setRefundOpen] = useState(false);
  const [refundRef, setRefundRef] = useState('');
  const [refundReason, setRefundReason] = useState<string>(REFUND_REASONS[0]);
  const [refundNote, setRefundNote] = useState('');
  const [refundError, setRefundError] = useState('');

  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- the saved refund reference is only readable in the browser, after hydration
      setRefundRef(localStorage.getItem(refundKey(booking.ref)) || '');
    } catch {
      // Storage can be blocked, and then there is nothing saved.
    }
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
      try {
        localStorage.setItem(refundKey(booking.ref), ref);
      } catch {
        // The request was sent; only the reminder on this browser is not kept.
      }
      setRefundRef(ref);
      setRefundOpen(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      setRefundError(
        /^(Too many requests|Please press send again)/.test(msg)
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
        isFlight={needsTicket(booking.product_type, booking.product_title)}
      />
      {booking.details?.notice ? (
        <div className="flight-notice" role="status">
          <b>{FLIGHT_NOTICE_KINDS.find((k) => k.value === booking.details?.notice?.kind)?.label || 'Update'}</b>
          <span className="pre">{booking.details.notice.message}</span>
          <small>{formatDayTime(booking.details.notice.at)}</small>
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
          {booking.payment_problem ? (
            <div className="flight-notice" role="status">
              <b>We could not confirm your payment</b>
              <span className="pre">{booking.payment_problem}</span>
              <small>If you have already paid, do not pay the full amount again. Send a new receipt below, or message us.</small>
            </div>
          ) : (
            <p className="note">
              Our staff will contact you soon.{payText ? ' You can also pay now with the details below.' : ''}
            </p>
          )}
          <ol className="pay-steps">
          <li>
          <b>Send the money</b>
          {payText ? (
            <>
              <dl className="pay-box">
                {payText.split('\n').filter((l) => l.trim()).map((line, i) => {
                  const [, label, value] = /^([^:]{1,40}):\s*(.+)$/.exec(line) || [];
                  return (
                    <div key={i}>
                      {label ? <dt>{label}</dt> : null}
                      <dd className="notranslate" translate="no">{value || line}</dd>
                    </div>
                  );
                })}
                <div>
                  <dt>Amount</dt>
                  <dd>{formatPKR(booking.amount)}</dd>
                </div>
                <div>
                  <dt>Write in the transfer note</dt>
                  <dd className="notranslate" translate="no">{booking.ref}</dd>
                </div>
              </dl>
              <p className="note">Pay only into the account shown here. If anyone sends you another account, call us first.</p>
              <p className="pay-copy">
                {accountNumber ? (
                  <button type="button" className="btn ghost" onClick={() => copy(accountNumber)}>
                    {copied === accountNumber ? 'Copied' : 'Copy account number'}
                  </button>
                ) : null}
                <button type="button" className="btn ghost" onClick={() => copy(payText)}>
                  {copied === payText ? 'Copied' : 'Copy all details'}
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
          </li>
          <li>
          <b>Upload the receipt</b>
          {payMethods.length > 1 ? (
          <label>
            How did you pay?
            <select value={payMethod} onChange={(e) => setPayMethod(e.target.value)}>
              {payMethods.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </label>
          ) : null}
          <label>
            Screenshot, photo or PDF of the payment (up to 5 MB)
            <input
              ref={fileRef}
              type="file"
              accept=".pdf,image/jpeg,image/png,image/webp"
              onChange={(e) => {
                const file = e.target.files?.[0];
                setError('');
                setProof(file ? { name: file.name, url: file.type.startsWith('image/') ? URL.createObjectURL(file) : '' } : null);
              }}
            />
          </label>
          {proof?.url ? (
            <img className="pay-proof" src={proof.url} alt={`Your receipt: ${proof.name}`} />
          ) : null}
          {IS_LOCAL_MODE ? (
            <label>
              Transaction number (optional, helps us find it faster)
              <input
                type="text"
                maxLength={60}
                autoComplete="off"
                value={bankNumber}
                onChange={(e) => setBankNumber(e.target.value)}
              />
            </label>
          ) : null}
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
                  body: { p_booking: booking.id, p_path: path, p_method: payMethod, ...(IS_LOCAL_MODE ? { p_ref: bankNumber } : {}) },
                });
                // If this one is refused, the form starts empty again.
                setProof(null);
                setBankNumber('');
              })
            }
          >
            {busyKey === 'receipt' ? 'Sending…' : 'Send receipt'}
          </button>
          </li>
          </ol>
        </div>
      ) : null}

      {booking.status === 'payment_review' ? (
        <p>We have your receipt{booking.payment_ref ? ` (transaction ${booking.payment_ref})` : ''} and will email you once the payment is checked.</p>
      ) : null}

      {booking.receipt_path && ['payment_review', 'confirmed'].includes(booking.status) ? (
        <p>
          <button
            type="button"
            className="textlink mini"
            disabled={busyKey !== null}
            onClick={() => void download('sent-receipt', booking.receipt_path!)}
          >
            {busyKey === 'sent-receipt' ? 'Downloading…' : 'Open the receipt you sent'}
          </button>
        </p>
      ) : null}

      {booking.status === 'confirmed' && offer?.ticket_path ? (
        <div className="actions">
          {ticketPaths(offer).map((path, i, all) => {
            const flight = needsTicket(booking.product_type, booking.product_title);
            const number = all.length > 1 ? ` ${i + 1}` : '';
            return (
              <button
                key={path}
                type="button"
                className="btn"
                disabled={busyKey !== null}
                onClick={() => void download(path, path)}
              >
                {busyKey === path ? 'Downloading…' : flight ? (number ? `Download ticket${number}` : 'Download e-ticket') : number ? `Download document${number}` : 'Download your documents'}
              </button>
            );
          })}
        </div>
      ) : null}

      {booking.status === 'confirmed' && booking.amount > 0 ? <BookingReceipt booking={booking} /> : null}

      {booking.status === 'confirmed' ? <ReviewForm bookingId={booking.id} /> : null}

      {canRefund ? (
        refundRef ? (
          <p className="note" role="status">
            Refund request sent. Reference <b>{refundRef}</b>. Our team will contact you. You can
            also check it under Track booking.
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
            <button type="button" className="textlink mini" onClick={() => setRefundOpen(true)}>
              Request a refund
            </button>
          </p>
        )
      ) : null}

      <p className="error" role="alert">
        {error}
      </p>
      <p className="note">
        Reference {booking.ref} · sent {formatDay(booking.created_at)}
      </p>
    </article>
  );
}
