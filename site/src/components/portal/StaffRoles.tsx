'use client';

import { useRef, useState } from 'react';
import { cleanRights, RIGHT_LABELS, roleCan, type CustomRole, type Right } from '@/lib/staff-roles';
import { useConfirm } from '../useConfirm';
import type { PortalTools } from './types';

/** The owner adds roles of their own, renames them and chooses what they open. */
export function StaffRoles({
  tools,
  roles,
  holders,
  onChanged,
}: {
  tools: PortalTools;
  roles: CustomRole[];
  /** How many people have a role. */
  holders: (role: string) => number;
  onChanged: () => Promise<void>;
}) {
  /** The role being changed: its present name, or '' for a new one. Null while the form is closed. */
  const [editing, setEditing] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [rights, setRights] = useState<Right[]>([]);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const [confirm, confirmDialog] = useConfirm();

  const open = (role?: CustomRole) => {
    setEditing(role?.name ?? '');
    setName(role?.name ?? '');
    setRights(role?.rights ?? []);
    setProblem('');
    requestAnimationFrame(() => nameRef.current?.focus());
  };

  const send = async (fn: string, body: Record<string, unknown>, done: string) => {
    setBusy(true);
    setProblem('');
    try {
      await tools.db(`rpc/${fn}`, { method: 'POST', body });
      setEditing(null);
      tools.saved(done);
      await onChanged();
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

  const many = editing ? holders(editing) : 0;

  return (
    <div className="staff-roles">
      <div className="staff-roles-head">
        <h3>Roles you added</h3>
        {editing === null ? (
          <button type="button" className="btn" onClick={() => open()}>
            + Add a role
          </button>
        ) : null}
      </div>
      {editing !== null ? (
        <form
          className="staff-form"
          onSubmit={(e) => {
            e.preventDefault();
            void send('save_staff_role', { p_old: editing, p_name: name, p_rights: rights }, editing ? 'Role saved' : 'Role added');
          }}
        >
          <label>
            Role name
            <input ref={nameRef} value={name} required minLength={2} maxLength={40} placeholder="For example: Ticketing" onChange={(e) => setName(e.target.value)} />
          </label>
          <fieldset className="staff-rights">
            <legend>What can this role do?</legend>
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
          <p className="note">
            Everyone has tasks and chat.
            {many ? ` The change counts at once for the ${many === 1 ? 'person' : `${many} people`} with this role.` : ''}
          </p>
          <div className="staff-form-actions">
            <button type="submit" className="btn" disabled={busy}>
              {busy ? 'Saving…' : editing ? 'Save role' : 'Add role'}
            </button>
            <button type="button" className="btn ghost" onClick={() => setEditing(null)}>
              Close
            </button>
          </div>
        </form>
      ) : null}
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
                <small>Can use: {roleCan(r.name, roles)}</small>
              </span>
              <span className="staff-accounts-actions">
                <button type="button" className="btn ghost" aria-label={`Edit the role ${r.name}`} disabled={busy} onClick={() => open(r)}>
                  Edit
                </button>
                <button type="button" className="btn ghost" aria-label={`Delete the role ${r.name}`} disabled={busy} onClick={() => void remove(r)}>
                  Delete
                </button>
              </span>
            </li>
          ))}
        </ul>
      ) : editing === null ? (
        <p className="note">None yet. Make your own role, such as Ticketing, and choose what it can do. It then shows in the Role list.</p>
      ) : null}
      {confirmDialog}
    </div>
  );
}
