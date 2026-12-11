'use client';

import { useState } from 'react';
import type { Rates } from '@/lib/umrah-info.server';
import { formatPKR, formatShortDate } from '@/lib/site';

const CURRENCIES = [
  ['SAR', 'Saudi riyal'],
  ['AED', 'UAE dirham'],
  ['USD', 'US dollar'],
] as const;

export function CurrencyConverter({ rates }: { rates: Rates }) {
  const [amount, setAmount] = useState('100');
  const [from, setFrom] = useState<keyof Rates['perUnit']>('SAR');
  const rupees = Math.round((Number(amount) || 0) * rates.perUnit[from]);

  return (
    <div className="box">
      <h3>Money in rupees</h3>
      <div className="two">
        <label>
          Amount
          <input inputMode="decimal" maxLength={10} value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} />
        </label>
        <label>
          Currency
          <select value={from} onChange={(e) => setFrom(e.target.value as keyof Rates['perUnit'])}>
            {CURRENCIES.map(([code, name]) => (
              <option key={code} value={code}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="converted" role="status">
        About <b>{formatPKR(rupees)}</b>
      </p>
      <p className="note">
        Market rate on {formatShortDate(rates.updated)}. Money changers charge a little more.{' '}
        <a href="https://www.exchangerate-api.com" target="_blank" rel="noopener">
          Rates By Exchange Rate API
        </a>
      </p>
    </div>
  );
}
