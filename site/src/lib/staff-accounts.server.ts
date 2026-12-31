import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import type { AuthContext } from './local-auth';
import { getLocalDb } from './local-db';

const refuse = (message: string, status = 400) => NextResponse.json({ message }, { status });

const LEVELS = ['none', 'staff', 'owner'];

/** The owner sees who has staff access and turns it on or off. Every request reads it again, so a change counts at once. */
export function staffAccounts(fn: string, body: Record<string, unknown>, auth: AuthContext): NextResponse {
  if (!auth.isOwner) return refuse('Only the owner can do this', 403);
  const db = getLocalDb();

  if (fn === 'staff_list') {
    const rows = db
      .prepare(
        `SELECT u.id, u.email, p.full_name, p.position, p.is_owner FROM profiles p JOIN users u ON u.id = p.id
         WHERE p.is_admin = 1 ORDER BY p.is_owner DESC, lower(u.email)`,
      )
      .all() as Array<{ id: string; email: string; full_name: string | null; position: string | null; is_owner: number }>;
    return NextResponse.json(rows.map((r) => ({ ...r, is_owner: r.is_owner === 1, is_me: r.id === auth.id })));
  }

  const email = String(body.p_email || '').trim().toLowerCase();
  const level = String(body.p_level || '');
  const position = String(body.p_position ?? '').trim().slice(0, 60) || null;
  if (!email || !LEVELS.includes(level)) return refuse('Write the email and choose the access');
  const person = db
    .prepare(
      `SELECT u.id, u.email, u.confirmed_at, COALESCE(p.is_admin, 0) AS is_admin, COALESCE(p.is_owner, 0) AS is_owner
       FROM users u LEFT JOIN profiles p ON p.id = u.id WHERE lower(u.email) = ?`,
    )
    .get(email) as { id: string; email: string; confirmed_at: string | null; is_admin: number; is_owner: number } | undefined;
  if (!person) return refuse('No account uses this email yet. The person has to create one at tripntravel.pk/account first');
  // Nobody can lock themselves out, so there is always at least one owner.
  if (person.id === auth.id && level !== 'owner') return refuse('You cannot change your own access. Another owner can do it');
  // Anyone can type a colleague's address at sign-up; opening the emailed link proves it is theirs.
  // Existing staff were let in before, so this is only asked of new ones.
  if (level !== 'none' && !person.is_admin && !person.confirmed_at) {
    return refuse('This email is not confirmed yet. The person has to open the link in the email we sent them first');
  }
  if (level === 'none' && !person.is_admin) return refuse('This person has no staff access');

  db.prepare('INSERT OR IGNORE INTO profiles (id) VALUES (?)').run(person.id);
  db.prepare('UPDATE profiles SET is_admin = ?, is_owner = ?, position = ? WHERE id = ?').run(
    level === 'none' ? 0 : 1,
    level === 'owner' ? 1 : 0,
    level === 'none' ? null : position,
    person.id,
  );
  const before = !person.is_admin ? 'none' : person.is_owner ? 'owner' : 'staff';
  const action =
    level === 'none'
      ? `removed staff access from ${person.email}`
      : level === before
        ? `set the role of ${person.email} to ${position || 'none'}`
        : `gave ${level} access to ${person.email}${position ? ` (${position})` : ''}`;
  db.prepare('INSERT INTO staff_activity (id, actor, action, ref) VALUES (?, ?, ?, NULL)').run(
    crypto.randomUUID(),
    auth.email,
    action,
  );
  return NextResponse.json(null);
}
