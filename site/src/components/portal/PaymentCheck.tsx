'use client';

import { useEffect, useState } from 'react';
import { downloadFile, signedFileUrl } from '@/lib/files';
import type { PortalTools, StaffBookingRow } from './types';

/** A payment waiting to be checked: the receipt beside the amount, with the two answers. */
export function PaymentCheck({
  booking,
  tools,
  busy,
  askAgainLink,
  onConfirm,
  onAskAgain,
}: {
  booking: StaffBookingRow;
  tools: PortalTools;
  busy: boolean;
  /** WhatsApp message asking the customer to send the payment proof again. */
  askAgainLink: string;
  onConfirm: () => void;
  onAskAgain: () => void;
}) {
  const [url, setUrl] = useState('');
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
        <span>{booking.payment_method || 'Method not given'}</span>
        <p className="note">
          {path
            ? 'Make sure the money is in your bank or wallet app. A picture alone is not proof.'
            : 'No receipt was uploaded. Check the money in your payment account.'}
        </p>
        <div className="pay-check-actions">
          <button type="button" className="btn" disabled={busy} onClick={onConfirm}>
            Money received: confirm
          </button>
          <a className="btn ghost" href={askAgainLink} target="_blank" rel="noopener" onClick={onAskAgain}>
            Not received: ask again
          </a>
        </div>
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
            className="textlink"
            onClick={() => void tools.run(async () => downloadFile(await tools.token(), path))}
          >
            Download receipt
          </button>
        </div>
      ) : null}
    </div>
  );
}
