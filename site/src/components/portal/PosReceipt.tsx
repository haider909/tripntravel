'use client';

import React, { useState } from 'react';
import { formatPKR, SITE } from '@/lib/site';
import { amountOf, withCommas } from '@/lib/supabase';
import { MoneyInput } from './MoneyInput';

export const METHODS = ['Cash', 'Card', 'Bank transfer', 'JazzCash', 'Easypaisa'] as const;

export interface Sale {
  id: string;
  receipt_no: string;
  customer_name: string | null;
  customer_phone: string | null;
  items: Array<{ title: string; qty: number; price: number }>;
  subtotal: number;
  discount: number;
  total: number;
  paid: number;
  payments: Array<{ amount: number; method: string; at: string }>;
  note: string | null;
  sold_by: string | null;
  voided: boolean;
  void_reason: string | null;
  created_at: string;
}

export const when = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', { timeZone: 'Asia/Karachi', dateStyle: 'medium', timeStyle: 'short' });

/** A wa.me link with the receipt written out. Local numbers (03xx…) get the Pakistan code. */
function whatsAppLink(sale: Sale): string {
  let digits = (sale.customer_phone || '').replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  else if (digits.startsWith('0')) digits = `92${digits.slice(1)}`;
  else if (digits.length === 10 && digits.startsWith('3')) digits = `92${digits}`;
  const balance = sale.total - sale.paid;
  const text = [
    `${SITE.name} receipt ${sale.receipt_no}`,
    when(sale.created_at),
    '',
    ...sale.items.map((i) => `${i.title} × ${i.qty}: ${formatPKR(i.qty * i.price)}`),
    ...(sale.discount > 0 ? [`Discount: - ${formatPKR(sale.discount)}`] : []),
    '',
    `Total: ${formatPKR(sale.total)}`,
    `Paid: ${formatPKR(sale.paid)}`,
    ...(balance > 0 ? [`Balance due: ${formatPKR(balance)}`] : []),
    '',
    'Thank you.',
  ].join('\n');
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

interface PosReceiptProps {
  sale: Sale;
  onClose: () => void;
  onPayment: (amount: number, method: string) => Promise<boolean>;
  onCancelSale: (reason: string) => void;
}

export function PosReceipt({ sale, onClose, onPayment, onCancelSale }: PosReceiptProps) {
  const balance = sale.total - sale.paid;
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<string>(METHODS[0]);
  const [paying, setPaying] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState('');

  const pay = async () => {
    if (paying) return;
    setPaying(true);
    if (await onPayment(amountOf(amount), method)) setAmount('');
    setPaying(false);
  };

  const state = sale.voided ? 'Cancelled' : balance > 0 ? `Owes ${formatPKR(balance)}` : '✓ Paid';
  const customer = [sale.customer_name, sale.customer_phone].filter(Boolean).join(' · ');

  return (
    <section className="box pos-view">
      <div className="pos-receipt receipt pos-slip">
        <div className="receipt-top">
          <img src="/img/logo.webp" alt={SITE.name} width={140} height={45} />
          <span className={`receipt-paid${sale.voided ? ' void' : balance > 0 ? ' owes' : ''}`}>{state}</span>
        </div>
        <div className="receipt-total">
          <small>Total</small>
          <b>{formatPKR(sale.total)}</b>
          <span>
            Receipt {sale.receipt_no} · {when(sale.created_at)}
          </span>
        </div>
        {customer ? <p className="receipt-title">{customer}</p> : null}
        {sale.voided && sale.void_reason ? <p>Cancelled: {sale.void_reason}</p> : null}
        <table>
          <tbody>
            {sale.items.map((i, n) => (
              <tr key={n}>
                <td>
                  {i.title} × {i.qty}
                </td>
                <td>{formatPKR(i.qty * i.price)}</td>
              </tr>
            ))}
            {sale.discount > 0 ? (
              <tr>
                <td>Discount</td>
                <td>- {formatPKR(sale.discount)}</td>
              </tr>
            ) : null}
            <tr className="sum">
              <td>Total</td>
              <td>{formatPKR(sale.total)}</td>
            </tr>
            {sale.payments.map((p, n) => (
              <tr key={n}>
                <td>
                  Paid by {p.method}, {when(p.at)}
                </td>
                <td>{formatPKR(p.amount)}</td>
              </tr>
            ))}
            <tr className="sum">
              <td>Balance due</td>
              <td>{formatPKR(balance)}</td>
            </tr>
          </tbody>
        </table>
        {sale.note ? <p>Note: {sale.note}</p> : null}
        <p className="receipt-foot">
          <span>Thank you.</span>
          <span>
            {SITE.name} · {SITE.phone}
          </span>
        </p>
      </div>

      <div className="pos-side no-print">
        <button type="button" className="btn" onClick={() => window.print()}>
          Print receipt
        </button>
        {!sale.voided ? (
          <a className="btn ghost" href={whatsAppLink(sale)} target="_blank" rel="noopener noreferrer">
            Send on WhatsApp
          </a>
        ) : null}
        <button type="button" className="btn ghost" onClick={onClose}>
          Done
        </button>

        {!sale.voided && balance > 0 ? (
          <div className="pos-custom">
            <label>
              Receive balance
              <MoneyInput value={amount} onChange={setAmount} ariaLabel="Payment towards balance" />
            </label>
            <label>
              Paid by
              <select value={method} onChange={(e) => setMethod(e.target.value)}>
                {METHODS.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </label>
            <button type="button" className="btn ghost" onClick={() => setAmount(withCommas(balance))}>
              All {formatPKR(balance)}
            </button>
            <button type="button" className="btn" onClick={pay} disabled={paying}>
              {paying ? 'Saving…' : 'Add payment'}
            </button>
          </div>
        ) : null}

        {sale.voided ? null : cancelling ? (
          <form
            className="pos-custom"
            onSubmit={(e) => {
              e.preventDefault();
              onCancelSale(reason.trim());
            }}
          >
            <label>
              Why is this sale cancelled?
              <input value={reason} onChange={(e) => setReason(e.target.value)} required minLength={3} maxLength={200} autoFocus />
            </label>
            <button type="button" className="btn ghost" onClick={() => setCancelling(false)}>
              Keep sale
            </button>
            <button type="submit" className="btn">
              Cancel sale
            </button>
          </form>
        ) : (
          <button type="button" className="textlink pos-void" onClick={() => setCancelling(true)}>
            Cancel this sale
          </button>
        )}
      </div>
    </section>
  );
}
