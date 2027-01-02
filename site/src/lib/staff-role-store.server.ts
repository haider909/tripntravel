import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getLocalDb } from './local-db';
import { cleanRights, isBuiltInRole, type CustomRole, type Right } from './staff-roles';

const refuse = (message: string, status = 400) => NextResponse.json({ message }, { status });

/** One line in the activity list of the staff portal. */
export function logStaffChange(actor: string, action: string) {
  getLocalDb()
    .prepare('INSERT INTO staff_activity (id, actor, action, ref) VALUES (?, ?, ?, NULL)')
    .run(crypto.randomUUID(), actor, action);
}

function readRights(text: string): Right[] {
  try {
    return cleanRights(JSON.parse(text));
  } catch {
    return [];
  }
}

/** What a role that an owner added opens. Null when there is no such role. */
export function customRoleRights(position: string | null): Right[] | null {
  if (!position) return null;
  const row = getLocalDb().prepare('SELECT rights FROM staff_roles WHERE name = ?').get(position) as { rights: string } | undefined;
  return row ? readRights(row.rights) : null;
}

function customRoles(): CustomRole[] {
  const rows = getLocalDb().prepare('SELECT name, rights FROM staff_roles ORDER BY name').all() as Array<{ name: string; rights: string }>;
  return rows.map((r) => ({ name: r.name, rights: readRights(r.rights) }));
}

/** The owner's own roles: the list, adding or changing one, and deleting one. The caller has checked that it is an owner. */
export function staffRoles(fn: string, body: Record<string, unknown>, actor: string): NextResponse {
  const db = getLocalDb();
  if (fn === 'staff_roles') return NextResponse.json(customRoles());

  // The name it has now. Empty for a new role.
  const old = String(body.p_old ?? '').trim();
  const existing = old ? (db.prepare('SELECT name FROM staff_roles WHERE name = ?').get(old) as { name: string } | undefined) : undefined;
  if (old && !existing) return refuse('This role is not in the list anymore. Open this page again.', 409);

  if (fn === 'delete_staff_role') {
    if (!existing) return refuse('Choose a role');
    const holders = db
      .prepare(
        `SELECT u.email FROM users u LEFT JOIN profiles p ON p.id = u.id LEFT JOIN staff_invites i ON i.user_id = u.id
         WHERE (p.is_admin = 1 AND p.position = ? COLLATE NOCASE) OR i.position = ? COLLATE NOCASE ORDER BY u.email`,
      )
      .all(existing.name, existing.name) as Array<{ email: string }>;
    if (holders.length) return refuse(`Give another role first to: ${holders.map((h) => h.email).join(', ')}`, 409);
    db.prepare('DELETE FROM staff_roles WHERE name = ?').run(existing.name);
    logStaffChange(actor, `deleted the role ${existing.name}`);
    return NextResponse.json(null);
  }

  const name = String(body.p_name ?? '').replace(/\s+/g, ' ').trim();
  if (name.length < 2 || name.length > 40 || !/^[\p{L}\p{N}][\p{L}\p{N} &/().'-]*$/u.test(name)) {
    return refuse('Write a role name of 2 to 40 letters');
  }
  // A role made before the built-in one of that name existed keeps its name.
  const keepsName = name.toLowerCase() === existing?.name.toLowerCase();
  if ((isBuiltInRole(name) && !keepsName) || /^no role$/i.test(name)) return refuse('There is already a role with this name');
  const rights = cleanRights(body.p_rights);
  if (!rights.length) return refuse('Tick at least one thing this role can do');
  const taken = db.prepare('SELECT name FROM staff_roles WHERE name = ?').get(name) as { name: string } | undefined;
  if (taken && taken.name !== existing?.name) return refuse('There is already a role with this name');

  if (!existing) {
    db.prepare('INSERT INTO staff_roles (name, rights) VALUES (?, ?)').run(name, JSON.stringify(rights));
    logStaffChange(actor, `added the role ${name}`);
    return NextResponse.json(null);
  }
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare('UPDATE staff_roles SET name = ?, rights = ? WHERE name = ?').run(name, JSON.stringify(rights), existing.name);
    // A new name goes along to everyone who has the role, so nobody loses it.
    db.prepare('UPDATE profiles SET position = ? WHERE position = ? COLLATE NOCASE').run(name, existing.name);
    db.prepare('UPDATE staff_invites SET position = ? WHERE position = ? COLLATE NOCASE').run(name, existing.name);
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
  logStaffChange(actor, name === existing.name ? `changed the role ${name}` : `renamed the role ${existing.name} to ${name}`);
  return NextResponse.json(null);
}
