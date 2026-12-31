'use client';

import React, { useState } from 'react';
import { downloadFile, signedFileUrl, uploadFile } from '@/lib/files';
import { chosenFlight } from '@/lib/flights';
import { FLIGHT_NOTICE_KINDS } from '@/lib/notices';
import { IS_LOCAL_MODE, SITE } from '@/lib/site';
import { BOOKING_STATUSES, priceLocked, statusProblem } from '@/lib/staff-roles';
import { amountOf, withCommas } from '@/lib/supabase';
import { needsTicket, ticketPaths } from '@/lib/tickets';
import { ETicketBuilder } from './ETicketBuilder';
import { OriginalTicket } from './OriginalTicket';
import { MailTrouble } from './MailTrouble';
import { MoneyInput } from './MoneyInput';
import { BookingReceipt } from '../BookingReceipt';
import { AirlineLogo } from '../AirlineLogo';
import { useConfirm } from '../useConfirm';
import { PayLogo } from './PayLogo';
import { PaymentCheck } from './PaymentCheck';
import { bookingEmail, emailLink } from './email-link';
import type { PortalTools, StaffBookingOffer, StaffBookingRow } from './types';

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

interface OptionRow {
  text: string;
  price: string;
}

const rowsOf = (offer: StaffBookingOffer | null): OptionRow[] =>
  [0, 1, 2].map((i) => ({
    text: offer?.options?.[i]?.text || '',
    price: withCommas(offer?.options?.[i]?.price || ''),
  }));

