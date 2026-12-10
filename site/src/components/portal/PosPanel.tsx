'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useConfirm } from '../useConfirm';
import type { PackageRecord } from '@/lib/packages';
import { formatPKR, SITE, todayIso } from '@/lib/site';
import { amountOf } from '@/lib/supabase';
import { MoneyInput } from './MoneyInput';
import type { PortalTools } from './types';

const METHODS = ['Cash', 'Card', 'Bank transfer', 'JazzCash', 'Easypaisa'] as const;

interface Line {
  key: string;
  title: string;
  qty: number;
  price: number;
}

interface Sale {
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

const pakistanDay = (iso: string) =>
  new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });
const when = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', { timeZone: 'Asia/Karachi', dateStyle: 'medium', timeStyle: 'short' });

export function PosPanel({ tools }: { tools: PortalTools }) {
  const [confirm, confirmDialog] = useConfirm();
  const [products, setProducts] = useState<PackageRecord[]>([]);
  const [sales, setSales] = useState<Sale[] | null>(null);
  const [search, setSearch] = useState('');
  const [lines, setLines] = useState<Line[]>([]);
  const [customTitle, setCustomTitle] = useState('');
  const [customPrice, setCustomPrice] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [discount, setDiscount] = useState('');
  // Empty means "paid in full".
  const [received, setReceived] = useState<string | null>(null);
  const [method, setMethod] = useState<string>(METHODS[0]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<Sale | null>(null);
  const [balanceInput, setBalanceInput] = useState('');

  const loadSales = useCallback(
    () =>
      tools
        .db<Sale[]>('pos_sales?select=*&order=created_at.desc&limit=200')
        .then(setSales)
        .catch(() => setSales(null)),
    [tools],
  );

  useEffect(() => {
    tools
      .db<PackageRecord[]>('products?select=*&active=eq.true&order=title')
      .then(setProducts)
      .catch(() => setProducts([]));
    void loadSales();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once when the tab opens
  }, []);

  const matches = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (q ? products.filter((p) => `${p.title} ${p.location || ''}`.toLowerCase().includes(q)) : products).slice(0, 8);
  }, [products, search]);

  const subtotal = lines.reduce((sum, l) => sum + l.qty * l.price, 0);
  const off = Math.min(amountOf(discount), subtotal);
  const total = subtotal - off;
  const paid = received === null ? total : amountOf(received);

  const add = (title: string, price: number) =>
    setLines((prev) => {
      const same = prev.find((l) => l.title === title && l.price === price);
      if (same) return prev.map((l) => (l === same ? { ...l, qty: Math.min(100, l.qty + 1) } : l));
      return [...prev, { key: `${Date.now()}-${prev.length}`, title, qty: 1, price }];
    });

  const addCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customTitle.trim() || !customPrice) return;
    add(customTitle.trim(), amountOf(customPrice));
    setCustomTitle('');
    setCustomPrice('');
  };

  const clear = () => {
    setLines([]);
    setName('');
    setPhone('');
    setDiscount('');
    setReceived(null);
    setNote('');
    setMethod(METHODS[0]);
  };

  const sell = () => {
    if (busy) return;
    void tools.run(async () => {
      if (!lines.length) throw new Error('Add something to the sale first.');
      if (paid > total) throw new Error('The amount received is more than the total.');
      if (paid < total && !name.trim() && !phone.trim()) {
        throw new Error('Add the customer’s name or phone so the balance can be collected.');
      }
      setBusy(true);
      try {
        const sale = await tools.db<Sale>('rpc/pos_create_sale', {
          method: 'POST',
          body: {
            p_name: name,
            p_phone: phone,
            p_items: lines.map(({ title, qty, price }) => ({ title, qty, price })),
            p_discount: off,
            p_paid: paid,
            p_method: method,
            p_note: note,
          },
        });
        clear();
        setReceipt(sale);
        await loadSales();
        await tools.log(`sale ${sale.receipt_no}`);
        tools.saved(`Sale ${sale.receipt_no} saved.`);
      } finally {
        setBusy(false);
      }
    });
  };

  const takeBalance = (sale: Sale) =>
    void tools.run(async () => {
      const amount = amountOf(balanceInput);
      if (!amount) throw new Error('Enter the amount received.');
      const updated = await tools.db<Sale>('rpc/pos_receive_payment', {
        method: 'POST',
        body: { p_id: sale.id, p_amount: amount, p_method: method },
      });
      setBalanceInput('');
      setReceipt(updated);
      await loadSales();
      tools.saved('Payment added.');
    });

  const voidSale = (sale: Sale) =>
    void tools.run(async () => {
      const ok = await confirm(
        `Cancel sale ${sale.receipt_no} for ${formatPKR(sale.total)}? It stays in the list, marked as cancelled.`,
        { confirmLabel: 'Cancel sale' },
      );
      if (!ok) return;
      await tools.db('rpc/pos_void_sale', {
        method: 'POST',
        body: { p_id: sale.id, p_reason: 'Cancelled by staff' },
      });
      setReceipt(null);
      await loadSales();
      await tools.log(`sale ${sale.receipt_no} cancelled`);
      tools.saved('Sale cancelled.');
    });

  // Money actually received today, by method (part payments count on the day they were taken).
  const today = todayIso();
  const takings: Record<string, number> = {};
  let owed = 0;
  for (const s of sales || []) {
    if (s.voided) continue;
    owed += s.total - s.paid;
    for (const p of s.payments) {
      if (pakistanDay(p.at) === today) takings[p.method] = (takings[p.method] || 0) + Number(p.amount);
    }
  }
  const takenToday = Object.values(takings).reduce((a, b) => a + b, 0);

  return (
    <div className="pos">
      {confirmDialog}

      <div className="pos-summary">
        <div>
          <span>Received today</span>
          <b>{formatPKR(takenToday)}</b>
        </div>
        {Object.entries(takings).map(([m, amount]) => (
          <div key={m}>
            <span>{m}</span>
            <b>{formatPKR(amount)}</b>
          </div>
        ))}
        <div>
          <span>Still owed</span>
          <b>{formatPKR(owed)}</b>
        </div>
      </div>

      <div className="pos-grid">
        <section className="box">
          <h3>Add items</h3>
          <label>
            Find a package
            <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Baku, Umrah, visa…" />
          </label>
          <div className="pos-products">
            {matches.map((p) => (
              <button type="button" key={p.id} onClick={() => add(p.title, Number(p.price))}>
                <span>{p.title}</span>
                <b>{formatPKR(p.price)}</b>
              </button>
            ))}
            {!matches.length ? <p className="note">No package matches.</p> : null}
          </div>
          <form className="pos-custom" onSubmit={addCustom}>
            <label>
              Other item
              <input value={customTitle} onChange={(e) => setCustomTitle(e.target.value)} placeholder="Air ticket KHI to DXB" maxLength={150} />
            </label>
            <label>
              Price
              <MoneyInput value={customPrice} onChange={setCustomPrice} ariaLabel="Price of other item" />
            </label>
            <button type="submit" className="btn ghost">
              Add
            </button>
          </form>
        </section>

        <section className="box">
          <h3>Sale</h3>
          {!lines.length ? (
            <p className="note">Tap a package to add it.</p>
          ) : (
            <ul className="pos-cart">
              {lines.map((l) => (
                <li key={l.key}>
                  <span>
                    {l.title}
                    <small>{formatPKR(l.price)} each</small>
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={l.qty}
                    aria-label={`Quantity of ${l.title}`}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((x) =>
                          x.key === l.key ? { ...x, qty: Math.max(1, Math.min(100, Number(e.target.value) || 1)) } : x,
                        ),
                      )
                    }
                  />
                  <b>{formatPKR(l.qty * l.price)}</b>
                  <button type="button" className="textlink" aria-label={`Remove ${l.title}`} onClick={() => setLines((prev) => prev.filter((x) => x.key !== l.key))}>
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="two">
            <label>
              Customer name
              <input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} />
            </label>
            <label>
              Phone
              <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={30} />
            </label>
            <label>
              Discount (PKR)
              <MoneyInput value={discount} onChange={setDiscount} ariaLabel="Discount" />
            </label>
            <label>
              Paid by
              <select value={method} onChange={(e) => setMethod(e.target.value)}>
                {METHODS.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </label>
          </div>
          <label>
            Amount received now (leave as is if paid in full)
            <MoneyInput value={received ?? (total ? total.toLocaleString('en-US') : '')} onChange={setReceived} ariaLabel="Amount received" />
          </label>
          <label>
            Note (optional)
            <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
          </label>

          <p className="pos-total">
            Total <b>{formatPKR(total)}</b>
            {total > paid ? <span>Balance {formatPKR(total - paid)}</span> : null}
          </p>
          <div className="actions">
            <button type="button" className="btn ghost" onClick={clear}>
              Clear
            </button>
            <button type="button" className="btn" onClick={sell} disabled={busy || !lines.length}>
              {busy ? 'Saving…' : 'Complete sale'}
            </button>
          </div>
        </section>
      </div>

      {receipt ? (
        <section className="box">
          <div className="pos-receipt">
            <img src="/img/logo.webp" alt="TripnTravel.pk" width={160} height={51} />
            <p>
              <b>Receipt {receipt.receipt_no}</b>
              <br />
              {when(receipt.created_at)}
              <br />
              {[receipt.customer_name, receipt.customer_phone].filter(Boolean).join(' · ')}
            </p>
            {receipt.voided ? <p><b>CANCELLED SALE</b></p> : null}
            <table>
              <tbody>
                {receipt.items.map((i, n) => (
                  <tr key={n}>
                    <td>
                      {i.title} × {i.qty}
                    </td>
                    <td>{formatPKR(i.qty * i.price)}</td>
                  </tr>
                ))}
                {receipt.discount > 0 ? (
                  <tr>
                    <td>Discount</td>
                    <td>- {formatPKR(receipt.discount)}</td>
                  </tr>
                ) : null}
                <tr className="sum">
                  <td>Total</td>
                  <td>{formatPKR(receipt.total)}</td>
                </tr>
                {receipt.payments.map((p, n) => (
                  <tr key={n}>
                    <td>
                      Paid by {p.method}, {when(p.at)}
                    </td>
                    <td>{formatPKR(p.amount)}</td>
                  </tr>
                ))}
                <tr className="sum">
                  <td>Balance due</td>
                  <td>{formatPKR(receipt.total - receipt.paid)}</td>
                </tr>
              </tbody>
            </table>
            <p>
              Thank you. {SITE.name} · +92 333 2990779
            </p>
          </div>

          {!receipt.voided && receipt.total > receipt.paid ? (
            <div className="pos-custom no-print">
              <label>
                Receive more ({method})
                <MoneyInput value={balanceInput} onChange={setBalanceInput} ariaLabel="Payment towards balance" />
              </label>
              <button type="button" className="btn ghost" onClick={() => takeBalance(receipt)}>
                Add payment
              </button>
            </div>
          ) : null}
          <div className="actions no-print">
            <button type="button" className="btn ghost" onClick={() => setReceipt(null)}>
              Close
            </button>
            {!receipt.voided ? (
              <button type="button" className="btn ghost" onClick={() => voidSale(receipt)}>
                Cancel sale
              </button>
            ) : null}
            <button type="button" className="btn" onClick={() => window.print()}>
              Print receipt
            </button>
          </div>
        </section>
      ) : null}

      <section className="box">
        <h3>Recent sales</h3>
        {sales === null ? (
          <p className="note">Sales could not be loaded.</p>
        ) : !sales.length ? (
          <p className="note">No sales yet.</p>
        ) : (
          <ul className="pos-sales">
            {sales.slice(0, 30).map((s) => (
              <li key={s.id} className={s.voided ? 'voided' : undefined}>
                <button type="button" onClick={() => setReceipt(s)}>
                  <span>
                    <b>{s.receipt_no}</b> {s.customer_name || 'Walk-in'}
                    <small>{when(s.created_at)}</small>
                  </span>
                  <span>
                    {formatPKR(s.total)}
                    <small>
                      {s.voided ? 'Cancelled' : s.paid < s.total ? `Owes ${formatPKR(s.total - s.paid)}` : 'Paid'}
                    </small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
