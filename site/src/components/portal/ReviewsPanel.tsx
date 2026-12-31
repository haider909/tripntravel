'use client';

import React, { useEffect, useRef, useState } from 'react';
import { refreshSite } from './refreshSite';
import type { PortalTools } from './types';

interface Row {
  id: string;
  name: string;
  product_title: string | null;
  rating: number;
  body: string;
  photo: string | null;
  show_photo: boolean;
  approved: boolean;
  bookings: { ref: string } | null;
}

const PAGE = 50;

export function ReviewsPanel({ tools }: { tools: PortalTools }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [more, setMore] = useState(false);
  const shown = useRef(PAGE);

  const load = () =>
    tools
      .db<Row[]>(`reviews?select=id,name,product_title,rating,body,photo,show_photo,approved,bookings(ref)&order=approved,created_at.desc&limit=${shown.current + 1}`)
      .then((all) => {
        setMore(all.length > shown.current);
        setRows(all.slice(0, shown.current));
      })
      .catch(() => setRows(null));

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once
  }, []);

  const setApproved = (r: Row, approved: boolean) =>
    void tools.run(async () => {
      await tools.change(`reviews?id=eq.${r.id}&select=id`, 'PATCH', { approved });
      await tools.finishTasks(r.bookings?.ref, 'review');
      await refreshSite(tools);
      await load();
      tools.saved(approved ? 'Review published.' : 'Review hidden.');
    });

  const setShowPhoto = (r: Row, show_photo: boolean) =>
    void tools.run(async () => {
      await tools.change(`reviews?id=eq.${r.id}&select=id`, 'PATCH', { show_photo });
      await refreshSite(tools);
      await load();
      tools.saved(show_photo ? 'Picture will show on the website.' : 'Picture hidden from the website.');
    });

  const waiting = rows?.filter((r) => !r.approved).length || 0;

  return (
    <details className="box newsletter-panel" open={!tools.can('packages') || undefined}>
      <summary>Customer reviews{waiting ? ` (${waiting} waiting for approval)` : ''}</summary>
      {!rows ? (
        <p className="note">Reviews could not be loaded.</p>
      ) : !rows.length ? (
        <p className="note">No reviews yet. Customers can write one after their booking is confirmed.</p>
      ) : (
        rows.map((r) => (
          <div className="review-row" key={r.id}>
            {r.photo ? <img className="review-face" src={r.photo} alt="Customer photo" /> : null}
            <p>
              <b>{r.name}</b> · {r.rating}/5 · {r.product_title}
              {r.approved ? ' · on the website' : ' · waiting'}
              {r.show_photo ? '' : ' · picture hidden'}
            </p>
            <p className="pre">{r.body}</p>
            <div className="actions">
              <button type="button" className="btn ghost" onClick={() => setShowPhoto(r, !r.show_photo)}>
                {r.show_photo ? 'Hide picture' : 'Show picture'}
              </button>
              <button type="button" className={r.approved ? 'btn ghost' : 'btn'} onClick={() => setApproved(r, !r.approved)}>
                {r.approved ? 'Hide review' : 'Publish review'}
              </button>
            </div>
          </div>
        ))
      )}
      {rows && more ? (
        <button
          type="button"
          className="btn ghost"
          onClick={() => {
            shown.current += PAGE;
            void load();
          }}
        >
          Show more reviews
        </button>
      ) : null}
    </details>
  );
}
