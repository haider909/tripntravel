'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { chosenFlight } from '@/lib/flights';
import type { PackageRecord } from '@/lib/packages';
import { formatPKR, todayIso } from '@/lib/site';
import { amountOf, withCommas } from '@/lib/supabase';
import { MoneyInput } from './MoneyInput';
import { METHODS, PosReceipt, when, type Sale } from './PosReceipt';
import type { PortalTools, StaffBookingRow } from './types';

// Things sold at the counter that are not packages. Tapping one fills in the name; staff type the price.
const SERVICES = ['Air ticket', 'Visa fee', 'Umrah visa', 'Hotel booking', 'Travel insurance', 'Transport'];
const FILTERS = ['All', 'Today', 'Owes money', 'Cancelled'] as const;
export const DRAFT_KEY = 'tt-pos-draft';
/** A booking sent here from the Bookings tab by its "Make receipt" button. */
export const POS_PICK_KEY = 'tt-pos-pick';

interface Line {
  key: string;
  title: string;
  qty: number;
  price: number;
}

interface Draft {
  lines: Line[];
  name: string;
  phone: string;
  discount: string;
  /** null means "paid in full". */
  received: string | null;
  method: string;
  note: string;
}

const EMPTY: Draft = { lines: [], name: '', phone: '', discount: '', received: null, method: METHODS[0], note: '' };

// An unfinished sale is kept for this browser tab, so looking at another portal tab does not lose it.
function savedDraft(): Draft {
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(DRAFT_KEY) || 'null') as Draft | null;
    return saved && Array.isArray(saved.lines) ? { ...EMPTY, ...saved } : EMPTY;
  } catch {
    return EMPTY;
  }
}

// The parts of a package the customer built, while staff have not set one price for all of it.
function partsOf(b: StaffBookingRow): Array<{ title: string; price: number }> {
  const parts: unknown = b.details?.parts;
  if (Number(b.amount) > 0 || !Array.isArray(parts)) return [];
  return parts
    .filter((p): p is { title: string; price?: unknown } => typeof p?.title === 'string' && !!p.title)
    .slice(0, 20)
    .map((p) => ({ title: p.title, price: Math.max(0, Math.round(Number(p.price) || 0)) }));
}

// The price a booking's line on the receipt starts at: the one staff set, a package part's price, or the chosen flight's.
function bookedPrice(rows: StaffBookingRow[], key: string): number {
  for (const b of rows) {
    const start = `booking-${b.id}`;
    if (key.startsWith(`${start}-part-`)) return partsOf(b)[Number(key.slice(start.length + 6))]?.price || 0;
    if (key === start) return Number(b.amount) || amountOf(chosenFlight(b.details?.lines || [])?.price || '');
  }
  return 0;
}

const pakistanDay = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });

const statusWords = (status: string) => (status.charAt(0).toUpperCase() + status.slice(1)).replace(/_/g, ' ');

