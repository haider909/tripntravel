'use client';

import { useState } from 'react';
import { formatDay, formatDayTime } from '@/lib/site';
import { REQUEST_STATUSES, requestStatusProblem } from '@/lib/staff-roles';
import { emailLink } from './email-link';
import { capital, words } from './labels';
import { MailTrouble } from './MailTrouble';
import type { PortalTools, QuoteRequestRow } from './types';

function timeAgo(iso: string) {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? 'yesterday' : `${days} days ago`;
}

/** One customer request, with the steps this person may take. */
export function RequestCard({
  row,
  tools,
}: {
  row: QuoteRequestRow;
  tools: PortalTools;
}) {
  const [status, setStatus] = useState(row.status);
  const [busy, setBusy] = useState(false);
  // Only the steps this person may take. A status from before this list stays selectable while it is the saved one.
  const choices = [
    ...((REQUEST_STATUSES as readonly string[]).includes(row.status) ? [] : [row.status]),
    ...REQUEST_STATUSES.filter((s) => !requestStatusProblem(tools.person, row.service, row.status, s)),
  ];

  return (
    <article className="box req-card">
      <div className="card-head">
        <div>
          <h3>{row.ref || 'No reference'}</h3>
          {row.service || row.name ? (
            <p className="req-sub">{[row.service, row.name].filter(Boolean).join(' · ')}</p>
          ) : null}
        </div>
        <span className={`badge st-${row.status}`}>{capital(words(row.status))}</span>
      </div>
      {row.ref ? <MailTrouble bookingRef={row.ref} subject={row.mail_unsent} tools={tools} /> : null}
      <p className="req-contact">
        {row.email ? <a href={`mailto:${row.email}`}>{row.email}</a> : null}
        {row.phone ? <a href={`tel:${row.phone}`}>{row.phone}</a> : null}
        {row.company ? <span>{row.company}</span> : null}
      </p>
      {row.details ? <p className="pre req-details">{row.details}</p> : null}
      <p className="note" title={formatDayTime(row.created_at)}>
        Received {timeAgo(row.created_at)} · {formatDay(row.created_at)}
      </p>
      <div className="row">
        {row.email ? (
          <a
            className="btn ghost"
            href={emailLink(
              row.email,
              `TripnTravel request${row.ref ? ` ${row.ref}` : ''}`,
              `Salam${row.name ? ` ${row.name}` : ''}. TripnTravel here, about your request${row.ref ? ` ${row.ref}` : ''}.\n\n`,
            )}
            target="_blank"
            rel="noopener"
          >
            Email customer
          </a>
        ) : null}
        {choices.length > 1 ? (
        <select
          aria-label="Status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          {choices.map((s) => (
            <option key={s} value={s}>
              {words(s)}
            </option>
          ))}
        </select>
        ) : null}
        {choices.length > 1 ? (
        <button
          type="button"
          className="btn"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            void tools
              .run(async () => {
                await tools.change(`quote_requests?id=eq.${row.id}`, 'PATCH', { status });
                await tools.log(`quote_requests status: ${status}`, row.ref || undefined);
                await tools.finishTasks(row.ref, status);
                await tools.redraw();
              })
              .finally(() => setBusy(false));
          }}
        >
          {busy ? 'Please wait…' : 'Save status'}
        </button>
        ) : null}
      </div>
    </article>
  );
}
