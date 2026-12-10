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
  photo: string | null;
  approved: boolean;
}

export function ReviewsPanel({ tools }: { tools: PortalTools }) {
  const [confirm, confirmDialog] = useConfirm();
  const [rows, setRows] = useState<Row[] | null>(null);

  const load = () =>
    tools
      .db<Row[]>('reviews?select=id,name,product_title,rating,body,photo,approved&order=approved,created_at.desc&limit=50')
      .then(setRows)
      .catch(() => setRows(null));

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once
  }, []);

  const [editing, setEditing] = useState<Row | null>(null);

  const saveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const { id, rating, photo } = editing;
    const name = editing.name.trim();
    const body = editing.body.trim();
    void tools.run(async () => {
      if (!name) throw new Error('Enter the customer name.');
      if (body.length < 10 || body.length > 600) throw new Error('The review must be 10 to 600 characters.');
      await tools.change(`reviews?id=eq.${id}&select=id`, 'PATCH', { name, rating, body, photo });
      setEditing(null);
      await load();
      tools.saved('Review saved.');
    });
  };

  const setApproved = (r: Row, approved: boolean) =>
    void tools.run(async () => {
      await tools.change(`reviews?id=eq.${r.id}&select=id`, 'PATCH', { approved });
      await load();
      tools.saved(approved ? 'Review published.' : 'Review hidden.');
    });

  const remove = (r: Row) =>
    void tools.run(async () => {
      if (!(await confirm(`Delete the review from ${r.name}? This cannot be undone.`, { confirmLabel: 'Delete review' }))) {
        return;
      }
      await tools.change(`reviews?id=eq.${r.id}&select=id`, 'DELETE');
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
        rows.map((r) =>
          editing?.id === r.id ? (
            <form className="review-row review-edit" key={r.id} onSubmit={saveEdit}>
              <label>
                Customer name
                <input value={editing.name} maxLength={40} required onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
              </label>
              <label>
                Stars
                <select value={editing.rating} onChange={(e) => setEditing({ ...editing, rating: Number(e.target.value) })}>
                  {[5, 4, 3, 2, 1].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Review
                <textarea
                  value={editing.body}
                  rows={4}
                  minLength={10}
                  maxLength={600}
                  required
                  onChange={(e) => setEditing({ ...editing, body: e.target.value })}
                />
              </label>
              {editing.photo ? (
                <div>
                  <img className="review-face" src={editing.photo} alt="Customer photo" />{' '}
                  <button type="button" className="textlink" onClick={() => setEditing({ ...editing, photo: null })}>
                    Remove photo
                  </button>
                </div>
              ) : null}
              <div className="actions">
                <button type="submit" className="btn">
                  Save
                </button>
                <button type="button" className="btn ghost" onClick={() => setEditing(null)}>
                  Cancel
                </button>
              </div>
            </form>
          ) : (
          <div className="review-row" key={r.id}>
            {r.photo ? <img className="review-face" src={r.photo} alt="Customer photo" /> : null}
            <p>
              <b>{r.name}</b> · {r.rating}/5 · {r.product_title}
              {r.approved ? ' · on the website' : ' · waiting'}
            </p>
            <p className="pre">{r.body}</p>
            <div className="actions">
              <button type="button" className={r.approved ? 'btn ghost' : 'btn'} onClick={() => setApproved(r, !r.approved)}>
                {r.approved ? 'Hide' : 'Publish'}
              </button>
              <button type="button" className="btn ghost" onClick={() => setEditing({ ...r })}>
                Edit
              </button>
              <button type="button" className="btn ghost" onClick={() => remove(r)}>
                Delete
              </button>
            </div>
          </div>
          ),
        )
      )}
    </details>
  );
}
