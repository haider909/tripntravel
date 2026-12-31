'use client';

import { useEffect, useState } from 'react';
import { PAY_PROBLEMS } from '@/lib/pay-details';
import { downloadFile, signedFileUrl } from '@/lib/files';
import type { PortalTools, StaffBookingRow } from './types';

/** A payment waiting to be checked: the receipt beside the amount, with the two answers. */
export function PaymentCheck({
  booking,
  tools,
  busy,
  onConfirm,
  onRefuse,
}: {
  booking: StaffBookingRow;
  tools: PortalTools;
  busy: boolean;
  onConfirm: () => void;
  /** Puts the booking back to waiting for payment and emails the customer the reason. */
  onRefuse: (reason: string, note: string) => void;
}) {
  const [url, setUrl] = useState('');
  const [refusing, setRefusing] = useState(false);
  const [reason, setReason] = useState<string>(PAY_PROBLEMS[0].value);
  const [note, setNote] = useState('');
  const path = booking.receipt_path;
  const { token } = tools;

  useEffect(() => {
    if (!path) return;
    let live = true;
    // If the preview cannot be made, the download button below still works.
    token()
      .then((t) => signedFileUrl(t, path, 3600))
      .then((link) => live && setUrl(link))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [path, token]);

  return (
    <div className="pay-check">
      <div className="pay-check-facts">
        <small>Check this payment</small>
        <b>PKR {Math.round(booking.amount).toLocaleString('en-PK')}</b>
        <span>
          {booking.ref} · {booking.lead_name}
        </span>
        <span>
          {booking.payment_method || 'Method not given'}
          {booking.payment_ref ? ` · transaction ${booking.payment_ref}` : ''}
        </span>
        {booking.receipt_twin ? (
          <p className="error" role="alert">
            The same receipt or transaction number was already sent for {booking.receipt_twin}. Check that this money came twice.
          </p>
        ) : null}
        <p className="note">
          {path
            ? 'Make sure the money is in your bank or wallet app. A picture alone is not proof.'
            : 'No receipt was uploaded. Check the money in your payment account.'}
        </p>
        {refusing ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onRefuse(reason, note.trim());
            }}
          >
            <label>
              What is wrong?
              <select value={reason} onChange={(e) => setReason(e.target.value)}>
                {PAY_PROBLEMS.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
            </label>
            <p className="note">The customer reads: {PAY_PROBLEMS.find((p) => p.value === reason)?.text}</p>
            <label>
              Add something (optional)
              <textarea rows={2} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
            </label>
            <div className="pay-check-actions">
              <button type="submit" className="btn" disabled={busy}>
                {busy ? 'Please wait…' : 'Email the customer'}
              </button>
              <button type="button" className="btn ghost" disabled={busy} onClick={() => setRefusing(false)}>
                Back
              </button>
            </div>
          </form>
        ) : (
          <div className="pay-check-actions">
            <button type="button" className="btn" disabled={busy} onClick={onConfirm}>
              Money received: confirm
            </button>
            <button type="button" className="btn ghost" disabled={busy} onClick={() => setRefusing(true)}>
              Not received
            </button>
          </div>
        )}
      </div>
      {path ? (
        <div className="pay-check-proof">
          {url && !/\.pdf$/i.test(path) ? (
            <a href={url} target="_blank" rel="noopener">
              <img src={url} alt={`Payment receipt for ${booking.ref}`} />
            </a>
          ) : null}
          <button
            type="button"
            className="textlink mini"
            onClick={() => void tools.run(async () => downloadFile(await tools.token(), path))}
          >
            Download receipt
          </button>
        </div>
      ) : null}
    </div>
  );
}
