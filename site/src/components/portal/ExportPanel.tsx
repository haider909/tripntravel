'use client';

import React, { useState } from 'react';
import { todayIso } from '@/lib/site';
import { makeXlsx, type Sheet } from '@/lib/xlsx';
import type { PortalTools } from './types';

type Row = Record<string, unknown>;

// One sheet for each. Bank details, chat messages and passwords are never part of the file.
const TABLES: ReadonlyArray<readonly [string, string]> = [
  ['Requests', 'quote_requests?select=*&order=created_at.desc'],
  ['Bookings', 'bookings?select=*&order=created_at.desc'],
  ['Booking prices', 'booking_offers?select=*&order=updated_at.desc'],
  ['Receipts', 'pos_sales?select=*&order=created_at.desc'],
  ['Packages', 'products?select=*&order=created_at.desc'],
  ['Tasks', 'staff_tasks?select=*&order=created_at.desc'],
  ['Reviews', 'reviews?select=*&order=created_at.desc'],
  ['Coupons', 'coupons?select=*&order=created_at.desc'],
];

// Internal codes and file locations mean nothing in Excel, and a ticket link opens a private ticket.
const LEFT_OUT = new Set(['id', 'user_id', 'receipt_path', 'ticket_path', 'ticket_files', 'ticket_link', 'payment_instructions', 'booking_id', 'photo', 'posterSize', 'seats_taken']);

function words(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (Array.isArray(value)) return value.map(words).join('; ');
  if (typeof value === 'object') {
    return Object.entries(value)
      .filter(([key]) => !LEFT_OUT.has(key))
      .map(([key, v]) => `${key}: ${words(v)}`)
      .join(', ');
  }
  const text = String(value);
  // Stored times such as "2026-12-13T17:00:00+00:00" are shown as Pakistan time.
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(text) && !Number.isNaN(Date.parse(text))) {
    return new Date(text).toLocaleString('en-GB', { timeZone: 'Asia/Karachi', dateStyle: 'medium', timeStyle: 'short' });
  }
  return text;
}

const title = (key: string) => key.charAt(0).toUpperCase() + key.slice(1).replaceAll('_', ' ');

function sheet(name: string, rows: Row[]): Sheet {
  const keys = [...new Set(rows.flatMap((r) => Object.keys(r)))].filter((k) => !LEFT_OUT.has(k));
  if (!keys.length) return { name, rows: [['Nothing yet']] };
  return {
    name,
    rows: [keys.map(title), ...rows.map((r) => keys.map((k) => (typeof r[k] === 'number' ? (r[k] as number) : words(r[k]))))],
  };
}

export function ExportPanel({ tools }: { tools: PortalTools }) {
  const [busy, setBusy] = useState(false);

  // Read in pages of 1000, so nothing is left behind.
  const readAll = async (path: string) => {
    const all: Row[] = [];
    for (;;) {
      const rows = await tools.db<Row[]>(`${path}&limit=1000&offset=${all.length}`);
      // Stop if a backend ignores the offset and sends the same page again.
      if (all.length && rows[0] && JSON.stringify(rows[0]) === JSON.stringify(all[0])) return all;
      all.push(...rows);
      if (rows.length < 1000 || all.length >= 50000) return all;
    }
  };

  const download = () => {
    if (busy) return;
    setBusy(true);
    void tools
      .run(async () => {
        const read = await Promise.all(TABLES.map(([, path]) => readAll(path).catch(() => null)));
        if (read.every((rows) => rows === null)) throw new Error('The data could not be read. Please try again.');

        // A price row is matched to its booking by the reference the customer knows.
        const refs = new Map((read[1] ?? []).map((b) => [b.id, b.ref]));
        const sheets = TABLES.map(([name], i): Sheet => {
          const rows = read[i];
          if (!rows) return { name, rows: [['This could not be loaded']] };
          if (name !== 'Booking prices') return sheet(name, rows);
          return sheet(name, rows.map(({ booking_id, ...rest }) => ({ booking: refs.get(booking_id) ?? '', ...rest })));
        });

        const url = URL.createObjectURL(makeXlsx(sheets));
        const a = document.createElement('a');
        a.href = url;
        a.download = `tripntravel-data-${todayIso()}.xlsx`;
        a.click();
        // Some browsers start the download a moment after the click.
        window.setTimeout(() => URL.revokeObjectURL(url), 10000);

        await tools.log('all data downloaded');
        const missing = TABLES.filter((_, i) => !read[i]).map(([name]) => name);
        tools.saved(missing.length ? `Downloaded, but could not load: ${missing.join(', ')}.` : 'Excel file downloaded.');
      })
      .finally(() => setBusy(false));
  };

  return (
    <section className="box">
      <h3>All data in Excel</h3>
      <p className="note">
        Requests, bookings, prices, receipts, packages, tasks, reviews and coupons, one sheet each. The file holds customers’
        names and phone numbers, so keep it private.
      </p>
      <button type="button" className="btn" onClick={download} disabled={busy}>
        {busy ? 'Preparing…' : 'Download all data'}
      </button>
    </section>
  );
}
