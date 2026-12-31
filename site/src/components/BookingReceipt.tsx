'use client';

import { useState } from 'react';
import { formatPKR, formatShortDate, SITE } from '@/lib/site';
import { receiptImage, type ReceiptContent } from '@/lib/receipt-image';

export interface ReceiptBooking {
  ref: string;
  product_title: string;
  travel_date: string | null;
  travellers?: number;
  lead_name?: string;
  phone?: string;
  amount: number;
  payment_method?: string | null;
  created_at: string;
}

/** A receipt for a paid booking that can be saved, shared or printed. Used in My account and the staff portal. */
export function BookingReceipt({ booking }: { booking: ReceiptBooking }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  if (!open) {
    return (
      <p>
        <button type="button" className="btn ghost" onClick={() => setOpen(true)}>
          View receipt
        </button>
      </p>
    );
  }

  const rows = (
    [
      ['Name', booking.lead_name || ''],
      ['Mobile', booking.phone || ''],
      ['Travel date', booking.travel_date ? formatShortDate(booking.travel_date) : ''],
      ['Travellers', booking.travellers ? String(booking.travellers) : ''],
      ['Booked on', new Date(booking.created_at).toLocaleDateString('en-GB', { dateStyle: 'medium', timeZone: 'Asia/Karachi' })],
      ['Paid by', booking.payment_method || ''],
    ] as Array<[string, string]>
  ).filter(([, value]) => value);

  const content: ReceiptContent = {
    ref: booking.ref,
    title: booking.product_title,
    total: formatPKR(booking.amount),
    rows,
    footer: ['Thank you for travelling with us.', `${SITE.name} · ${SITE.phone}`, SITE.address],
  };
  const fileName = `receipt-${booking.ref}.png`;

  const download = (blob: Blob) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  // Opens the phone's share sheet with the picture. Returns false where the browser has none.
  const shareSheet = async (blob: Blob) => {
    const files = [new File([blob], fileName, { type: 'image/png' })];
    if (!navigator.canShare?.({ files })) return false;
    try {
      await navigator.share({ files, title: `Receipt ${booking.ref}` });
    } catch (e) {
      if ((e as Error).name !== 'AbortError') throw e;
    }
    return true;
  };

  const act = async (action: 'save' | 'share') => {
    setNote('');
    try {
      const blob = await receiptImage(content);
      // On phones the share sheet is how a picture gets into the gallery ("Save image").
      const phone = window.matchMedia('(pointer: coarse)').matches;
      if ((action === 'share' || phone) && (await shareSheet(blob))) return;
      download(blob);
      setNote(
        action === 'share'
          ? 'This browser cannot share files, so the picture was downloaded. You can attach it anywhere.'
          : 'Saved to your downloads.',
      );
    } catch {
      setNote('That did not work. Take a screenshot, or use Print.');
    }
  };

  return (
    <div>
      <div className="pos-receipt receipt">
        <div className="receipt-top">
          <img src="/img/logo-tight.webp?v=1" alt={SITE.name} width={140} height={40} />
          <span className="receipt-paid">✓ Paid</span>
        </div>
        <div className="receipt-total">
          <small>Total paid</small>
          <b>{content.total}</b>
          <span>Receipt {booking.ref}</span>
        </div>
        <p className="receipt-title">{booking.product_title}</p>
        <table>
          <tbody>
            {rows.map(([name, value]) => (
              <tr key={name}>
                <td>{name}</td>
                <td>{value}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="receipt-foot">
          {content.footer.map((line) => (
            <span key={line}>{line}</span>
          ))}
        </p>
      </div>
      <div className="receipt-actions no-print">
        <button type="button" className="btn" onClick={() => void act('save')}>
          Save to gallery
        </button>
        <button type="button" className="btn ghost" onClick={() => void act('share')}>
          Share
        </button>
        <button type="button" className="btn ghost" onClick={() => window.print()}>
          Print / PDF
        </button>
        <button type="button" className="textlink mini" onClick={() => setOpen(false)}>
          Close
        </button>
      </div>
      <p className="note center no-print" role="status">
        {note}
      </p>
    </div>
  );
}
