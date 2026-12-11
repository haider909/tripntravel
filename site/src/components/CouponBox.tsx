'use client';

import { useState } from 'react';
import { asCustomer } from '@/lib/auth';

export interface Coupon {
  code: string;
  percent: number;
}

/** The "Coupon code" field in the checkout summary. */
export function CouponBox({ coupon, onChange }: { coupon: Coupon | null; onChange: (c: Coupon | null) => void }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  // The local test database has no coupons.
  if (process.env.NEXT_PUBLIC_APP_MODE === 'local') return null;

  if (coupon) {
    return (
      <p className="coupon-on" role="status">
        <span>
          <b>{coupon.code}</b> applied: {coupon.percent}% off
        </span>
        <button type="button" className="textlink" onClick={() => onChange(null)}>
          Remove
        </button>
      </p>
    );
  }

  const apply = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = text.trim().toUpperCase();
    if (!code) return;
    setBusy(true);
    setProblem('');
    try {
      const percent = await asCustomer<number | null>('/rest/v1/rpc/check_coupon', {
        method: 'POST',
        body: { p_code: code },
      });
      if (percent) {
        onChange({ code, percent });
        setText('');
      } else {
        setProblem('That code is not valid or has ended.');
      }
    } catch {
      setProblem('Could not check the code. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="coupon" onSubmit={(e) => void apply(e)}>
      <input
        aria-label="Coupon code"
        placeholder="Coupon code"
        maxLength={20}
        autoCapitalize="characters"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setProblem('');
        }}
      />
      <button type="submit" className="btn ghost" disabled={busy || !text.trim()}>
        {busy ? 'Checking…' : 'Apply'}
      </button>
      {problem ? (
        <span className="field-error" role="alert">
          {problem}
        </span>
      ) : null}
    </form>
  );
}
