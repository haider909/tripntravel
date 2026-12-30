'use client';

import { useEffect, useState } from 'react';
import type { PortalTools } from './types';

export type TodayTarget = { tab: 'requests' | 'bookings' | 'tasks'; filter?: string };

interface Count {
  label: string;
  value: number;
  target: TodayTarget;
}

/** What needs doing now. Each box opens its list. */
export function TodayPanel({
  tools,
  email,
  changed,
  onOpen,
}: {
  tools: PortalTools;
  email: string;
  /** Changes when a new request or payment arrives, so the counts are read again. */
  changed: string;
  onOpen: (target: TodayTarget) => void;
}) {
  const [counts, setCounts] = useState<Count[] | null>(null);
  const { db, run } = tools;

  useEffect(() => {
    let live = true;
    void run(async () => {
      const [requests, bookings, offers, tasks] = await Promise.all([
        db<Array<{ id: string }>>('quote_requests?select=id&status=eq.new&limit=200'),
        db<Array<{ id: string; status: string }>>(
          'bookings?select=id,status&status=in.(quote_requested,pending_payment,payment_review)&limit=500',
        ),
        db<Array<{ booking_id: string; options: unknown[] | null }>>(
          'booking_offers?select=booking_id,options&order=updated_at.desc&limit=500',
        ).catch(() => []),
        db<Array<{ assignee: string | null; status: string }>>('staff_tasks?select=assignee,status&status=neq.done&limit=500'),
      ]);
      if (!live) return;
      // A booking with options already sent is waiting on the customer, not on us.
      const priced = new Set(offers.filter((o) => o.options?.length).map((o) => o.booking_id));
      const inStatus = (status: string) => bookings.filter((b) => b.status === status);
      setCounts([
        { label: 'New requests', value: requests.length, target: { tab: 'requests', filter: 'new' } },
        { label: 'Payments to check', value: inStatus('payment_review').length, target: { tab: 'bookings', filter: 'payment_review' } },
        { label: 'Prices to send', value: inStatus('quote_requested').filter((b) => !priced.has(b.id)).length, target: { tab: 'bookings', filter: 'quote_requested' } },
        { label: 'Waiting for payment', value: inStatus('pending_payment').length, target: { tab: 'bookings', filter: 'pending_payment' } },
        { label: 'My open tasks', value: tasks.filter((t) => t.status !== 'done' && (!t.assignee || t.assignee === email)).length, target: { tab: 'tasks' } },
      ]);
    });
    return () => {
      live = false;
    };
  }, [db, run, email, changed]);

  if (!counts) return <p className="note" role="status">Loading…</p>;
  return (
    <div className="today-grid">
      {counts.map((c) => (
        <button key={c.label} type="button" className={c.value ? 'today-box due' : 'today-box'} onClick={() => onOpen(c.target)}>
          <b>{c.value}</b>
          <span>{c.label}</span>
        </button>
      ))}
    </div>
  );
}
