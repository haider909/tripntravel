'use client';

import React, { useEffect, useRef, useState } from 'react';
import { checkCardPayment, useCardPayment } from '@/lib/card-pay';
import { checkFile, downloadFile, signedFileUrl, uploadFile } from '@/lib/files';
import { chosenFlight } from '@/lib/flights';
import { FLIGHT_NOTICE_KINDS } from '@/lib/notices';
import { SITE } from '@/lib/site';
import { amountOf, withCommas } from '@/lib/supabase';
import { ETicketBuilder } from './ETicketBuilder';
import { MoneyInput } from './MoneyInput';
import { BookingReceipt } from '../BookingReceipt';
import { AirlineLogo } from '../AirlineLogo';
import { PayLogo } from './PayLogo';
import { PaymentCheck } from './PaymentCheck';
import type { PortalTools, StaffBookingOffer, StaffBookingRow } from './types';

const STATUSES = [
  'quote_requested',
  'pending_payment',
  'payment_review',
  'confirmed',
  'cancelled',
] as const;

const words = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, ' ');
const pkr = (n: number) => 'PKR ' + Math.round(n).toLocaleString('en-PK');

interface Activity {
  created_at: string;
  actor: string | null;
  action: string;
}

/** Who did what on this booking. Read only when opened, and again each time it is opened. */
function BookingHistory({ bookingRef, tools }: { bookingRef: string; tools: PortalTools }) {
  const [rows, setRows] = useState<Activity[] | 'failed' | null>(null);
  return (
    <details
      className="history"
      onToggle={(e) => {
        if (!e.currentTarget.open) return;
        tools
          .db<Activity[]>(
            `staff_activity?select=created_at,actor,action&ref=eq.${encodeURIComponent(bookingRef)}&order=created_at.desc&limit=30`,
          )
          .then(setRows)
          .catch(() => setRows('failed'));
      }}
    >
      <summary>History</summary>
      {rows === null ? (
        <p className="note">Loading…</p>
      ) : rows === 'failed' ? (
        <p className="note">The history could not be loaded. Close this and open it again.</p>
      ) : rows.length === 0 ? (
        <p className="note">No staff changes yet.</p>
      ) : (
        <ul>
          {rows.map((r) => (
            <li key={`${r.created_at} ${r.action}`}>
              {r.action.replace(/_/g, ' ')}
              <small>
                {new Date(r.created_at).toLocaleString()}
                {r.actor ? ` · ${r.actor}` : ''}
              </small>
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}

/** A Pakistani mobile as WhatsApp wants it: "0300 1234567" or "300 1234567" → "923001234567". */
const waNumber = (phone: string) =>
  phone.replace(/\D/g, '').replace(/^00/, '').replace(/^0/, '92').replace(/^(3\d{9})$/, '92$1');

// When each booking was last asked about, so typing in the search box does not ask again and again.
const lastChecked = new Map<string, number>();

export function StaffBookingCard({
  booking,
  offer,
  offersReady,
  lastInstructions,
  onMakeReceipt,
  tools,
}: {
  booking: StaffBookingRow;
  offer: StaffBookingOffer | null;
  offersReady: boolean;
  lastInstructions: string;
  /** Opens the Receipts tab with this booking filled in. */
  onMakeReceipt: (booking: StaffBookingRow) => void;
  tools: PortalTools;
}) {
  const [status, setStatus] = useState(booking.status);
  const [priceStr, setPriceStr] = useState(withCommas(booking.amount));
  // When the saved booking changes (a ticket was published, the customer picked an option),
  // show the new status and price so Save cannot write the old ones back.
  const [savedFrom, setSavedFrom] = useState({ status: booking.status, amount: booking.amount });
  if (savedFrom.status !== booking.status || savedFrom.amount !== booking.amount) {
    setSavedFrom({ status: booking.status, amount: booking.amount });
    setStatus(booking.status);
    setPriceStr(withCommas(booking.amount));
  }
  const [optionRows, setOptionRows] = useState(() =>
    [0, 1, 2].map((i) => ({
      text: offer?.options?.[i]?.text || '',
      price: withCommas(offer?.options?.[i]?.price || ''),
    })),
  );
  const [instructions, setInstructions] = useState(
    offer?.payment_instructions || lastInstructions,
  );
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [noticeKind, setNoticeKind] = useState<string>(FLIGHT_NOTICE_KINDS[0].value);
  const [noticeText, setNoticeText] = useState('');
  const ticketFileRef = useRef<HTMLInputElement>(null);

  // PayPro does not tell the site when someone pays, so ask when the booking is shown.
  const card = useCardPayment();
  const askPayPro = card.enabled && card.name === 'PayPro' && booking.status === 'pending_payment' && booking.amount > 0;

  /** True when the payment had gone through; the list is then read again. */
  const checkPaid = async () => {
    lastChecked.set(booking.id, Date.now());
    if (!(await checkCardPayment(booking.id, await tools.token()))) return false;
    tools.saved(`Card payment received for ${booking.ref}. Check it and confirm.`);
    await tools.redraw();
    return true;
  };
  const checkRef = useRef(checkPaid);
  useEffect(() => {
    checkRef.current = checkPaid;
  });
  useEffect(() => {
    if (!askPayPro || Date.now() - (lastChecked.get(booking.id) || 0) < 5 * 60 * 1000) return;
    // A failed check stays quiet here; the button shows the reason.
    void checkRef.current().catch(() => {});
  }, [askPayPro, booking.id]);

  const saveOffer = async (fields: Record<string, unknown>) => {
    const rows = await tools.db<StaffBookingOffer[]>('booking_offers?on_conflict=booking_id', {
      method: 'POST',
      prefer: 'resolution=merge-duplicates,return=representation',
      body: { booking_id: booking.id, ...fields, updated_at: new Date().toISOString() },
    });
    if (!rows.length) throw new Error('Nothing was saved. You may not have permission.');
  };

  const updateBooking = (fields: Record<string, unknown>) =>
    tools.change(`bookings?id=eq.${booking.id}`, 'PATCH', fields);

  // Details can change while this card is open (a card payment adds a line), so read them again
  // before saving.
  const latestDetails = async () => {
    const rows = await tools.db<Array<{ details: Record<string, unknown> | null }>>(
      `bookings?select=details&id=eq.${booking.id}`,
    );
    return rows[0]?.details || {};
  };

  // Stores the ticket, makes a 7 day download link for the email, and confirms the booking.
  const publishTicket = async (file: Blob, ext: string, image?: Blob) => {
    const path = `${booking.user_id}/tickets/${booking.ref}-${Date.now()}.${ext}`;
    await uploadFile(await tools.token(), path, file);
    await saveOffer({ ticket_path: path });
    const link = await signedFileUrl(await tools.token(), path);
    // A picture of the ticket for the landing page (only when staff made the ticket here).
    let imageLink = '';
    if (image && link) {
      const imagePath = `${booking.user_id}/tickets/${booking.ref}-${Date.now()}-view.jpg`;
      await uploadFile(await tools.token(), imagePath, image);
      imageLink = await signedFileUrl(await tools.token(), imagePath);
    }
    const page = link
      ? `${SITE.url}/ticket/?ref=${encodeURIComponent(booking.ref)}&p=${encodeURIComponent(link)}${imageLink ? `&i=${encodeURIComponent(imageLink)}` : ''}`
      : '';
    const details = await latestDetails();
    await updateBooking({
      status: 'confirmed',
      ...(link
        ? {
            details: {
              ...details,
              ticket_link: {
                url: link,
                ...(page ? { page } : {}),
                expires: new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString(),
              },
            },
          }
        : {}),
    });
    await tools.log('e-ticket uploaded', booking.ref);
    await tools.finishTasks(booking.ref, 'confirmed');
    await tools.redraw();
  };

  const runBtn = (key: string, fn: () => Promise<void>) =>
    void tools.run(async () => {
      setBusyAction(key);
      try {
        await fn();
      } finally {
        setBusyAction(null);
      }
    });

  const setPaymentStatus = async (next: 'confirmed' | 'pending_payment') => {
    await updateBooking({ status: next });
    await tools.log(`booking status: ${next}`, booking.ref);
    await tools.finishTasks(booking.ref, next);
    await tools.redraw();
  };

  const flight = chosenFlight(booking.details?.lines || []);
  const payMessage = [
    `Salam ${booking.lead_name}. TripnTravel here, about booking ${booking.ref}: ${booking.product_title}.`,
    `Amount to pay: ${pkr(booking.amount)}`,
    instructions.trim(),
    'After paying, upload your receipt under My account on our website, or send it here.',
  ].join('\n\n');

  // A ready-written update for the other stages (waiting for payment has its own button above).
  const updateText: Record<string, string> = {
    quote_requested: 'We have your request and are checking prices. We will send them shortly.',
    payment_review: 'We have received your payment receipt and are checking it.',
    confirmed: 'Your booking is confirmed. Your documents are under My account on our website.',
    cancelled: 'Your booking has been cancelled. Message us if you have any questions.',
  };
  const update = updateText[booking.status]
    ? `Salam ${booking.lead_name}. TripnTravel here, about booking ${booking.ref}: ${booking.product_title}.\n\n${updateText[booking.status]}`
    : '';

  const total = amountOf(priceStr);
  const people = Math.max(1, booking.travellers);
  const perPersonText =
    `Total ${pkr(total)}` +
    (people > 1 ? ` · ${pkr(total / people)} per traveller (${people})` : '');

  return (
    <article className="box">
      <h3>
        {booking.ref} · {booking.product_title}
      </h3>
      <p>
        {booking.lead_name} · {booking.phone} · {booking.travellers} traveller(s)
      </p>
      {flight ? (
        <div className="staff-flight">
          <AirlineLogo flightNumbers={flight.flightNumbers} />
          <span>
            <b>
              {flight.departs} → {flight.arrives}
            </b>
            <small>
              {flight.airline} {flight.flightNumbers} · {flight.stops}
            </small>
          </span>
          <span>
            <b>{flight.price}</b>
            <small>online price when chosen</small>
          </span>
        </div>
      ) : null}
      <p className="pre">
        {booking.details?.lines ? booking.details.lines.join('\n') : booking.travel_date || ''}
      </p>
      <p className="note">Received {new Date(booking.created_at).toLocaleString()}</p>
      <BookingHistory bookingRef={booking.ref} tools={tools} />

      {booking.status === 'confirmed' && booking.amount > 0 ? <BookingReceipt booking={booking} /> : null}

      {booking.payment_method ? (
        <p className="pay-label">
          <PayLogo method={booking.payment_method} />
          Paid by {booking.payment_method}
        </p>
      ) : null}

      {booking.status === 'pending_payment' && booking.amount > 0 ? (
        instructions.trim() ? (
          <p>
            <a
              className="btn ghost"
              href={`https://wa.me/${waNumber(booking.phone)}?text=${encodeURIComponent(payMessage)}`}
              target="_blank"
              rel="noopener"
            >
              Send payment details on WhatsApp
            </a>
          </p>
        ) : (
          <p className="note">Add your payment details at the top of this tab to send them on WhatsApp.</p>
        )
      ) : null}

      {askPayPro ? (
        <p>
          <button
            type="button"
            className="btn ghost"
            disabled={busyAction !== null}
            onClick={() =>
              runBtn('card', async () => {
                if (!(await checkPaid())) tools.saved(`No card payment yet for ${booking.ref}.`);
              })
            }
          >
            {busyAction === 'card' ? 'Please wait…' : 'Check card payment'}
          </button>
        </p>
      ) : null}

      {update ? (
        <p>
          <a
            className="btn ghost"
            href={`https://wa.me/${waNumber(booking.phone)}?text=${encodeURIComponent(update)}`}
            target="_blank"
            rel="noopener"
          >
            Send update on WhatsApp
          </a>
        </p>
      ) : null}

      {booking.status !== 'cancelled' ? (
        <p>
          <button type="button" className="btn ghost" onClick={() => onMakeReceipt(booking)}>
            Make receipt
          </button>
        </p>
      ) : null}

      {booking.status === 'payment_review' ? (
        <PaymentCheck
          booking={booking}
          tools={tools}
          busy={busyAction !== null}
          askAgainLink={`https://wa.me/${waNumber(booking.phone)}?text=${encodeURIComponent(
            `Salam ${booking.lead_name}. TripnTravel here, about booking ${booking.ref}: ${booking.product_title}.\n\nWe have not received the payment of ${pkr(booking.amount)} yet. Please check it${booking.receipt_path ? ' and send the receipt again' : ''}.`,
          )}`}
          onConfirm={() => runBtn('confirm-payment', () => setPaymentStatus('confirmed'))}
          onAskAgain={() => runBtn('ask-again', () => setPaymentStatus('pending_payment'))}
        />
      ) : null}

      {booking.receipt_path && booking.status !== 'payment_review' ? (
        <p>
          <button
            type="button"
            className="btn ghost"
            disabled={busyAction !== null}
            onClick={() =>
              runBtn('receipt', async () => {
                await downloadFile(await tools.token(), booking.receipt_path!);
              })
            }
          >
            {busyAction === 'receipt' ? 'Please wait…' : 'Download payment receipt'}
          </button>
        </p>
      ) : null}

      {offersReady && ['quote_requested', 'pending_payment'].includes(booking.status) ? (
        <details className="staff-offer" open={!offer}>
          <summary>
            {offer
              ? `${booking.product_type === 'flight' ? 'Flight options' : 'Price'} sent${
                  offer.chosen === null ? '' : ` · customer chose option ${offer.chosen + 1}`
                }`
              : booking.product_type === 'flight'
                ? 'Send flight options'
                : 'Send price and bank details'}
          </summary>

          {optionRows.map((row, i) => (
            <div key={i} className="offer-edit">
              <label>
                Option {i + 1}
                <textarea
                  rows={2}
                  maxLength={300}
                  value={row.text}
                  placeholder={
                    booking.product_type === 'flight'
                      ? 'Airline, flight, times, baggage'
                      : 'What this price covers'
                  }
                  onChange={(e) => {
                    const val = e.target.value;
                    setOptionRows((prev) =>
                      prev.map((item, idx) => (idx === i ? { ...item, text: val } : item)),
                    );
                  }}
                />
              </label>
              <label>
                Total price (PKR)
                <MoneyInput
                  value={row.price}
                  onChange={(val) =>
                    setOptionRows((prev) =>
                      prev.map((item, idx) => (idx === i ? { ...item, price: val } : item)),
                    )
                  }
                />
              </label>
            </div>
          ))}

          <label>
            How to pay (shown to this customer only{tools.isOwner ? '' : '; only the owner can change it'})
            <textarea
              rows={3}
              maxLength={600}
              value={instructions}
              readOnly={!tools.isOwner}
              placeholder="Bank name, account title, account number"
              onChange={(e) => setInstructions(e.target.value)}
            />
          </label>

          <button
            type="button"
            className="btn"
            disabled={busyAction !== null}
            onClick={() =>
              runBtn('send-options', async () => {
                const options = optionRows
                  .filter((r) => r.text.trim() || r.price)
                  .map((r) => ({ text: r.text.trim(), price: amountOf(r.price) }));
                if (!options.length || options.some((o) => !o.text || !(o.price > 0))) {
                  throw new Error('Each option needs a description and a price.');
                }
                await saveOffer({
                  options,
                  payment_instructions: instructions.trim(),
                  chosen: null,
                });
                await updateBooking({ status: 'quote_requested', amount: 0 });
                await tools.log(
                  booking.product_type === 'flight' ? 'flight options sent' : 'price sent',
                  booking.ref,
                );
                await tools.finishTasks(booking.ref, 'options_sent');
                await tools.redraw();
              })
            }
          >
            {busyAction === 'send-options' ? 'Please wait…' : 'Send options to customer'}
          </button>
        </details>
      ) : null}

      {offersReady && ['payment_review', 'confirmed'].includes(booking.status) ? (
        <div className="pay">
          {booking.product_type === 'flight' ? (
            <ETicketBuilder
              booking={booking}
              busy={busyAction !== null}
              onPublish={(pdf, image) => publishTicket(pdf, 'pdf', image)}
            />
          ) : null}
          <label>
            {offer?.ticket_path
              ? 'Or replace it with your own file'
              : 'Or upload your own e-ticket file (after you have checked the payment)'}
            <input
              ref={ticketFileRef}
              type="file"
              accept=".pdf,image/jpeg,image/png,image/webp"
            />
          </label>
          <button
            type="button"
            className="btn"
            disabled={busyAction !== null}
            onClick={() =>
              runBtn('upload-ticket', async () => {
                const file = ticketFileRef.current?.files?.[0];
                const ext = checkFile(file);
                await publishTicket(file!, ext);
              })
            }
          >
            {busyAction === 'upload-ticket' ? 'Please wait…' : 'Upload ticket and confirm'}
          </button>
        </div>
      ) : null}

      <div className="row">
        <label>
          Status
          <select
            aria-label="Status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {words(s)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Price (PKR)
          <MoneyInput value={priceStr} onChange={setPriceStr} />
        </label>
        <button
          type="button"
          className="btn"
          disabled={busyAction !== null}
          onClick={() =>
            runBtn('save', async () => {
              await updateBooking({ status, amount: amountOf(priceStr) });
              await tools.log(`booking status: ${status}`, booking.ref);
              await tools.finishTasks(booking.ref, status);
              await tools.redraw();
            })
          }
        >
          {busyAction === 'save' ? 'Please wait…' : 'Save'}
        </button>
      </div>
      <p className="note">{perPersonText}</p>

      {booking.product_type === 'flight' && booking.status !== 'quote_requested' ? (
        <details className="staff-offer">
          <summary>
            {booking.details?.notice
              ? `Flight update sent: ${booking.details.notice.kind.replace('flight_', '')}`
              : 'Tell the customer about a flight change'}
          </summary>
          <label>
            What happened
            <select value={noticeKind} onChange={(e) => setNoticeKind(e.target.value)}>
              {FLIGHT_NOTICE_KINDS.map((k) => (
                <option key={k.value} value={k.value}>
                  {k.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Message to the customer (new time, what to do)
            <textarea
              rows={3}
              maxLength={400}
              value={noticeText}
              onChange={(e) => setNoticeText(e.target.value)}
            />
          </label>
          <button
            type="button"
            className="btn"
            disabled={busyAction !== null}
            onClick={() =>
              runBtn('notice', async () => {
                if (noticeText.trim().length < 5) throw new Error('Write a short message for the customer.');
                const details = await latestDetails();
                await updateBooking({
                  details: {
                    ...details,
                    notice: { kind: noticeKind, message: noticeText.trim(), at: new Date().toISOString() },
                  },
                });
                await tools.log(`customer notified: ${noticeKind}`, booking.ref);
                setNoticeText('');
                await tools.redraw();
              })
            }
          >
            {busyAction === 'notice' ? 'Please wait…' : 'Send update to customer'}
          </button>
        </details>
      ) : null}
    </article>
  );
}
