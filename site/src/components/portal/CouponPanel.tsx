'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { formatShortDate, todayIso } from '@/lib/site';
import { DateField } from '../Calendar';
import type { PortalTools } from './types';

interface CouponRow {
  code: string;
  percent: number;
  active: boolean;
  expires_on: string | null;
}

/** Staff make coupon codes here and switch them off when an offer ends. */
export function CouponPanel({ tools }: { tools: PortalTools }) {
  const [rows, setRows] = useState<CouponRow[] | null>(null);
  const [problem, setProblem] = useState('');

  const load = useCallback(
    () => tools.db<CouponRow[]>('coupons?select=code,percent,active,expires_on&order=created_at.desc'),
    [tools],
  );

  useEffect(() => {
    let live = true;
    load()
      .then((r) => live && setRows(r))
      .catch(() => live && setRows(null));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once
  }, []);

  // The local test database has no coupons.
  if (process.env.NEXT_PUBLIC_APP_MODE === 'local') return null;

  const add = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const code = String(data.get('code') || '').trim().toUpperCase();
    if (!/^[A-Z0-9]{3,20}$/.test(code)) return setProblem('Use 3 to 20 letters or numbers, with no spaces.');
    if (rows?.some((r) => r.code === code)) return setProblem('That code already exists.');
    setProblem('');
    void tools.run(async () => {
      await tools.change('coupons', 'POST', {
        code,
        percent: Number(data.get('percent')),
        expires_on: data.get('expires_on') || null,
      });
      form.reset();
      setRows(await load());
    });
  };

  const toggle = (row: CouponRow) =>
    void tools.run(async () => {
      await tools.change(`coupons?code=eq.${row.code}`, 'PATCH', { active: !row.active });
      setRows(await load());
    });

  return (
    <details className="box coupon-panel">
      <summary>Coupon codes{rows ? ` (${rows.filter((r) => r.active).length} on)` : ''}</summary>
      <form className="coupon-add" onSubmit={add}>
        <label>
          Code
          <input name="code" required maxLength={20} placeholder="EID10" autoCapitalize="characters" />
        </label>
        <label>
          Percent off
          <input name="percent" type="number" required min={1} max={90} placeholder="10" />
        </label>
        <label>
          Last day (optional)
          <DateField name="expires_on" min={todayIso()} placeholder="No end date" />
        </label>
        <button type="submit" className="btn">
          + Add code
        </button>
      </form>
      {problem ? (
        <p className="error" role="alert">
          {problem}
        </p>
      ) : null}
      {rows?.length ? (
        <ul className="coupon-list">
          {rows.map((r) => (
            <li key={r.code}>
              <span>
                <b>{r.code}</b> {r.percent}% off
                {r.expires_on ? ` · until ${formatShortDate(r.expires_on)}` : ''}
                {r.expires_on && r.expires_on < todayIso() ? ' (ended)' : ''}
              </span>
              <button type="button" className="btn ghost" onClick={() => toggle(r)}>
                {r.active ? 'Turn off' : 'Turn on'}
              </button>
            </li>
          ))}
        </ul>
      ) : rows ? (
        <p className="note">No codes yet.</p>
      ) : null}
    </details>
  );
}
