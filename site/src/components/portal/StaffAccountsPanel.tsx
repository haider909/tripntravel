'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useConfirm } from '../useConfirm';
import type { PortalTools } from './types';

interface StaffAccount {
  id: string;
  email: string;
  full_name: string | null;
  position: string | null;
  is_owner: boolean;
  is_me: boolean;
}

/** What the person does here. It is a label for colleagues; what they may do comes from Staff or Owner. */
const ROLES = ['CEO', 'Manager', 'Operations', 'Sales', 'Accounts', 'Visa', 'Customer support'];

function RoleOptions({ current }: { current?: string | null }) {
  // A role written before this list existed stays selectable.
  const roles = current && !ROLES.includes(current) ? [current, ...ROLES] : ROLES;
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

/** The owner turns staff access on and off here. People make their own account and password first. */
export function StaffAccountsPanel({ tools }: { tools: PortalTools }) {
  const [rows, setRows] = useState<StaffAccount[] | null>(null);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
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

  /** True when it was saved. */
  const save = async (email: string, level: Level, position: string | null, done: string) => {
    setProblem('');
    setBusy(true);
    try {
      await tools.db('rpc/set_staff', { method: 'POST', body: { p_email: email, p_level: level, p_position: position } });
      tools.saved(done);
      setRows(await load());
      return true;
    } catch (e) {
      setProblem((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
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
    if (await save(email, level, String(data.get('position') || ''), 'Access given')) form.reset();
  };

  const remove = async (r: StaffAccount) => {
    const ok = await confirm(
      `Remove staff access from ${r.email}? They are out of the staff portal at once. Their own customer account stays.`,
      { confirmLabel: 'Remove access' },
    );
    if (ok) await save(r.email, 'none', null, 'Access removed');
  };

  const switchLevel = async (r: StaffAccount) => {
    if (!r.is_owner && !(await askOwner(r.email))) return;
    await save(r.email, r.is_owner ? 'staff' : 'owner', r.position, 'Access changed');
  };

  return (
    <>
      <details className="box coupon-panel">
        <summary>Staff accounts{rows ? ` (${rows.length})` : ''}</summary>
        <p className="note">
          First the person creates an account at tripntravel.pk/account with their own password and opens the link in the
          email. Then add that email here.
        </p>
        <form className="coupon-add" onSubmit={(e) => void add(e)}>
          <label>
            Email
            <input name="email" type="email" required maxLength={254} autoComplete="off" placeholder="name@example.com" />
          </label>
          <label>
            Role
            <select name="position" defaultValue="">
              <RoleOptions />
            </select>
          </label>
          <label>
            Access
            <select name="level" defaultValue="staff">
              <option value="staff">Staff</option>
              <option value="owner">Owner</option>
            </select>
          </label>
          <button type="submit" className="btn" disabled={busy}>
            Give access
          </button>
        </form>
        {problem ? (
          <p className="error" role="alert">
            {problem}
          </p>
        ) : null}
        {rows?.length ? (
          <ul className="coupon-list staff-accounts">
            {rows.map((r) => (
              <li key={r.id}>
                <span>
                  <b>{r.full_name || r.email}</b> {r.is_owner ? 'Owner' : 'Staff'}
                  {r.full_name ? <small>{r.email}</small> : null}
                </span>
                <span className="staff-accounts-actions">
                  <select
                    aria-label={`Role of ${r.full_name || r.email}`}
                    value={r.position || ''}
                    disabled={busy}
                    onChange={(e) => void save(r.email, r.is_owner ? 'owner' : 'staff', e.target.value, 'Role saved')}
                  >
                    <RoleOptions current={r.position} />
                  </select>
                  {r.is_me ? (
                    <span className="note">You</span>
                  ) : (
                    <>
                      <button type="button" className="btn ghost" disabled={busy} onClick={() => void switchLevel(r)}>
                        {r.is_owner ? 'Make staff' : 'Make owner'}
                      </button>
                      <button type="button" className="btn ghost" disabled={busy} onClick={() => void remove(r)}>
                        Remove
                      </button>
                    </>
                  )}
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
