'use client';

import React, { useEffect, useState } from 'react';
import { PayLogo } from './PayLogo';
import type { PortalTools } from './types';

const FIELDS = [
  ['bank', 'Bank name'],
  ['title', 'Account title'],
  ['account', 'Account number or IBAN'],
  ['jazzcash', 'JazzCash number'],
  ['easypaisa', 'Easypaisa number'],
  ['raast', 'Raast ID'],
] as const;

type Fields = Partial<Record<(typeof FIELDS)[number][0], string>>;

// The text customers see: one line for each box that is filled in.
const asText = (fields: Fields) =>
  FIELDS.filter(([key]) => fields[key]?.trim())
    .map(([key, label]) => `${label}: ${fields[key]!.trim()}`)
    .join('\n');

export function PaymentDetailsPanel({ tools }: { tools: PortalTools }) {
  const [fields, setFields] = useState<Fields | null>(null);

  useEffect(() => {
    let live = true;
    tools
      .db<Array<{ fields: Fields }>>('payment_settings?select=fields')
      .then((rows) => live && setFields(rows[0]?.fields || {}))
      .catch(() => live && setFields(null));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once
  }, []);

  if (!fields) return null;

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    void tools.run(async () => {
      await tools.db('payment_settings?on_conflict=id', {
        method: 'POST',
        prefer: 'resolution=merge-duplicates,return=minimal',
        body: { id: true, fields, details: asText(fields), updated_at: new Date().toISOString() },
      });
      await tools.log('payment details updated');
      await tools.redraw();
      tools.saved('Payment details saved.');
    });
  };

  return (
    <details className="box newsletter-panel">
      <summary>Payment details{asText(fields) ? '' : ' (not added yet)'}</summary>
      <p className="note">
        {tools.isOwner
          ? 'Customers see these when they have to pay. Leave a box empty if you do not use it. Orders already sent keep the details they had.'
          : 'Customers see these when they have to pay. Only the owner can change them.'}
      </p>
      <form onSubmit={save}>
        <div className="two">
          {FIELDS.map(([key, label]) => (
            <label key={key}>
              <span className="pay-label">
                {key === 'bank' || key === 'jazzcash' || key === 'easypaisa' || key === 'raast' ? <PayLogo method={key} /> : null}
                {label}
              </span>
              <input
                maxLength={80}
                readOnly={!tools.isOwner}
                value={fields[key] || ''}
                onChange={(e) => setFields({ ...fields, [key]: e.target.value })}
              />
            </label>
          ))}
        </div>
        {tools.isOwner ? (
          <div className="actions">
            <button type="submit" className="btn">
              Save payment details
            </button>
          </div>
        ) : null}
      </form>
    </details>
  );
}
