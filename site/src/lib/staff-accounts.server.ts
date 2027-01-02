import crypto from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { safeRedirect } from './auth-links.server';
import { isEmail } from './email';
import { endEarlierLinks, issueLinkToken, type AuthContext } from './local-auth';
import { getLocalDb } from './local-db';
import { mailReady, sendMail } from './mail.server';
import { logStaffChange as log } from './staff-role-store.server';

const refuse = (message: string, status = 400) => NextResponse.json({ message }, { status });

const LEVELS = ['none', 'staff', 'owner'];
const INVITE_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;
/** Stands where a password would be. No typed password can match it. */
const NO_PASSWORD = '!';

interface Invite {
  user_id: string;
  level: string;
  position: string | null;
  /** 1 while it can be accepted: not run out, and whoever sent it is still an owner. */
  open: number;
}

const OPEN = `(i.expires > ? AND EXISTS (SELECT 1 FROM profiles b WHERE b.id = i.invited_by AND b.is_admin = 1 AND b.is_owner = 1))`;

/** The account was made for the invite, so it holds nothing a customer wrote. */
const INVITE_ONLY = '(u.password_hash = ? AND u.confirmed_at IS NULL)';

const inviteOf = (userId: string) =>
  getLocalDb().prepare(`SELECT i.user_id, i.level, i.position, ${OPEN} AS open FROM staff_invites i WHERE i.user_id = ?`).get(Date.now(), userId) as Invite | undefined;

function accessRows(email: string, level: string, position: string | null): Array<[string, string]> {
  return [
    ['Email', email],
    ...(position ? [['Role', position] as [string, string]] : []),
    ['Access', level === 'owner' ? 'Owner' : 'Staff'],
  ];
}

/** Emails the link where the person chooses a password. Only the newest link works. */
function sendInvite(req: NextRequest, user: { id: string; email: string }, invite: Pick<Invite, 'level' | 'position'>) {
  endEarlierLinks(user.id);
  const token = issueLinkToken(user, INVITE_DAYS * 24 * 60 * 60, true);
  return sendMail({
    to: user.email,
    subject: 'Your TripnTravel staff account',
    headline: 'You are invited to the staff portal',
    message: `Tap the button to choose your own password. After that you can sign in to the TripnTravel staff portal. The link works once, for ${INVITE_DAYS} days.`,
    button: 'Choose my password',
    url: `${safeRedirect(req)}#access_token=${token}&type=invite`,
    rows: accessRows(user.email, invite.level, invite.position),
    footer: 'You got this email because the owner of tripntravel.pk invited this address. If you do not work there, ignore it.',
  });
}

/**
 * Someone signs up with an address that has an open invite: they get the invite again, and the password typed in the
 * form is not used. Otherwise a stranger could choose the password of a future staff account. True when that happened.
 */
export function resendOpenInvite(req: NextRequest, user: { id: string; email: string }): boolean {
  const invite = inviteOf(user.id);
  if (!invite?.open) return false;
  void sendInvite(req, user, invite);
  return true;
}

/** Call after a password was chosen through an emailed link: that proves the address, so an open invite now counts. */
export function acceptInvite(user: { id: string; email: string }): boolean {
  const db = getLocalDb();
  const invite = inviteOf(user.id);
  if (!invite?.open) return false;
  db.prepare('DELETE FROM staff_invites WHERE user_id = ?').run(user.id);
  db.prepare('INSERT OR IGNORE INTO profiles (id) VALUES (?)').run(user.id);
  db.prepare('UPDATE profiles SET is_admin = 1, is_owner = ?, position = ? WHERE id = ?').run(
    invite.level === 'owner' ? 1 : 0,
    invite.position,
    user.id,
  );
  log(user.email, `accepted the invite (${invite.level})`);
  return true;
}