function downloadCsv(sales: Sale[]) {
  const cell = (value: string | number) => {
    const text = String(value);
    // A leading = + - @ would be run as a formula by Excel.
    const safe = typeof value === 'string' && /^[=+\-@]/.test(text) ? `'${text}` : text;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const rows = [
    ['Receipt', 'Date', 'Customer', 'Phone', 'Items', 'Total', 'Paid', 'Balance', 'Methods', 'Status', 'Sold by'],
    ...sales.map((s) => [
      s.receipt_no,
      when(s.created_at),
      s.customer_name || '',
      s.customer_phone || '',
      s.items.map((i) => `${i.title} x ${i.qty}`).join('; '),
      s.total,
      s.paid,
      s.voided ? 0 : s.total - s.paid,
      [...new Set(s.payments.map((p) => p.method))].join(', '),
      s.voided ? 'Cancelled' : s.paid < s.total ? 'Owes' : 'Paid',
      s.sold_by || '',
    ]),
  ];
  const url = URL.createObjectURL(
    new Blob(['\uFEFF' + rows.map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' }),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = `sales-${todayIso()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function PosPanel({ tools }: { tools: PortalTools }) {
  const [products, setProducts] = useState<PackageRecord[]>([]);
  const [sales, setSales] = useState<Sale[] | null>(null);
  const [search, setSearch] = useState('');
  const [bookings, setBookings] = useState<StaffBookingRow[]>([]);
  const [bookingSearch, setBookingSearch] = useState('');
  const [draft, setDraft] = useState<Draft>(savedDraft);
  const [customTitle, setCustomTitle] = useState('');
  const [customPrice, setCustomPrice] = useState('');
  const [cashGiven, setCashGiven] = useState('');
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<Sale | null>(null);
  const [find, setFind] = useState('');
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('All');
  const [shown, setShown] = useState(20);
  const [view, setView] = useState<'new' | 'sales'>('new');
  // Once something is on the receipt, the fields for another item stay tucked away until asked for.
  const [adding, setAdding] = useState(false);
  const priceRef = useRef<HTMLLabelElement>(null);
  const receiptRef = useRef<HTMLDivElement>(null);

  const { lines, name, phone, discount, received, method, note } = draft;
  const set = (change: Partial<Draft>) => setDraft((prev) => ({ ...prev, ...change }));
  const setLines = (change: (prev: Line[]) => Line[]) => setDraft((prev) => ({ ...prev, lines: change(prev.lines) }));
  const editLine = (key: string, change: Partial<Line>) =>
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...change } : l)));

  useEffect(() => {
    try {
      window.sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch {
      // Storage can be blocked; the sale still works, it just is not remembered.
    }
  }, [draft]);

  // Totals need every sale, so they are read in pages of 1000.
  const loadSales = useCallback(() => {
    const readFrom = async (all: Sale[]): Promise<Sale[]> => {
      const rows = await tools.db<Sale[]>(`pos_sales?select=*&order=created_at.desc&limit=1000&offset=${all.length}`);
      // Stop if a backend ignores the offset and sends the same page again.
      if (all.length && rows[0]?.id === all[0].id) return all;
      const next = all.concat(rows);
      return rows.length < 1000 || next.length >= 50000 ? next : readFrom(next);
    };
    return readFrom([])
      .then(setSales)
      .catch(() => setSales(null));
  }, [tools]);

  useEffect(() => {
    tools
      .db<PackageRecord[]>('products?select=*&active=eq.true&order=title')
      .then(setProducts)
      .catch(() => setProducts([]));
    tools
      .db<StaffBookingRow[]>('bookings?select=*&status=neq.cancelled&order=created_at.desc&limit=200')
      .then((rows) => {
        setBookings(rows);
        // A booking's line kept from earlier with its price left empty gets the booked price back.
        setLines((prev) =>
          prev.map((l) => {
            const price = l.price ? 0 : bookedPrice(rows, l.key);
            return price ? { ...l, price } : l;
          }),
        );
      })
      .catch(() => setBookings([]));
    void loadSales();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once when the tab opens
  }, []);

  useEffect(() => {
    if (receipt) receiptRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [receipt?.id]); // eslint-disable-line react-hooks/exhaustive-deps -- only when another receipt opens

  const matches = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (q ? products.filter((p) => `${p.title} ${p.location || ''}`.toLowerCase().includes(q)) : products).slice(0, 8);
  }, [products, search]);

  const bookingQuery = bookingSearch.trim().toLowerCase();
  const foundBookings = bookings
    .filter((b) => !bookingQuery || `${b.ref} ${b.lead_name || ''} ${b.phone || ''} ${b.product_title}`.toLowerCase().includes(bookingQuery))
    .slice(0, 8);

  // Receipts already made for a booking that is on this one. A booking's line ends with its reference.
  const bookingEnds = lines.filter((l) => l.key.startsWith('booking-')).map((l) => l.title.match(/ \([^()]+\)$/)?.[0]);
  const receipted = (sales || []).filter(
    (s) => !s.voided && s.items.some((i) => bookingEnds.some((end) => end && i.title.endsWith(end))),
  );

  // The price the customer booked at, shown under that line of the receipt.
  const bookedAt = (key: string) => {
    const price = bookedPrice(bookings, key);
    return price > 0 ? formatPKR(price) : undefined;
  };

  const subtotal = lines.reduce((sum, l) => sum + l.qty * l.price, 0);
  const off = Math.min(amountOf(discount), subtotal);
  const total = subtotal - off;
  const paid = received === null ? total : amountOf(received);
  const given = amountOf(cashGiven);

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
    setAdding(false);
    setCustomTitle('');
    setCustomPrice('');
  };

  const pickService = (service: string) => {
    setCustomTitle(service);
    priceRef.current?.querySelector('input')?.focus();
  };

  // Fills the receipt from a booking. A booking with no price yet leaves the price for staff to type.
  const pickBooking = (b: StaffBookingRow) => {
    const flight = chosenFlight(b.details?.lines || []);
    const end = ` (${b.ref})`;
    const title =
      [b.product_title, flight ? `${flight.airline} ${flight.flightNumbers}` : '', b.travel_date || '']
        .filter(Boolean)
        .join(', ')
        .slice(0, 150 - end.length) + end;
    // A flight request has no agreed price yet, so it starts at the online price the customer chose. Staff can change it.
    const price = Number(b.amount) || (flight ? amountOf(flight.price) : 0);
    // An unfinished receipt for someone else is dropped whole: its items, discount, note and part payment
    // must not end up on this customer's receipt.
    const sameCustomer = (b.phone || '') === phone && (!!phone || (b.lead_name || '') === name);
    if (!sameCustomer && (name || phone)) {
      setDraft(EMPTY);
      setCashGiven('');
      setCustomTitle('');
    }
    set({ name: b.lead_name || '', phone: b.phone || '' });
    setCustomPrice('');
    const parts = partsOf(b);
    if (parts.length) {
      // A package the customer built: one line per part. A part with no price yet waits for staff to type it.
      setLines((prev) => [
        ...prev,
        ...parts
          .map((p, i) => ({
            key: `booking-${b.id}-part-${i}`,
            title: p.title.slice(0, 150 - end.length) + end,
            qty: 1,
            price: p.price,
          }))
          .filter((line) => !prev.some((l) => l.key === line.key)),
      ]);
    } else if (price > 0) {
      setLines((prev) =>
        prev.some((l) => l.key === `booking-${b.id}`) ? prev : [...prev, { key: `booking-${b.id}`, title, qty: 1, price }],
      );
    } else {
      setCustomTitle(title);
      priceRef.current?.querySelector('input')?.focus();
    }
  };

  // A booking sent from the Bookings tab is filled in once, as soon as this tab opens.
  useEffect(() => {
    let row: StaffBookingRow | null = null;
    try {
      row = JSON.parse(window.sessionStorage.getItem(POS_PICK_KEY) || 'null') as StaffBookingRow | null;
      window.sessionStorage.removeItem(POS_PICK_KEY);
    } catch {
      row = null;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the sent booking lives in the browser, so it is read after the page is shown
    if (row?.id) pickBooking(row);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only once, when the tab opens
  }, []);

  const clear = () => {
    setAdding(false);
    setDraft(EMPTY);
    setCashGiven('');
    setCustomTitle('');
    setCustomPrice('');
  };

  const sell = () => {
    if (busy) return;
    void tools.run(async () => {
      if (!lines.length) throw new Error('Add something to the receipt first.');
      if (lines.some((l) => !l.price)) throw new Error('Enter a price for every item, or remove the item.');
      if (total <= 0) throw new Error('The discount is as much as the whole price. Check the discount.');
      if (received === '') throw new Error('Enter the amount received, or choose “Pay later”.');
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

  const takePayment = async (sale: Sale, amount: number, how: string) => {
    let ok = false;
    await tools.run(async () => {
      if (!amount) throw new Error('Enter the amount received.');
      const updated = await tools.db<Sale>('rpc/pos_receive_payment', {
        method: 'POST',
        body: { p_id: sale.id, p_amount: amount, p_method: how },
      });
      ok = true;
      setReceipt(updated);
      await loadSales();
      tools.saved('Payment added.');
    });
    return ok;
  };

  const voidSale = (sale: Sale, reason: string) =>
    void tools.run(async () => {
      await tools.db('rpc/pos_void_sale', {
        method: 'POST',
        body: { p_id: sale.id, p_reason: reason },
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
  let soldToday = 0;
  for (const s of sales || []) {
    if (s.voided) continue;
    owed += s.total - s.paid;
    if (pakistanDay(s.created_at) === today) soldToday++;
    for (const p of s.payments) {
      if (pakistanDay(p.at) === today) takings[p.method] = (takings[p.method] || 0) + Number(p.amount);
    }
  }
  const takenToday = Object.values(takings).reduce((a, b) => a + b, 0);

  const q = find.trim().toLowerCase();
  const listed = (sales || []).filter((s) => {
    if (filter === 'Today' && pakistanDay(s.created_at) !== today) return false;
    if (filter === 'Owes money' && (s.voided || s.paid >= s.total)) return false;
    if (filter === 'Cancelled' && !s.voided) return false;
    return !q || `${s.receipt_no} ${s.customer_name || ''} ${s.customer_phone || ''}`.toLowerCase().includes(q);
  });

  return (
    <div className="pos">
      <div className="pos-chips pos-views">
        <button type="button" aria-pressed={view === 'new'} onClick={() => { setReceipt(null); setView('new'); }}>
          New receipt
        </button>
        <button type="button" aria-pressed={view === 'sales'} onClick={() => { setReceipt(null); setView('sales'); }}>
          Past receipts
        </button>
      </div>

      <div ref={receiptRef} className="pos-receipt-spot">
        {receipt ? (
          <PosReceipt
            key={receipt.id}
            sale={receipt}
            onClose={() => setReceipt(null)}
            mayTakePayment={tools.can('receipts')}
            mayCancel={tools.can('cancel')}
            onPayment={(amount, how) => takePayment(receipt, amount, how)}
            onCancelSale={(reason) => voidSale(receipt, reason)}
          />
        ) : null}
      </div>

      {/* An open receipt takes the screen; the form or list comes back with Done. */}
      {receipt ? null : view === 'new' ? (
        <section className="box pos-new">
          <p className="note">
            {tools.can('receipts') ? 'Received today' : 'Received today on your receipts'}: <b>{formatPKR(takenToday)}</b>
          </p>
          <h3>1. What is it for?</h3>
          {lines.length ? (
            <ul className="pos-cart">
              {lines.map((l) => (
                <li
                  key={l.key}
                  onBlur={() => {
                    // A price box left empty goes back to the price the customer booked at.
                    const booked = bookedAt(l.key);
                    if (!l.price && booked) editLine(l.key, { price: amountOf(booked) });
                  }}
                >
                  <span className="pos-item">{l.title}</span>
                  <div className="pos-qty">
                    <button type="button" aria-label={`One less ${l.title}`} disabled={l.qty <= 1} onClick={() => editLine(l.key, { qty: l.qty - 1 })}>
                      −
                    </button>
                    <span aria-live="polite">{l.qty}</span>
                    <button type="button" aria-label={`One more ${l.title}`} disabled={l.qty >= 100} onClick={() => editLine(l.key, { qty: l.qty + 1 })}>
                      +
                    </button>
                  </div>
                  <MoneyInput
                    value={l.price ? withCommas(l.price) : ''}
                    placeholder="Price"
                    onChange={(v) => editLine(l.key, { price: amountOf(v) })}
                    ariaLabel={`Price each of ${l.title}`}
                  />
                  <b>{l.price ? formatPKR(l.qty * l.price) : '—'}</b>
                  <button type="button" className="textlink mini" aria-label={`Remove ${l.title}`} onClick={() => setLines((prev) => prev.filter((x) => x.key !== l.key))}>
                    Remove
                  </button>
                  {bookedAt(l.key) || !l.price ? (
                    <div className="pos-booked">
                      {bookedAt(l.key) ? <span>Customer booked at {bookedAt(l.key)}</span> : null}
                      {!l.price ? (
                        <p className="error" role="status">
                          Enter a price, or remove this item.
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
          {receipted.map((s) => (
            <p className="error" role="alert" key={s.id}>
              This booking already has receipt {s.receipt_no} ({formatPKR(s.total)}). Check Past receipts before you make another.
            </p>
          ))}
          {lines.length && !adding && !customTitle ? (
            <p>
              <button type="button" className="btn ghost" onClick={() => setAdding(true)}>
                + Add another item
              </button>
            </p>
          ) : (
            <>
          {lines.length ? (
            <div className="pos-sub">
              <span>Add another item</span>
              <button
                type="button"
                className="textlink mini"
                onClick={() => {
                  setAdding(false);
                  setCustomTitle('');
                  setCustomPrice('');
                }}
              >
                Cancel
              </button>
            </div>
          ) : null}
          <div className="pos-chips">
            {SERVICES.map((s) => (
              <button type="button" key={s} aria-pressed={customTitle === s} onClick={() => pickService(s)}>
                {s}
              </button>
            ))}
          </div>
          <form className="pos-custom" onSubmit={addCustom}>
            <label>
              Item
              <input value={customTitle} onChange={(e) => setCustomTitle(e.target.value)} placeholder="Air ticket KHI to DXB" maxLength={150} />
            </label>
            <label ref={priceRef}>
              Price
              <MoneyInput value={customPrice} onChange={setCustomPrice} ariaLabel="Price of item" />
            </label>
            <button type="submit" className="btn ghost" disabled={!customTitle.trim() || !customPrice}>
              Add
            </button>
          </form>
          <details className="pos-more">
            <summary>Or pick a customer’s booking</summary>
            <label>
              Find a booking
              <input type="search" value={bookingSearch} onChange={(e) => setBookingSearch(e.target.value)} placeholder="Name, phone or reference" />
            </label>
            <div className="pos-products">
              {foundBookings.map((b) => (
                <button
                  type="button"
                  key={b.id}
                  onClick={(e) => {
                    e.currentTarget.closest('details')?.removeAttribute('open');
                    pickBooking(b);
                  }}
                >
                  <span>
                    {b.lead_name || 'No name'}, {b.product_title}
                    <small>
                      {b.ref} · {statusWords(b.status)}
                    </small>
                  </span>
                  <b>{Number(b.amount) > 0 ? formatPKR(b.amount) : (!partsOf(b).length && chosenFlight(b.details?.lines || [])?.price) || 'No price yet'}</b>
                </button>
              ))}
              {!foundBookings.length ? <p className="note">{bookings.length ? 'No booking matches.' : 'No bookings yet.'}</p> : null}
            </div>
          </details>
          <details className="pos-more">
            <summary>Or pick one of our packages</summary>
            <label>
              Find a package
              <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Baku, Umrah, visa…" />
            </label>
            <div className="pos-products">
              {matches.map((p) => (
                <button type="button" key={p.id} onClick={() => {
                    add(p.title, Number(p.price));
                    setAdding(false);
                  }}>
                  <span>{p.title}</span>
                  <b>{formatPKR(p.price)}</b>
                </button>
              ))}
              {!matches.length ? <p className="note">No package matches.</p> : null}
            </div>
          </details>
            </>
          )}

          <h3>2. Customer</h3>
          <div className="two">
            <label>
              Name
              <input value={name} onChange={(e) => set({ name: e.target.value })} maxLength={100} />
            </label>
            <label>
              Phone
              <input type="tel" value={phone} onChange={(e) => set({ phone: e.target.value })} maxLength={30} />
            </label>
          </div>

          <h3>3. Payment</h3>
          <div className="pos-chips">
            {METHODS.map((m) => (
              <button type="button" key={m} aria-pressed={method === m} onClick={() => set({ method: m })}>
                {m}
              </button>
            ))}
          </div>
          <div className="pos-chips">
            <button type="button" aria-pressed={received === null} onClick={() => set({ received: null })}>
              Paid in full
            </button>
            <button type="button" aria-pressed={received !== null && received !== '0'} onClick={() => set({ received: '' })}>
              Part paid
            </button>
            <button type="button" aria-pressed={received === '0'} onClick={() => set({ received: '0' })}>
              Pay later
            </button>
          </div>
          {received !== null && received !== '0' ? (
            <label>
              Amount received now
              <MoneyInput value={received} onChange={(v) => set({ received: v })} ariaLabel="Amount received" />
            </label>
          ) : null}

          {method === 'Cash' && paid > 0 ? (
            <div className="pos-change">
              <label>
                Cash given by customer
                <MoneyInput value={cashGiven} onChange={setCashGiven} ariaLabel="Cash given by customer" />
              </label>
              {given ? (
                <p aria-live="polite">
                  {given >= paid ? 'Give back ' : 'Short by '}
                  <b>{formatPKR(Math.abs(given - paid))}</b>
                </p>
              ) : null}
            </div>
          ) : null}
          <label>
            Discount (PKR), if any
            <MoneyInput value={discount} onChange={(v) => set({ discount: v })} ariaLabel="Discount" />
          </label>
          {subtotal > 0 && total <= 0 ? (
            <p className="error" role="status">
              The discount is as much as the whole price. Check the discount.
            </p>
          ) : null}
          <details className="pos-more">
            <summary>Add a note</summary>
            <label>
              Note on the receipt
              <input value={note} onChange={(e) => set({ note: e.target.value })} maxLength={300} />
            </label>
          </details>

          <p className="pos-total">
            Total <b>{formatPKR(total)}</b>
            {off > 0 ? <small>after {formatPKR(off)} discount</small> : null}
            {total > paid ? <span>Balance {formatPKR(total - paid)}</span> : null}
          </p>
          <div className="actions">
            <button type="button" className="btn ghost" onClick={clear}>
              Clear
            </button>
            <button type="button" className="btn" onClick={sell} disabled={busy || total <= 0 || lines.some((l) => !l.price)}>
              {busy ? 'Saving…' : 'Make receipt'}
            </button>
          </div>
        </section>
      ) : (
        <>
          <div className="pos-summary">
            <div>
              <span>Received today</span>
              <b>{formatPKR(takenToday)}</b>
            </div>
            <div>
              <span>Sales today</span>
              <b>{soldToday}</b>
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

          <section className="box">
            <h3>Past receipts</h3>
            {sales === null ? (
              <p className="note">Sales could not be loaded.</p>
            ) : !sales.length ? (
              <p className="note">No sales yet.</p>
            ) : (
              <>
                <label>
                  Find a sale
                  <input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Receipt number, name or phone" />
                </label>
                <div className="pos-chips">
                  {FILTERS.map((f) => (
                    <button type="button" key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>
                      {f}
                    </button>
                  ))}
                </div>
                {!listed.length ? <p className="note">No sale matches.</p> : null}
                <ul className="pos-sales">
                  {listed.slice(0, shown).map((s) => (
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
                <div className="actions">
                  {listed.length > shown ? (
                    <button type="button" className="btn ghost" onClick={() => setShown((n) => n + 20)}>
                      Show more
                    </button>
                  ) : null}
                  <button type="button" className="btn ghost" onClick={() => downloadCsv(listed)} disabled={!listed.length}>
                    Download list (Excel)
                  </button>
                </div>
              </>
            )}
          </section>
        </>
      )}
    </div>
  );
}
