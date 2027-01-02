'use client';

import { useEffect, useRef, useState } from 'react';
import { cleanRights, RIGHT_LABELS, roleCan, type CustomRole, type Right } from '@/lib/staff-roles';
import { useConfirm } from '../useConfirm';
import type { PortalTools } from './types';

/** A name and what it opens. */
function RoleForm({
  role,
  title,
  button,
  busy,
  onSave,
  onClose,
}: {
  role?: CustomRole;
  title: string;
  button: string;
  busy: boolean;
  onSave: (name: string, rights: Right[]) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(role?.name ?? '');
  const [rights, setRights] = useState<Right[]>(role?.rights ?? []);
  const formRef = useRef<HTMLFormElement>(null);

  // It may have been opened from a person further down the page.
  useEffect(() => {
    formRef.current?.scrollIntoView({ block: 'center' });
    formRef.current?.querySelector('input')?.focus({ preventScroll: true });
  }, []);

  return (
    <form
      ref={formRef}
      className="staff-form"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(name, rights);
      }}
    >
      <b>{title}</b>
      <label>
        1. Role name
        <input value={name} required minLength={2} maxLength={40} placeholder="For example: Ticketing" onChange={(e) => setName(e.target.value)} />
      </label>
      <fieldset className="staff-rights">
        <legend>2. Tick what they can do</legend>
        {RIGHT_LABELS.map(({ right, label }) => {
          // Ticked by itself when another tick cannot work without it.
          const needed = cleanRights(rights.filter((r) => r !== right)).includes(right);
          return (
            <label key={right} className="check">
              <input
                type="checkbox"
                checked={needed || rights.includes(right)}
                disabled={needed}
                onChange={(e) => setRights(e.target.checked ? [...rights, right] : rights.filter((r) => r !== right))}
              />
              {label}
            </label>
          );
        })}
      </fieldset>
      <div className="staff-form-actions">
        <button type="submit" className="btn" disabled={busy || !rights.length}>
          {busy ? 'Saving…' : button}
        </button>
        <button type="button" className="btn ghost" onClick={onClose}>
          Close
        </button>
      </div>
    </form>
  );
}

/** The owner adds roles of their own, renames them and chooses what they open. */
export function StaffRoles({
  tools,
  roles,
  editing,
  newFor,
  onEdit,
  onSaved,
}: {
  tools: PortalTools;
  roles: CustomRole[];
  /** The role being changed: its present name, or '' for a new one. Null while the form is closed. */
  editing: string | null;
  /** The person who gets the new role as soon as it is added. */
  newFor: string;
  onEdit: (role: string | null) => void;
  /** After any change. For a new role, with its name. */
  onSaved: (added?: string) => Promise<void>;
}) {
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, confirmDialog] = useConfirm();

  const send = async (fn: string, body: Record<string, unknown>, done: string, added?: string) => {
    setBusy(true);
    setProblem('');
    try {
      await tools.db(`rpc/${fn}`, { method: 'POST', body });
      onEdit(null);
      tools.saved(done);
      await onSaved(added);
    } catch (e) {
      setProblem((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (role: CustomRole) => {
    const ok = await confirm(`Delete the role ${role.name}?`, { confirmLabel: 'Delete role' });
    if (ok) await send('delete_staff_role', { p_old: role.name }, 'Role deleted');
  };

  const edit = (role: string | null) => {
    setProblem('');
    onEdit(role);
  };

  return (
    <div className="staff-roles">
      {editing === null ? (
        <button type="button" className="btn ghost" onClick={() => edit('')}>
          + New role
        </button>
      ) : (
        <RoleForm
          key={editing}
          role={roles.find((r) => r.name === editing)}
          title={editing ? `Change the role ${editing}` : newFor ? `New role for ${newFor}` : 'New role'}
          button={editing ? 'Save role' : newFor ? 'Add and give this role' : 'Add role'}
          busy={busy}
          onClose={() => edit(null)}
          onSave={(name, rights) => {
            // The server tidies the spaces the same way.
            const tidy = name.replace(/\s+/g, ' ').trim();
            void send('save_staff_role', { p_old: editing, p_name: tidy, p_rights: rights }, editing ? 'Role saved' : 'Role added', editing ? undefined : tidy);
          }}
        />
      )}
      {problem ? (
        <p className="error" role="alert">
          {problem}
        </p>
      ) : null}
      {roles.length ? (
        <ul className="coupon-list staff-accounts">
          {roles.map((r) => (
            <li key={r.name}>
              <span className="staff-accounts-who">
                <b>{r.name}</b>
                <small>{roleCan(r.name, roles)}</small>
              </span>
              <span className="staff-accounts-actions">
                <button type="button" className="btn ghost" aria-label={`Change the role ${r.name}`} disabled={busy} onClick={() => edit(r.name)}>
                  Change
                </button>
                <button type="button" className="btn ghost" aria-label={`Delete the role ${r.name}`} disabled={busy} onClick={() => void remove(r)}>
                  Delete
                </button>
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {confirmDialog}
    </div>
  );
}
