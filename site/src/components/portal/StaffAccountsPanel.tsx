'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { formatShortDate } from '@/lib/site';
import { ROLE_NAMES, roleCan, type CustomRole } from '@/lib/staff-roles';
import type { SupabaseError } from '@/lib/supabase';
import { useConfirm } from '../useConfirm';
import { StaffRoles } from './StaffRoles';
import type { PortalTools } from './types';

interface StaffAccount {
  id: string;
  email: string;
  full_name: string | null;
  phone: string | null;
  position: string | null;
  is_owner: boolean;
  is_me: boolean;
  /** Invited by email and not in yet. */
  invite: 'open' | 'expired' | null;
  /** When they accepted. Null for someone who got access without an invite. */
  accepted_at: string | null;
  sent_at: string | null;
  expires_at: string | null;
  /** False for a customer who was invited and has not accepted: their details stay theirs. */
  can_edit: boolean;
}

/** Stands in the role list for "make a new one". No role can have this name. */
const NEW_ROLE = '+new';

function RoleOptions({ current, added }: { current?: string | null; added: CustomRole[] }) {
  const names = added.map((r) => r.name);
  // A role written before this list existed stays selectable.
  const unknown = current && !ROLE_NAMES.includes(current) && !names.includes(current) ? current : null;
  const option = (r: string) => (
    <option key={r} value={r}>
      {r}
    </option>
  );
  return (
    <>
      <option value="">No role</option>
      {unknown ? option(unknown) : null}
      {ROLE_NAMES.filter((r) => !names.some((n) => n.toLowerCase() === r.toLowerCase())).map(option)}
      {names.map(option)}
      <option value={NEW_ROLE}>+ New role…</option>
    </>
  );
}

type Level = 'none' | 'staff' | 'owner';

