'use client';

import { useEffect, useRef } from 'react';
import { todayIso } from '@/lib/site';
import { DateField } from '../Calendar';
import { ActionIcon } from '../Icons';
import type { useConfirm } from '../useConfirm';
import { shortName } from './chat-shared';
import { capital } from './labels';
import { RequestCard } from './RequestCard';
import { StaffBookingCard } from './StaffBookingCard';
import type { PortalTools, QuoteRequestRow, StaffBookingOffer, StaffBookingRow, StaffTaskRow } from './types';

type Confirm = ReturnType<typeof useConfirm>[0];

/** The booking or request a task is about, opened above the board. */
export interface OpenedWork {
  /** The reference these belong to, so an earlier booking never shows under a new one. */
  ref: string;
  booking?: StaffBookingRow;
  offer?: StaffBookingOffer | null;
  offersReady: boolean;
  lastInstructions: string;
  enquiry?: QuoteRequestRow;
}

const TASK_COLUMNS: ReadonlyArray<readonly [StaffTaskRow['status'], string]> = [
  ['todo', 'To do'],
  ['doing', 'Pending'],
  ['done', 'Done'],
];
const PRIORITIES = ['normal', 'high', 'low'] as const;

function TaskCard({
  task: t,
  tools,
  confirm,
  seesBookings,
  openedRef,
  onOpenRef,
}: {
  task: StaffTaskRow;
  tools: PortalTools;
  confirm: Confirm;
  seesBookings: boolean;
  openedRef: string | null;
  onOpenRef: (ref: string | null) => void;
}) {
  const late = Boolean(t.due && t.due < todayIso() && t.status !== 'done');
  const refMatch = /TT-[A-Z0-9]{6}/.exec(`${t.ref || ''} ${t.title}`.toUpperCase())?.[0];

  const move = (nextId: StaffTaskRow['status'], nextLabel: string) =>
    void tools.run(async () => {
      if (
        nextId === 'done' &&
        t.title.startsWith('Send price: ') &&
        t.ref &&
        /^TT-[A-Z0-9]{6}$/.test(t.ref)
      ) {
        const [booking] = await tools.db<Array<{ id: string; status: string }>>(
          `bookings?select=id,status&ref=eq.${t.ref}`,
        );
        const offers =
          booking?.status === 'quote_requested'
            ? await tools
                .db<Array<{ options: unknown[] | null }>>(`booking_offers?select=options&booking_id=eq.${booking.id}`)
                .catch(() => [])
            : null;
        if (
          offers &&
          !offers[0]?.options?.length &&
          !(await confirm(
            'No price has been sent for this booking, so it stays on the Bookings badge. Mark the task done anyway?',
            { confirmLabel: 'Mark done', danger: false },
          ))
        ) {
          return;
        }
      }
      await tools.change(`staff_tasks?id=eq.${t.id}`, 'PATCH', { status: nextId });
      tools.saved(`Task moved to ${nextLabel}`);
      if (nextId === 'done' && openedRef && t.title.includes(openedRef)) onOpenRef(null);
      await tools.redraw();
    });

  return (
    <article className="task">
      <b>{t.title}</b>
      <div className="task-meta">
        {t.priority && t.priority !== 'normal' ? (
          <span className={`badge ${t.priority === 'high' ? 'high' : 'off'}`}>{capital(t.priority)}</span>
        ) : null}
        {t.assignee ? <span>{shortName(t.assignee)}</span> : null}
        {t.due ? (
          <span className={late ? 'late' : undefined}>
            {late ? 'Overdue ' : 'Due '}
            {t.due}
          </span>
        ) : null}
      </div>
      <div className="row">
        {refMatch && seesBookings ? (
          <button
            type="button"
            className="chip"
            onClick={() => onOpenRef(refMatch)}
          >
            Do it
          </button>
        ) : null}
        {TASK_COLUMNS.filter(([id]) => id !== t.status).map(
          ([nextId, nextLabel]) => (
            <button
              key={nextId}
              type="button"
              className="chip"
              onClick={() => move(nextId, nextLabel)}
            >
              → {nextLabel}
            </button>
          ),
        )}
        <button
          type="button"
          className="icon-btn delete small"
          title="Delete"
          aria-label="Delete task"
          onClick={async () => {
            if (!(await confirm('Delete this task?'))) return;
            void tools.run(async () => {
              await tools.change(`staff_tasks?id=eq.${t.id}`, 'DELETE');
              await tools.redraw();
            });
          }}
        >
          <ActionIcon name="delete" />
        </button>
      </div>
    </article>
  );
}