/** The filled-in options as they are saved. */
const optionsOf = (rows: OptionRow[]) =>
  rows.filter((r) => r.text.trim() || r.price).map((r) => ({ text: r.text.trim(), price: amountOf(r.price) }));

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
  const [optionRows, setOptionRows] = useState(() => rowsOf(offer));
  const savedPay = offer?.payment_instructions || lastInstructions;
  const [instructions, setInstructions] = useState(savedPay);
  // The same for the options and payment details: show what is saved now, but never over something being typed.
  const savedOptions = JSON.stringify(optionsOf(rowsOf(offer)));
  const [offerFrom, setOfferFrom] = useState({ options: savedOptions, pay: savedPay });
  if (offerFrom.options !== savedOptions || offerFrom.pay !== savedPay) {
    setOfferFrom({ options: savedOptions, pay: savedPay });
    if (JSON.stringify(optionsOf(optionRows)) === offerFrom.options) setOptionRows(rowsOf(offer));
    if (instructions.trim() === offerFrom.pay.trim()) setInstructions(savedPay);
  }
  const optionsSent = Boolean(offer?.options?.length);
  // Payment details fill in by themselves, so this form only opens when staff still have something to send.
  const mustSend = !optionsSent && (booking.status === 'quote_requested' || !savedPay.trim());
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [noticeKind, setNoticeKind] = useState<string>(FLIGHT_NOTICE_KINDS[0].value);
  const [noticeText, setNoticeText] = useState('');
  const isFlight = needsTicket(booking.product_type, booking.product_title);
  const [ticketKind, setTicketKind] = useState<'original' | 'ours'>('original');
  const sentFiles = ticketPaths(offer);
  // What this person's role allows here. The server refuses the rest too.
  const works = tools.can('bookings');
  const checksPayments = tools.can('payments');
  // A payment that is not there is refused with its own button, which tells the customer why.
  const statuses = BOOKING_STATUSES.filter(
    (s) => !statusProblem(tools.person, booking.status, s) && !(booking.status === 'payment_review' && s === 'pending_payment'),
  );
  const [confirm, confirmDialog] = useConfirm();
  const fixedPrice = priceLocked(tools.person, booking.status);

  const saveOffer = async (fields: Record<string, unknown>) => {
    const rows = await tools.db<StaffBookingOffer[]>('booking_offers?on_conflict=booking_id', {
      method: 'POST',
      prefer: 'resolution=merge-duplicates,return=representation',
      body: { booking_id: booking.id, ...fields, updated_at: new Date().toISOString() },
    });
    if (!rows.length) throw new Error('Nothing was saved. You may not have permission.');
  };

  // Saved only while the booking still has the status on this card. Otherwise an old card could undo what the
  // customer or a colleague did a moment ago, such as a receipt that just arrived.
  const changedMeanwhile = async () => {
    await tools.redraw();
    return new Error('This booking changed a moment ago, so nothing was saved. Check it again and repeat your change.');
  };
  const updateBooking = async (fields: Record<string, unknown>) => {
    const rows = await tools.db<unknown[]>(`bookings?id=eq.${booking.id}&status=eq.${booking.status}`, {
      method: 'PATCH',
      prefer: 'return=representation',
      body: fields,
    });
    if (!rows.length) throw await changedMeanwhile();
  };
  const checkStillSame = async () => {
    const rows = await tools.db<unknown[]>(`bookings?select=id&id=eq.${booking.id}&status=eq.${booking.status}`);
    if (!rows.length) throw await changedMeanwhile();
  };

  // Details can change while this card is open (another staff member may save first), so read them again
  // before saving.
  const latestDetails = async () => {
    const rows = await tools.db<Array<{ details: Record<string, unknown> | null }>>(
      `bookings?select=details&id=eq.${booking.id}`,
    );
    return rows[0]?.details || {};
  };

  // Stores the ticket files, makes 7 day links for the email, and confirms the booking.
  // Everything is uploaded before anything is saved, so a failed upload never leaves half a ticket.
  const publishTicket = async (files: Array<{ blob: Blob; ext: string }>, images: Blob[] = []) => {
    if (
      booking.status === 'payment_review' &&
      !(await confirm(`Is the payment of ${pkr(booking.amount)} in your account? Sending the ticket also confirms the payment.`, {
        confirmLabel: 'Yes, send the ticket',
        danger: false,
      }))
    ) {
      throw new Error('Nothing was sent.');
    }
    await checkStillSame();
    const stamp = Date.now();
    const put = async (blob: Blob, name: string) => {
      const path = `${booking.user_id}/tickets/${booking.ref}-${stamp}${name}`;
      await uploadFile(await tools.token(), path, blob);
      const url = await signedFileUrl(await tools.token(), path);
      // Without the link the customer's email would go out with no ticket.
      if (!url) throw new Error('The ticket could not be sent and nothing was changed. Please try again.');
      return { path, url };
    };
    const saved: Array<{ path: string; url: string }> = [];
    for (const [i, file] of files.entries()) saved.push(await put(file.blob, `${files.length > 1 ? `-${i + 1}` : ''}.${file.ext}`));
    // Pictures of the ticket for the ticket page (only when staff made the ticket here).
    let query = `ref=${encodeURIComponent(booking.ref)}${isFlight ? '' : '&docs=1'}`;
    for (const file of saved) query += `&p=${encodeURIComponent(file.url)}`;
    for (const [i, image] of images.entries()) query += `&i=${encodeURIComponent((await put(image, `-view${i + 1}.jpg`)).url)}`;
    const link = saved[0].url;
    const page = `${SITE.url}/ticket/?${query}`;
    await saveOffer({
      ticket_path: saved[0].path,
      ...(IS_LOCAL_MODE ? { ticket_files: saved.map((file) => file.path) } : {}),
    });
    const details = await latestDetails();
    await updateBooking({
      status: 'confirmed',
      details: {
        ...details,
        ticket_link: { url: link, page, expires: new Date(stamp + 7 * 24 * 3600 * 1000).toISOString() },
      },
    });
    await tools.log(images.length ? 'e-ticket sent' : isFlight ? 'original ticket sent' : 'documents sent', booking.ref);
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

  const refusePayment = async (reason: string, note: string) => {
    // The spare backend does not know the reasons yet, so there only the status changes.
    if (!IS_LOCAL_MODE) return setPaymentStatus('pending_payment');
    await tools.db('rpc/refuse_payment', { method: 'POST', body: { p_booking: booking.id, p_reason: reason, p_note: note } });
    await tools.finishTasks(booking.ref, 'pending_payment');
    await tools.redraw();
    tools.saved('The customer is told by email.');
  };

  const flight = chosenFlight(booking.details?.lines || []);
  const payMessage = [
    `Salam ${booking.lead_name}. TripnTravel here, about booking ${booking.ref}: ${booking.product_title}.`,
    `Amount to pay: ${pkr(booking.amount)}`,
    instructions.trim(),
    'After paying, upload your receipt under My account on our website, or reply to this email.',
  ].join('\n\n');

  // A ready-written update for the other stages (waiting for payment has its own button above).
  const updateText: Record<string, string> = {
    quote_requested: 'We have your request and are checking prices. We will send them shortly.',
    payment_review: 'We have received your payment receipt and are checking it.',
    confirmed: 'Your booking is confirmed. Your documents are under My account on our website.',
    cancelled: 'Your booking has been cancelled. Reply to this email if you have any questions.',
  };
  const update = updateText[booking.status]
    ? `Salam ${booking.lead_name}. TripnTravel here, about booking ${booking.ref}: ${booking.product_title}.\n\n${updateText[booking.status]}`
    : '';

  const customerEmail = bookingEmail(booking.details?.lines);
  const mailSubject = `TripnTravel booking ${booking.ref}`;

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
      <MailTrouble bookingRef={booking.ref} subject={booking.mail_unsent} tools={tools} />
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

      {booking.status === 'pending_payment' && booking.payment_problem ? (
        <p className="note">
          <b>Payment not confirmed.</b> The customer was told: {booking.payment_problem}
        </p>
      ) : null}

      {booking.payment_method && booking.status !== 'pending_payment' ? (
        <p className="pay-label">
          <PayLogo method={booking.payment_method} />
          Paid by {booking.payment_method}
          {booking.payment_ref ? ` · transaction ${booking.payment_ref}` : ''}
        </p>
      ) : null}

      {booking.status === 'pending_payment' && booking.amount > 0 ? (
        instructions.trim() ? (
          <p>
            <a
              className="btn ghost"
              href={emailLink(customerEmail, mailSubject, payMessage)}
              target="_blank"
              rel="noopener"
            >
              Email payment details
            </a>
          </p>
        ) : (
          <p className="note">Add your payment details at the top of this tab to email them.</p>
        )
      ) : null}

      {update ? (
        <p>
          <a
            className="btn ghost"
            href={emailLink(customerEmail, mailSubject, update)}
            target="_blank"
            rel="noopener"
          >
            Email an update
          </a>
        </p>
      ) : null}

      {!customerEmail && (update || booking.status === 'pending_payment') ? (
        <p className="note">No email is saved on this booking. Type the customer&apos;s address when Gmail opens.</p>
      ) : null}

      {booking.status !== 'cancelled' && tools.can('makeReceipts') ? (
        <p>
          <button type="button" className="btn ghost" onClick={() => onMakeReceipt(booking)}>
            Make receipt
          </button>
        </p>
      ) : null}

      {booking.status === 'payment_review' && !checksPayments ? (
        <p className="note">
          The customer sent a payment. Accounts, a Manager or an owner confirms it.{works ? ' After that you can send the ticket.' : ''}
        </p>
      ) : null}

      {booking.status === 'payment_review' && checksPayments ? (
        <PaymentCheck
          booking={booking}
          tools={tools}
          busy={busyAction !== null}
          onConfirm={() => runBtn('confirm-payment', () => setPaymentStatus('confirmed'))}
          onRefuse={(reason, note) => runBtn('refuse', () => refusePayment(reason, note))}
        />
      ) : null}

      {booking.receipt_path && !(booking.status === 'payment_review' && checksPayments) ? (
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

      {offersReady && works && ['quote_requested', 'pending_payment'].includes(booking.status) ? (
        <details className="staff-offer" open={mustSend}>
          <summary>
            {offer && optionsSent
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
                const options = optionsOf(optionRows);
                if (!options.length || options.some((o) => !o.text || !(o.price > 0))) {
                  throw new Error('Each option needs a description and a price.');
                }
                await checkStillSame();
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

      {offersReady && works && (booking.status === 'confirmed' || (booking.status === 'payment_review' && checksPayments)) ? (
        <div className="pay">
          {booking.status === 'payment_review' ? (
            <p className="note">Sending the ticket also confirms the payment. Check the money first.</p>
          ) : null}
          {sentFiles.length ? (
            <p className="note">
              Sent to the customer:{' '}
              {sentFiles.map((path, i) => (
                <button
                  key={path}
                  type="button"
                  className="textlink mini"
                  disabled={busyAction !== null}
                  onClick={() => runBtn('open-ticket', async () => downloadFile(await tools.token(), path))}
                >
                  {sentFiles.length > 1 ? `file ${i + 1}` : isFlight ? 'ticket' : 'document'}
                </button>
              ))}
            </p>
          ) : null}
          {isFlight ? (
            <fieldset className="ticket-kind">
              <legend>Which ticket do you want to send?</legend>
              <label>
                <input
                  type="radio"
                  name={`ticket-${booking.id}`}
                  checked={ticketKind === 'original'}
                  onChange={() => setTicketKind('original')}
                />
                Airline&apos;s original ticket
              </label>
              <label>
                <input
                  type="radio"
                  name={`ticket-${booking.id}`}
                  checked={ticketKind === 'ours'}
                  onChange={() => setTicketKind('ours')}
                />
                TripnTravel ticket
              </label>
            </fieldset>
          ) : (
            <b>Send the customer&apos;s documents</b>
          )}
          {/* Both stay on the page, so nothing typed or chosen is lost when staff switch. */}
          <div hidden={isFlight && ticketKind !== 'original'}>
            <OriginalTicket flight={isFlight} replacing={booking.status === 'confirmed' && sentFiles.length > 0} busy={busyAction !== null} onSend={publishTicket} />
          </div>
          {isFlight ? (
            <div hidden={ticketKind !== 'ours'}>
              <ETicketBuilder
                booking={booking}
                busy={busyAction !== null}
                onPublish={(pdf, images) => publishTicket([{ blob: pdf, ext: 'pdf' }], images)}
              />
            </div>
          ) : null}
        </div>
      ) : null}

      {statuses.length > 1 || !fixedPrice ? (
      <div className="row">
        <label>
          Status
          <select
            aria-label="Status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            {statuses.map((s) => (
              <option key={s} value={s}>
                {words(s)}
              </option>
            ))}
          </select>
        </label>
        {fixedPrice ? null : (
          <label>
            Price (PKR)
            <MoneyInput value={priceStr} onChange={setPriceStr} />
          </label>
        )}
        <button
          type="button"
          className="btn"
          disabled={busyAction !== null}
          onClick={() =>
            runBtn('save', async () => {
              if (status === 'pending_payment' && !(amountOf(priceStr) > 0)) {
                throw new Error('Enter the price first, so the customer can see what to pay.');
              }
              const tell =
                status === booking.status
                  ? ''
                  : status === 'confirmed'
                    ? `Confirm ${booking.ref}? The customer gets an email that it is confirmed${amountOf(priceStr) > 0 ? `, with a paid receipt of ${pkr(amountOf(priceStr))}` : ''}.`
                    : status === 'cancelled'
                      ? `Cancel ${booking.ref}? The customer gets an email that it is cancelled.`
                      : '';
              if (tell && !(await confirm(tell, { confirmLabel: status === 'confirmed' ? 'Yes, confirm it' : 'Yes, cancel it', danger: status === 'cancelled' }))) return;
              await updateBooking(fixedPrice ? { status } : { status, amount: amountOf(priceStr) });
              await tools.log(`booking status: ${status}`, booking.ref);
              await tools.finishTasks(booking.ref, status);
              await tools.redraw();
            })
          }
        >
          {busyAction === 'save' ? 'Please wait…' : 'Save'}
        </button>
      </div>
      ) : null}
      <p className="note">{perPersonText}</p>

      {works && booking.product_type === 'flight' && booking.status !== 'quote_requested' ? (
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
      {confirmDialog}
    </article>
  );
}
