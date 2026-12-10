'use client';

import React, { useEffect, useState } from 'react';
import { useConfirm } from '../useConfirm';
import type { PortalTools } from './types';

interface Row {
  id: string;
  name: string;
  product_title: string | null;
  rating: number;
  body: string;
  approved: boolean;
}

export function ReviewsPanel({ tools }: { tools: PortalTools }) {
  const [confirm, confirmDialog] = useConfirm();
  const [rows, setRows] = useState<Row[] | null>(null);

  const load = () =>
    tools
      .db<Row[]>('reviews?select=id,name,product_title,rating,body,approved&order=approved,created_at.desc&limit=50')
      .then(setRows)
      .catch(() => setRows(null));

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once
  }, []);

  const setApproved = (r: Row, approved: boolean) =>
    void tools.run(async () => {
      await tools.change(`reviews?id=eq.${r.id}`, 'PATCH', { approved });
      await load();
      tools.saved(approved ? 'Review published.' : 'Review hidden.');
    });

  const remove = (r: Row) =>
    void tools.run(async () => {
      if (!(await confirm(`Delete the review from ${r.name}? This cannot be undone.`, { confirmLabel: 'Delete review' }))) {
        return;
      }
      await tools.change(`reviews?id=eq.${r.id}`, 'DELETE');
      await load();
      tools.saved('Review deleted.');
    });

  const waiting = rows?.filter((r) => !r.approved).length || 0;

  return (
    <details className="box newsletter-panel">
      {confirmDialog}
      <summary>Customer reviews{waiting ? ` (${waiting} waiting for approval)` : ''}</summary>
      {!rows ? (
        <p className="note">Reviews could not be loaded.</p>
      ) : !rows.length ? (
        <p className="note">No reviews yet. Customers can write one after their booking is confirmed.</p>
      ) : (
        rows.map((r) => (
          <div className="review-row" key={r.id}>
            <p>
              <b>{r.name}</b> · {r.rating}/5 · {r.product_title}
              {r.approved ? ' · on the website' : ' · waiting'}
            </p>
            <p className="pre">{r.body}</p>
            <div className="actions">
              <button type="button" className={r.approved ? 'btn ghost' : 'btn'} onClick={() => setApproved(r, !r.approved)}>
                {r.approved ? 'Hide' : 'Publish'}
              </button>
              <button type="button" className="btn ghost" onClick={() => remove(r)}>
                Delete
              </button>
            </div>
          </div>
        ))
      )}
    </details>
  );
}
