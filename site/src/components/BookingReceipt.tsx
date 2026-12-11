'use client';

import { useState } from 'react';
import { formatPKR, formatShortDate, SITE } from '@/lib/site';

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

/** A printable receipt for a paid booking. Used in My account and in the staff portal. */
export function BookingReceipt({ booking }: { booking: ReceiptBooking }) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <p>
        <button type="button" className="btn ghost" onClick={() => setOpen(true)}>
          View receipt
        </button>
      </p>
    );
  }

  const rows: Array<[string, string]> = [
    ['Name', booking.lead_name || ''],
    ['Mobile', booking.phone || ''],
    ['Booked on', new Date(booking.created_at).toLocaleDateString('en-GB', { dateStyle: 'medium', timeZone: 'Asia/Karachi' })],
    ['Travel date', booking.travel_date ? formatShortDate(booking.travel_date) : ''],
    ['Travellers', booking.travellers ? String(booking.travellers) : ''],
    ['Paid by', booking.payment_method || ''],
  ];

  return (
    <div>
      <div className="pos-receipt">
        <img src="/img/logo.webp" alt="TripnTravel.pk" width={160} height={51} />
        <p>
          <b>Receipt {booking.ref}</b>
          <br />
          {booking.product_title}
        </p>
        <table>
          <tbody>
            {rows
              .filter(([, value]) => value)
              .map(([name, value]) => (
                <tr key={name}>
                  <td>{name}</td>
                  <td>{value}</td>
                </tr>
              ))}
            <tr className="sum">
              <td>Total paid</td>
              <td>{formatPKR(booking.amount)}</td>
            </tr>
          </tbody>
        </table>
        <p>
          Thank you. {SITE.name} · {SITE.phone}
        </p>
      </div>
      <div className="actions no-print">
        <button type="button" className="btn ghost" onClick={() => setOpen(false)}>
          Close
        </button>
        <button type="button" className="btn" onClick={() => window.print()}>
          Print or save PDF
        </button>
      </div>
    </div>
  );
}
