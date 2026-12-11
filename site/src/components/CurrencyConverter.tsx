'use client';

import { useState } from 'react';
import type { Rates } from '@/lib/umrah-info.server';
import { formatShortDate } from '@/lib/site';

const CURRENCIES = [
  ['SAR', 'Saudi riyal', 'SR'],
  ['AED', 'UAE dirham', 'AED'],
  ['USD', 'US dollar', '$'],
] as const;

export function CurrencyConverter({ rates }: { rates: Rates }) {
  const [amount, setAmount] = useState('100');
  const [from, setFrom] = useState<keyof Rates['perUnit']>('SAR');
  const rupees = Math.round((Number(amount) || 0) * rates.perUnit[from]);
  const sign = CURRENCIES.find(([code]) => code === from)![2];

  return (
    <div className="box">
      <h3>Money in rupees</h3>
      <div className="two">
        <label>
          Amount
          <span className="money-in">
            <span aria-hidden="true">{sign}</span>
            <input inputMode="decimal" maxLength={10} value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, '').replace(/^(\d*\.\d*)\..*$/, '$1'))} />
          </span>
        </label>
        <label>
          Currency
          <select value={from} onChange={(e) => setFrom(e.target.value as keyof Rates['perUnit'])}>
            {CURRENCIES.map(([code, name, symbol]) => (
              <option key={code} value={code}>
                {name} ({symbol})
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="converted" role="status">
        {sign} {(Number(amount) || 0).toLocaleString('en-PK')} is about <b>Rs {rupees.toLocaleString('en-PK')}</b>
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
