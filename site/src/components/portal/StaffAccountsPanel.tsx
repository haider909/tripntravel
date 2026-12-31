'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { SupabaseError } from '@/lib/supabase';
import { ROLE_NAMES, roleCan } from '@/lib/staff-roles';
import { useConfirm } from '../useConfirm';
import type { PortalTools } from './types';

interface StaffAccount {
  id: string;
  email: string;
  full_name: string | null;
  position: string | null;
  is_owner: boolean;
  is_me: boolean;
  /** Invited by email and not in yet. */
  invite: 'open' | 'expired' | null;
}

function RoleOptions({ current }: { current?: string | null }) {
  // A role written before this list existed stays selectable.
  const roles = current && !ROLE_NAMES.includes(current) ? [current, ...ROLE_NAMES] : ROLE_NAMES;
  return (
    <>
      <option value="">No role</option>
      {roles.map((r) => (
        <option key={r} value={r}>
          {r}
        </option>
      ))}
    </>
  );
}

type Level = 'none' | 'staff' | 'owner';

const levelOf = (r: StaffAccount) => (r.is_owner ? 'owner' : 'staff');

/** The owner invites staff and turns their access on and off here. People always choose their own password. */
export function StaffAccountsPanel({ tools }: { tools: PortalTools }) {
  const [rows, setRows] = useState<StaffAccount[] | null>(null);
  const [problem, setProblem] = useState('');
  /** The email being saved right now. */
  const [busy, setBusy] = useState('');
  const [newRole, setNewRole] = useState('');
  const [newLevel, setNewLevel] = useState<Level>('staff');
  const problemRef = useRef<HTMLParagraphElement>(null);
  const [confirm, confirmDialog] = useConfirm();

  const load = useCallback(
    () => tools.db<StaffAccount[]>('rpc/staff_list', { method: 'POST', body: {} }),
    [tools],
  );

  useEffect(() => {
    let live = true;
    load()
      .then((r) => live && setRows(r))
      .catch(() => live && setProblem('The staff list did not load. Open this page again.'));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once
  }, []);

  // The message sits above the list, so on a phone it can be off the screen.
  useEffect(() => {
    if (problem) problemRef.current?.scrollIntoView({ block: 'center' });
  }, [problem]);

  /** True when it was saved. */
  const save = async (
    who: StaffAccount | string,
    level: Level,
    position: string | null,
    done: string,
    roleOnly = false,
  ) => {
    const email = typeof who === 'string' ? who : who.email;
    // What this page shows now. The server saves nothing when that is out of date.
    const from = typeof who === 'string' ? 'none' : who.invite ? 'invited' : levelOf(who);
    setProblem('');
    setBusy(email);
    try {
      const answer = await tools.db<{ invited: boolean; sent: boolean } | null>('rpc/set_staff', {
        method: 'POST',
        body: { p_email: email, p_level: level, p_position: position, p_role_only: roleOnly, p_from: from },
      });
      setRows(await load());
      if (answer && !answer.sent) {
        setProblem(
          answer.invited
            ? `The email to ${email} did not go out. Check the address, then press Send again.`
            : `${email} now has access, but the email about it did not go out. Tell them yourself.`,
        );
        return true;
      }
      tools.saved(answer?.invited ? `Invite sent to ${email}` : done);
      return true;
    } catch (e) {
      setProblem((e as Error).message);
      if ((e as SupabaseError).status === 409) await load().then(setRows, () => {});
      return false;
    } finally {
      setBusy('');
    }
  };

  const setRole = async (r: StaffAccount, role: string) => {
    const who = r.full_name || r.email;
    const done = role ? `${who}: ${role}` : `${who}: no role`;
    const saved = await save(r, levelOf(r), role, done, true);
    // Your own role is also shown on your profile below.
    if (saved && r.is_me) await tools.redraw();
  };

  const askOwner = (email: string) =>
    confirm(
      `Make ${email} an owner? Owners can change the payment details, the business phone and everyone's staff access, including yours.`,
      { confirmLabel: 'Make owner', danger: false },
    );

  const add = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const email = String(data.get('email') || '').trim();
    const level = data.get('level') === 'owner' ? 'owner' : 'staff';
    const known = rows?.find((r) => r.email.toLowerCase() === email.toLowerCase());
    if (known) return setProblem('This person is already in the list below.');
    if (level === 'owner' && !(await askOwner(email))) return;
    if (await save(email, level, String(data.get('position') || ''), `${email} now has access`)) {
      form.reset();
      setNewRole('');
      setNewLevel('staff');
    }
  };

  const remove = async (r: StaffAccount) => {
    const ok = await confirm(
      `Remove staff access from ${r.email}? They are out of the staff portal at once. Their own customer account stays.`,
      { confirmLabel: 'Remove access' },
    );
    if (ok) await save(r, 'none', null, 'Access removed');
  };

  const cancelInvite = async (r: StaffAccount) => {
    const ok = await confirm(`Cancel the invite of ${r.email}? The link in their email stops working.`, {
      confirmLabel: 'Cancel invite',
    });
    if (ok) await save(r, 'none', null, 'Invite cancelled');
  };

  const switchLevel = async (r: StaffAccount) => {
    if (!r.is_owner && !(await askOwner(r.email))) return;
    await save(r, r.is_owner ? 'staff' : 'owner', r.position, `${r.full_name || r.email} is now ${r.is_owner ? 'staff' : 'an owner'}`);
  };

  const waiting = rows?.filter((r) => r.invite).length || 0;

  return (
    <>
      <details className="box coupon-panel">
        <summary>Staff accounts{rows ? ` (${rows.length}${waiting ? `, ${waiting} invited` : ''})` : ''}</summary>
        <p className="note">
          We email the person a link to choose their own password. Someone who already has an account gets access at once.
          The role decides what staff can open and change. Everyone has tasks and chat. Only owners change the payment
          details, the business phone and this list.
        </p>
        <form className="coupon-add" onSubmit={(e) => void add(e)}>
          <label>
            Email
            <input name="email" type="email" required maxLength={254} autoComplete="off" placeholder="name@example.com" />
          </label>
          <label>
            Role
            <select name="position" value={newRole} onChange={(e) => setNewRole(e.target.value)}>
              <RoleOptions />
            </select>
          </label>
          <label>
            Access
            <select name="level" value={newLevel} onChange={(e) => setNewLevel(e.target.value as Level)}>
              <option value="staff">Staff</option>
              <option value="owner">Owner</option>
            </select>
          </label>
          <button type="submit" className="btn" disabled={Boolean(busy)}>
            {busy && !rows?.some((r) => r.email === busy) ? 'Sending…' : 'Invite'}
          </button>
        </form>
        <p className="note" role="status">
          {newLevel === 'owner' ? 'An owner can do everything.' : `${newRole || 'No role'}: ${roleCan(newRole)}.`}
        </p>
        {problem ? (
          <p className="error" role="alert" ref={problemRef}>
            {problem}
          </p>
        ) : null}
        {!rows && !problem ? <p className="note">Loading…</p> : null}
        {rows?.length ? (
          <ul className="coupon-list staff-accounts">
            {rows.map((r) => (
              <li key={r.id} aria-busy={busy === r.email}>
                <span className="staff-accounts-who">
                  <b>{r.full_name || r.email}</b>
                  <span className={r.is_owner ? 'badge' : 'badge off'}>{r.is_owner ? 'Owner' : 'Staff'}</span>
                  {r.is_me ? <span className="note">You</span> : null}
                  {r.full_name ? <small>{r.email}</small> : null}
                  <small>Can use: {r.is_owner ? 'everything' : roleCan(r.position)}</small>
                  {r.invite === 'open' ? <small>Invited, has not chosen a password yet</small> : null}
                  {r.invite === 'expired' ? <small className="expired">This invite no longer works, send it again</small> : null}
                </span>
                <span className="staff-accounts-actions">
                  <select
                    aria-label={`Role of ${r.full_name || r.email}`}
                    value={r.position || ''}
                    disabled={Boolean(busy)}
                    onChange={(e) => void setRole(r, e.target.value)}
                  >
                    <RoleOptions current={r.position} />
                  </select>
                  {r.invite ? (
                    <>
                      <button
                        type="button"
                        className="btn ghost"
                        disabled={Boolean(busy)}
                        onClick={() => void save(r, levelOf(r), r.position, '')}
                      >
                        Send again
                      </button>
                      <button type="button" className="btn ghost" disabled={Boolean(busy)} onClick={() => void cancelInvite(r)}>
                        Cancel invite
                      </button>
                    </>
                  ) : null}
                  {!r.invite && !r.is_me ? (
                    <>
                      <button type="button" className="btn ghost" disabled={Boolean(busy)} onClick={() => void switchLevel(r)}>
                        {r.is_owner ? 'Make staff' : 'Make owner'}
                      </button>
                      <button type="button" className="btn ghost" disabled={Boolean(busy)} onClick={() => void remove(r)}>
                        Remove
                      </button>
                    </>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </details>
      {confirmDialog}
    </>
  );
}