/** The Tasks tab: a new task, the booking being worked on, and the three columns. */
export function TaskBoard({
  rows,
  tools,
  confirm,
  me,
  staffEmails,
  openedRef,
  opened,
  onOpenRef,
  onMakeReceipt,
  doneLimit,
  onShowOlder,
}: {
  rows: StaffTaskRow[];
  tools: PortalTools;
  confirm: Confirm;
  me: string;
  staffEmails: string[];
  openedRef: string | null;
  opened: OpenedWork | null;
  onOpenRef: (ref: string | null) => void;
  onMakeReceipt: (row: StaffBookingRow) => void;
  /** How many finished tasks are loaded. */
  doneLimit: number;
  onShowOlder: () => void;
}) {
  const seesBookings = tools.can('seeBookings');
  const openedSectionRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (opened) openedSectionRef.current?.scrollIntoView({ block: 'nearest' });
  }, [opened]);

  return (
    <>
      <form
        className="box task-add"
        onSubmit={(e) => {
          e.preventDefault();
          const formEl = e.currentTarget;
          const data = new FormData(formEl);
          void tools.run(async () => {
            await tools.change('staff_tasks', 'POST', {
              title: String(data.get('title') || '').trim(),
              priority: data.get('priority'),
              assignee: data.get('assignee'),
              due: data.get('due'),
              created_by: me,
            });
            formEl.reset();
            await tools.redraw();
          });
        }}
      >
        <label>
          New task
          <input
            name="title"
            required
            maxLength={200}
            placeholder="What needs doing?"
          />
        </label>
        <label>
          Priority
          <select name="priority" defaultValue="normal">
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </label>
        <label>
          Assigned to
          <select name="assignee" defaultValue="">
            <option value="">No one</option>
            {staffEmails.map((em) => (
              <option key={em} value={em}>
                {shortName(em)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Due date
          <DateField name="due" placeholder="No date" />
        </label>
        <button className="btn" type="submit">
          + Add task
        </button>
      </form>

      {openedRef && seesBookings && opened?.ref === openedRef ? (
        <section ref={openedSectionRef} className="stack opened-work">
          <div className="toolbar">
            <b>Working on {openedRef}</b>
            <button
              type="button"
              className="btn ghost"
              onClick={() => onOpenRef(null)}
            >
              Close
            </button>
          </div>
          {opened.booking ? (
            <StaffBookingCard
              key={opened.booking.id}
              booking={opened.booking}
              offer={opened.offer || null}
              offersReady={opened.offersReady}
              lastInstructions={opened.lastInstructions}
              tools={tools}
              onMakeReceipt={onMakeReceipt}
            />
          ) : opened.enquiry ? (
            <RequestCard key={opened.enquiry.id} row={opened.enquiry} tools={tools} />
          ) : (
            <p className="empty">No booking or request has this reference.</p>
          )}
        </section>
      ) : null}

      <div className="board">
        {TASK_COLUMNS.map(([colId, colLabel]) => {
          const mine = rows.filter((t) => t.status === colId);
          return (
            <section key={colId} className={`column ${colId}`}>
              <h3>
                {colLabel} ({mine.length}
                {colId === 'done' && mine.length === doneLimit ? '+' : ''})
              </h3>
              {mine.length ? (
                mine.map((t) => (
                  <TaskCard
                    key={t.id}
                    task={t}
                    tools={tools}
                    confirm={confirm}
                    seesBookings={seesBookings}
                    openedRef={openedRef}
                    onOpenRef={onOpenRef}
                  />
                ))
              ) : (
                <p className="empty">Nothing here.</p>
              )}
              {colId === 'done' && mine.length === doneLimit ? (
                <button
                  type="button"
                  className="btn ghost"
                  onClick={onShowOlder}
                >
                  Show older finished tasks
                </button>
              ) : null}
            </section>
          );
        })}
      </div>
    </>
  );
}