/** The owner sees who has staff access and turns it on or off. Every request reads it again, so a change counts at once. */
export async function staffAccounts(
  req: NextRequest,
  fn: string,
  body: Record<string, unknown>,
  auth: AuthContext,
): Promise<NextResponse> {
  if (!auth.isOwner) return refuse('Only the owner can do this', 403);
  const db = getLocalDb();

  if (fn === 'staff_list') {
    const rows = db
      .prepare(
        `SELECT u.id, u.email, p.full_name, p.phone, p.position, p.is_owner,
                (SELECT MAX(a.created_at) FROM staff_activity a WHERE a.actor = u.email AND a.action LIKE 'accepted the invite%') AS accepted_at
         FROM profiles p JOIN users u ON u.id = p.id
         WHERE p.is_admin = 1 ORDER BY p.is_owner DESC, lower(u.email)`,
      )
      .all() as Array<{
      id: string;
      email: string;
      full_name: string | null;
      phone: string | null;
      position: string | null;
      is_owner: number;
      accepted_at: string | null;
    }>;
    const invites = db
      .prepare(
        `SELECT u.id, u.email, p.full_name, p.phone, i.position, i.level, i.expires, ${OPEN} AS open, ${INVITE_ONLY} AS invite_only
         FROM staff_invites i JOIN users u ON u.id = i.user_id LEFT JOIN profiles p ON p.id = u.id
         ORDER BY lower(u.email)`,
      )
      .all(Date.now(), NO_PASSWORD) as Array<{
      id: string;
      email: string;
      full_name: string | null;
      phone: string | null;
      position: string | null;
      level: string;
      expires: number;
      open: number;
      invite_only: number;
    }>;
    return NextResponse.json([
      ...rows.map((r) => ({ ...r, is_owner: r.is_owner === 1, is_me: r.id === auth.id, invite: null, sent_at: null, expires_at: null, can_edit: true })),
      ...invites.map((i) => ({
        id: i.id,
        email: i.email,
        // A customer who has not accepted yet is still only a customer: their own details are not shown here.
        full_name: i.invite_only ? i.full_name : null,
        phone: i.invite_only ? i.phone : null,
        position: i.position,
        is_owner: i.level === 'owner',
        is_me: false,
        invite: i.open ? 'open' : 'expired',
        accepted_at: null,
        sent_at: new Date(i.expires - INVITE_DAYS * DAY_MS).toISOString(),
        expires_at: new Date(i.expires).toISOString(),
        can_edit: i.invite_only === 1,
      })),
    ]);
  }

  if (fn === 'edit_staff') {
    const name = String(body.p_name ?? '').replace(/\s+/g, ' ').trim();
    const phone = String(body.p_phone ?? '').trim();
    if (name.length > 100) return refuse('The name is too long');
    if (phone && !/^\+?[\d\s()-]{7,30}$/.test(phone)) return refuse('Write the phone number with digits only');
    const who = db
      .prepare(
        `SELECT u.id, u.email, p.full_name, p.phone FROM users u JOIN profiles p ON p.id = u.id
         WHERE u.id = ? AND (p.is_admin = 1 OR (${INVITE_ONLY} AND EXISTS (SELECT 1 FROM staff_invites i WHERE i.user_id = u.id)))`,
      )
      .get(String(body.p_id || ''), NO_PASSWORD) as { id: string; email: string; full_name: string | null; phone: string | null } | undefined;
    if (!who) return refuse('This person is not in the staff list anymore', 409);
    if ((who.full_name || '') === name && (who.phone || '') === phone) return NextResponse.json(null);
    db.prepare('UPDATE profiles SET full_name = ?, phone = ? WHERE id = ?').run(name || null, phone || null, who.id);
    log(auth.email, `changed the name or phone of ${who.email}`);
    return NextResponse.json(null);
  }

  const email = String(body.p_email || '').trim().toLowerCase();
  const level = String(body.p_level || '');
  const position = String(body.p_position ?? '').trim().slice(0, 60) || null;
  if (!isEmail(email) || email.length > 254 || !LEVELS.includes(level)) {
    return refuse('Write the email and choose the access');
  }
  const person = db
    .prepare(
      `SELECT u.id, u.email, u.password_hash, u.confirmed_at, COALESCE(p.is_admin, 0) AS is_admin, COALESCE(p.is_owner, 0) AS is_owner
       FROM users u LEFT JOIN profiles p ON p.id = u.id WHERE lower(u.email) = ?`,
    )
    .get(email) as
    | { id: string; email: string; password_hash: string; confirmed_at: string | null; is_admin: number; is_owner: number }
    | undefined;
  // Nobody can lock themselves out, so there is always at least one owner.
  if (person?.id === auth.id && level !== 'owner') return refuse('You cannot change your own access. Another owner can do it');
  const invite = person && inviteOf(person.id);
  const before = person?.is_admin ? (person.is_owner ? 'owner' : 'staff') : invite ? 'invited' : 'none';
  // The owner's page may be older than a change by another owner, or the person just accepted. Then nothing is saved.
  if (typeof body.p_from === 'string' && body.p_from !== before) {
    return refuse('Nothing was saved. The access of this person changed a moment ago, and the list now shows it.', 409);
  }

  if (level === 'none' && person && invite) {
    db.prepare('DELETE FROM staff_invites WHERE user_id = ?').run(person.id);
    endEarlierLinks(person.id);
    // Only an account made for this invite goes. An older customer without a password keeps theirs, with the bookings.
    if (person.password_hash === NO_PASSWORD && !person.confirmed_at) {
      db.prepare('DELETE FROM users WHERE id = ? AND NOT EXISTS (SELECT 1 FROM bookings WHERE user_id = users.id)').run(person.id);
    }
    log(auth.email, `cancelled the invite of ${person.email}`);
    return NextResponse.json(null);
  }
  // Only the role: the access stays as it is, and an invite that was already emailed stays good.
  if (body.p_role_only === true) {
    if (!person || before === 'none') return refuse('This person has no staff access');
    db.prepare(
      before === 'invited' ? 'UPDATE staff_invites SET position = ? WHERE user_id = ?' : 'UPDATE profiles SET position = ? WHERE id = ?',
    ).run(position, person.id);
    log(auth.email, `set the role of ${person.email} to ${position || 'none'}`);
    return NextResponse.json(null);
  }
  if (level === 'none' && !person?.is_admin) return refuse('This person has no staff access');

  // Someone new, or an address nobody has proved to be theirs yet: they get in through the link we email.
  if (!person || (!person.is_admin && (invite || !person.confirmed_at || person.password_hash === NO_PASSWORD))) {
    if (!mailReady()) return refuse('Emails are not set up on this server, so nobody can be invited');
    const user = { id: person?.id || crypto.randomUUID(), email: person?.email || email };
    if (!person) {
      db.prepare('INSERT INTO users (id, email, password_hash) VALUES (?, ?, ?)').run(user.id, email, NO_PASSWORD);
    } else if (!person.confirmed_at) {
      // Whoever typed this address at sign-up may be a stranger, so that password stops working.
      db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(NO_PASSWORD, user.id);
    }
    db.prepare('INSERT OR IGNORE INTO profiles (id) VALUES (?)').run(user.id);
    db.prepare('INSERT OR REPLACE INTO staff_invites (user_id, level, position, invited_by, expires) VALUES (?, ?, ?, ?, ?)').run(
      user.id,
      level,
      position,
      auth.id,
      Date.now() + INVITE_DAYS * DAY_MS,
    );
    log(auth.email, `invited ${user.email} as ${level}${position ? ` (${position})` : ''}`);
    return NextResponse.json({ invited: true, sent: await sendInvite(req, user, { level, position }) });
  }

  db.prepare('UPDATE profiles SET is_admin = ?, is_owner = ?, position = ? WHERE id = ?').run(
    level === 'none' ? 0 : 1,
    level === 'owner' ? 1 : 0,
    level === 'none' ? null : position,
    person.id,
  );
  log(
    auth.email,
    level === 'none'
      ? `removed staff access from ${person.email}`
      : level === before
        ? `set the role of ${person.email} to ${position || 'none'}`
        : `gave ${level} access to ${person.email}${position ? ` (${position})` : ''}`,
  );
  // They had an account already, so no invite tells them about it.
  if (before === 'none') {
    const sent = await sendMail({
      to: person.email,
      subject: 'You now have TripnTravel staff access',
      headline: 'Welcome to the staff portal',
      message:
        'Your TripnTravel account can now open the staff portal. Sign in with this email and the password you already use. If you forgot it, choose "Forgot password" on the My account page.',
      button: 'Open the staff portal',
      url: new URL('/admin/', safeRedirect(req)).href,
      rows: accessRows(person.email, level, position),
      footer: 'You got this email because the owner of tripntravel.pk gave this address staff access.',
    });
    return NextResponse.json({ invited: false, sent });
  }
  return NextResponse.json(null);
}