const levelOf = (r: StaffAccount) => (r.is_owner ? 'owner' : 'staff');
const nameOf = (r: Pick<StaffAccount, 'full_name' | 'email'>) => r.full_name || r.email;
/** The day in Karachi, wherever the browser is. */
const day = (iso: string) => formatShortDate(new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' }));

/** Whether the person accepted, at a glance: green is in, yellow is waiting, red needs a new invite. */
function InviteStatus({ row }: { row: StaffAccount }) {
  if (row.invite === 'expired') return <span className="badge high">✕ Invite ended</span>;
  if (row.invite) return <span className="badge st-pending_payment">Waiting to accept</span>;
  return <span className="badge st-confirmed">✓ {row.accepted_at ? `Accepted ${day(row.accepted_at)}` : 'Active'}</span>;
}

/** The owner invites staff, edits them and turns their access on and off here. People always choose their own password. */
export function StaffAccountsPanel({ tools }: { tools: PortalTools }) {
  const [rows, setRows] = useState<StaffAccount[] | null>(null);
  const [added, setAdded] = useState<CustomRole[]>([]);
  const [problem, setProblem] = useState('');
  /** The email being saved right now. */
  const [busy, setBusy] = useState('');
  /** The id of the person whose edit form is open. */
  const [editing, setEditing] = useState('');
  /** The own role whose form is open ('' for a new one), and who gets a new one: the id of a person, or 'invite'. */
  const [roleForm, setRoleForm] = useState<string | null>(null);
  const [roleFor, setRoleFor] = useState('');
  const [newRole, setNewRole] = useState('');
  const [newLevel, setNewLevel] = useState<Level>('staff');
  const problemRef = useRef<HTMLParagraphElement>(null);
  /** Goes up with every change, so a list that was asked for before the change is not shown after it. */
  const changes = useRef(0);
  const [confirm, confirmDialog] = useConfirm();

  const load = useCallback(async () => {
    const asked = changes.current;
    const [people, roles] = await Promise.all([
      tools.db<StaffAccount[]>('rpc/staff_list', { method: 'POST', body: {} }),
      tools.db<CustomRole[]>('rpc/staff_roles', { method: 'POST', body: {} }),
    ]);
    if (asked !== changes.current) return;
    setRows(people);
    setAdded(roles);
  }, [tools]);

  useEffect(() => {
    load().catch(() => setProblem('The staff list did not load. Open this page again.'));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once
  }, []);

  const waiting = rows?.filter((r) => r.invite).length || 0;

  // While someone is invited, the list follows by itself, so the owner sees it when they accept.
  useEffect(() => {
    if (!waiting) return;
    const id = setInterval(() => void load().catch(() => {}), 30000);
    return () => clearInterval(id);
  }, [waiting, load]);

  // The message sits above the list, so on a phone it can be off the screen.
  useEffect(() => {
    if (problem) problemRef.current?.scrollIntoView({ block: 'center' });
  }, [problem]);

  const refresh = async () => {
    changes.current += 1;
    await load();
  };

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
      await refresh();
      if (answer && !answer.sent) {
        setProblem(
          answer.invited
            ? `The email to ${email} did not go out. Check the address, then press Send again.`
            : `${email} now has access, but the email about it did not go out. Tell them yourself.`,
        );
        return true;
      }
      if (answer?.invited || done) tools.saved(answer?.invited ? `Invite sent to ${email}` : done);
      return true;
    } catch (e) {
      setProblem((e as Error).message);
      if ((e as SupabaseError).status === 409) await refresh().catch(() => {});
      return false;
    } finally {
      setBusy('');
    }
  };

  const openRoleForm = (role: string | null, forWhom = '') => {
    setRoleForm(role);
    setRoleFor(forWhom);
  };

  const setRole = async (r: StaffAccount, role: string) => {
    const saved = await save(r, levelOf(r), role, role ? `${nameOf(r)}: ${role}` : `${nameOf(r)}: no role`, true);
    // Your own role is also shown on your profile below.
    if (saved && r.is_me) await tools.redraw();
  };

  /** A new role goes straight to the person it was made for. */
  const roleSaved = async (name?: string) => {
    await refresh();
    const person = rows?.find((r) => r.id === roleFor);
    if (name && roleFor === 'invite') setNewRole(name);
    else if (name && person) await setRole(person, name);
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

  const edit = async (e: React.FormEvent<HTMLFormElement>, r: StaffAccount) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const level = (data.get('level') as Level | null) ?? levelOf(r);
    if (level === 'owner' && !r.is_owner && !(await askOwner(r.email))) return;
    if (level !== levelOf(r) && !(await save(r, level, r.position, ''))) return;
    setBusy(r.email);
    try {
      if (r.can_edit) {
        await tools.db('rpc/edit_staff', {
          method: 'POST',
          body: { p_id: r.id, p_name: String(data.get('name') || ''), p_phone: String(data.get('phone') || '') },
        });
      }
      setEditing('');
      tools.saved('Changes saved');
      await refresh();
      // Your own name is also shown on your profile below.
      if (r.is_me) await tools.redraw();
    } catch (err) {
      setProblem((err as Error).message);
    } finally {
      setBusy('');
    }
  };

  const remove = async (r: StaffAccount) => {
    const ok = await confirm(
      `Remove the staff login of ${r.full_name ? `${r.full_name} (${r.email})` : r.email}? They are signed out of the staff portal at once and cannot open it again. To let them back in, add their email here again.`,
      { confirmLabel: 'Yes, remove login' },
    );
    if (ok) await save(r, 'none', null, `Staff login of ${nameOf(r)} removed`);
  };

  const cancelInvite = async (r: StaffAccount) => {
    const ok = await confirm(`Cancel the invite of ${r.email}? The link in their email stops working.`, {
      confirmLabel: 'Yes, cancel invite',
    });
    if (ok) await save(r, 'none', null, 'Invite cancelled');
  };

  const person = (r: StaffAccount) => (
    <li key={r.id} aria-busy={busy === r.email}>
      <span className="staff-accounts-who">
        <b>{nameOf(r)}</b>
        <InviteStatus row={r} />
        {r.is_me ? <span className="note">You</span> : null}
        {r.full_name ? <small>{r.email}</small> : null}
        <small>{r.is_owner ? 'Owner: can use everything' : `Can use: ${roleCan(r.position, added)}`}</small>
        {r.invite === 'open' && r.sent_at && r.expires_at ? (
          <small>
            Invite sent {day(r.sent_at)}. The link works until {day(r.expires_at)}.
          </small>
        ) : null}
        {r.invite === 'expired' ? <small>The link in the email no longer works. Press Send again.</small> : null}
      </span>
      <span className="staff-accounts-actions">
        <select
          aria-label={`Role of ${nameOf(r)}`}
          value={r.position || ''}
          disabled={Boolean(busy)}
          onChange={(e) => (e.target.value === NEW_ROLE ? openRoleForm('', r.id) : void setRole(r, e.target.value))}
        >
          <RoleOptions current={r.position} added={added} />
        </select>
        {r.invite ? (
          <button type="button" className="btn ghost" disabled={Boolean(busy)} onClick={() => void save(r, levelOf(r), r.position, '')}>
            {busy === r.email ? 'Sending…' : 'Send again'}
          </button>
        ) : null}
        <button
          type="button"
          className="btn ghost"
          aria-expanded={editing === r.id}
          aria-label={`Edit ${nameOf(r)}`}
          disabled={Boolean(busy)}
          onClick={() => setEditing(editing === r.id ? '' : r.id)}
        >
          Edit
        </button>
        {r.is_me ? null : (
          <button
            type="button"
            className="btn ghost"
            aria-label={r.invite ? `Cancel the invite of ${r.email}` : `Remove the staff login of ${nameOf(r)}`}
            disabled={Boolean(busy)}
            onClick={() => void (r.invite ? cancelInvite(r) : remove(r))}
          >
            {r.invite ? 'Cancel invite' : 'Remove'}
          </button>
        )}
      </span>
      {editing === r.id ? (
        <form className="staff-form" onSubmit={(e) => void edit(e, r)}>
          <div className="coupon-add">
            {r.can_edit ? (
              <>
                <label>
                  Full name
                  <input name="name" maxLength={100} autoComplete="off" defaultValue={r.full_name || ''} />
                </label>
                <label>
                  Mobile / WhatsApp
                  <input name="phone" type="tel" maxLength={30} autoComplete="off" placeholder="03xx xxxxxxx" defaultValue={r.phone || ''} />
                </label>
              </>
            ) : null}
            {r.is_me || r.invite ? null : (
              <label>
                Access
                <select name="level" defaultValue={levelOf(r)}>
                  <option value="staff">Staff</option>
                  <option value="owner">Owner</option>
                </select>
              </label>
            )}
          </div>
          <p className="note">The email is their sign-in, so it cannot be changed here. For another email, send a new invite.</p>
          <div className="staff-form-actions">
            <button type="submit" className="btn" disabled={Boolean(busy)}>
              {busy === r.email ? 'Saving…' : 'Save'}
            </button>
            <button type="button" className="btn ghost" onClick={() => setEditing('')}>
              Close
            </button>
          </div>
        </form>
      ) : null}
    </li>
  );

  return (
    <>
      <details className="box coupon-panel">
        <summary>
          Staff accounts{rows ? ` (${rows.length - waiting} accepted${waiting ? `, ${waiting} waiting` : ''})` : ''}
        </summary>
        <p className="note">
          Type an email, choose a role and press Invite. The person gets a link to choose their own password. The role
          decides what they can open.
        </p>
        <form className="coupon-add" onSubmit={(e) => void add(e)}>
          <label>
            Email
            <input name="email" type="email" required maxLength={254} autoComplete="off" placeholder="name@example.com" />
          </label>
          <label>
            Role
            <select
              name="position"
              value={newRole}
              onChange={(e) => (e.target.value === NEW_ROLE ? openRoleForm('', 'invite') : setNewRole(e.target.value))}
            >
              <RoleOptions added={added} />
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
          {newLevel === 'owner' ? 'An owner can do everything.' : `${newRole || 'No role'}: ${roleCan(newRole, added)}.`}
        </p>
        {rows ? (
          <StaffRoles
            tools={tools}
            roles={added}
            editing={roleForm}
            newFor={roleFor === 'invite' ? 'the person you invite' : nameOf(rows.find((r) => r.id === roleFor) ?? { full_name: '', email: '' })}
            onEdit={(role) => openRoleForm(role)}
            onSaved={roleSaved}
          />
        ) : null}
        {rows?.length ? <h3 className="staff-list-title">People</h3> : null}
        {problem ? (
          <p className="error" role="alert" ref={problemRef}>
            {problem}
          </p>
        ) : null}
        {!rows && !problem ? <p className="note">Loading…</p> : null}
        {rows?.length ? (
          // Whoever has not accepted yet comes first.
          <ul className="coupon-list staff-accounts">{[...rows].sort((a, b) => Number(Boolean(b.invite)) - Number(Boolean(a.invite))).map(person)}</ul>
        ) : null}
      </details>
      {confirmDialog}
    </>
  );
}
