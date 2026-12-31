'use client';

import { useEffect, useState } from 'react';
import { pricedBookings } from './pricedBookings';
import { can } from '@/lib/staff-roles';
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
  const { db, run, person } = tools;

  useEffect(() => {
    let live = true;
    const sees = can(person, 'seeBookings');
    void run(async () => {
      const [requests, bookings, tasks] = await Promise.all([
        !sees ? [] : db<Array<{ id: string }>>('quote_requests?select=id&status=eq.new&limit=200'),
        !sees ? [] : db<Array<{ id: string; status: string }>>(
          'bookings?select=id,status&status=in.(quote_requested,pending_payment,payment_review)&limit=500',
        ),
        db<Array<{ assignee: string | null; status: string }>>('staff_tasks?select=assignee,status&status=neq.done&limit=500'),
      ]);
      // A booking with options already sent is waiting on the customer, not on us.
      const priced = await pricedBookings(db, bookings.filter((b) => b.status === 'quote_requested').map((b) => b.id));
      if (!live) return;
      const inStatus = (status: string) => bookings.filter((b) => b.status === status);
      const mine: Count = { label: 'My open tasks', value: tasks.filter((t) => t.status !== 'done' && (!t.assignee || t.assignee === email)).length, target: { tab: 'tasks' } };
      if (!sees) return setCounts([mine]);
      setCounts([
        { label: 'New requests', value: requests.length, target: { tab: 'requests', filter: 'new' } },
        { label: 'Payments to check', value: inStatus('payment_review').length, target: { tab: 'bookings', filter: 'payment_review' } },
        { label: 'Prices to send', value: inStatus('quote_requested').filter((b) => !priced.has(b.id)).length, target: { tab: 'bookings', filter: 'quote_requested' } },
        { label: 'Waiting for payment', value: inStatus('pending_payment').length, target: { tab: 'bookings', filter: 'pending_payment' } },
        mine,
      ]);
    });
    return () => {
      live = false;
    };
  }, [db, run, person, email, changed]);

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
