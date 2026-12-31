'use client';

import React, { useEffect, useState } from 'react';
import { PAY_FIELDS, payProblem, payText, type PayFields } from '@/lib/pay-details';
import { useConfirm } from '../useConfirm';
import { PayLogo } from './PayLogo';
import type { PortalTools } from './types';

export function PaymentDetailsPanel({ tools }: { tools: PortalTools }) {
  const [fields, setFields] = useState<PayFields | null>(null);
  const [savedText, setSavedText] = useState('');
  const [problem, setProblem] = useState('');
  const [confirm, confirmDialog] = useConfirm();

  useEffect(() => {
    let live = true;
    tools
      .db<Array<{ fields: PayFields }>>('payment_settings?select=fields')
      .then((rows) => {
        if (!live) return;
        setFields(rows[0]?.fields || {});
        setSavedText(payText(rows[0]?.fields || {}));
      })
      .catch(() => live && setFields(null));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once
  }, []);

  if (!fields) return null;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const wrong = payProblem(fields);
    setProblem(wrong || '');
    if (wrong) return;
    const text = payText(fields);
    if (text === savedText) return tools.saved('Nothing changed.');
    if (savedText) {
      const ok = await confirm(
        text
          ? 'Replace the saved payment details? Customers who have not paid yet see the new ones at once, and every owner gets an email.'
          : 'Remove all payment details? Customers will have nowhere to pay, and every owner gets an email.',
        { confirmLabel: text ? 'Replace' : 'Remove', danger: !text },
      );
      if (!ok) return;
    }
    void tools.run(async () => {
      await tools.db('payment_settings?on_conflict=id', {
        method: 'POST',
        prefer: 'resolution=merge-duplicates,return=minimal',
        body: { id: true, fields, details: payText(fields), updated_at: new Date().toISOString() },
      });
      setSavedText(payText(fields));
      await tools.redraw();
      tools.saved('Payment details saved.');
    });
  };

  return (
    <details className="box newsletter-panel">
      <summary>Payment details{savedText ? '' : ' (not added yet)'}</summary>
      <p className="note">
        {tools.isOwner
          ? 'Customers see these when they have to pay. Leave a box empty if you do not use it. Customers who have not paid yet get your changes too, and every owner gets an email about them.'
          : 'Customers see these when they have to pay. Only the owner can change them.'}
      </p>
      <form onSubmit={(e) => void save(e)}>
        <div className="two">
          {PAY_FIELDS.map(([key, label]) => (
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
        {payText(fields) ? (
          <>
            <p className="note">{payText(fields) === savedText ? 'Customers see this:' : 'Customers will see this. Compare it with your bank app, then save:'}</p>
            <p className="pre">{payText(fields)}</p>
          </>
        ) : null}
        {problem ? (
          <p className="error" role="alert">
            {problem}
          </p>
        ) : null}
        {tools.isOwner ? (
          <div className="actions pay-save">
            <button type="submit" className="btn">
              Save payment details
            </button>
          </div>
        ) : null}
      </form>
      {confirmDialog}
    </details>
  );
}
