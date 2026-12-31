import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { resolveUploadDir } from './local-db';

/** The staff chat: who may see which conversation, and every change to a message. */

const MAX_TEXT = 2000;
export const REACTIONS = ['👍', '❤️', '😂', '🙏', '✅', '👀'];

/** SQL for the messages this person may see: the team room, and direct messages they are part of. */
export const roomRule = (email: string) => ({
  clause: "(room = 'team' OR instr('|' || lower(substr(room, 4)) || '|', ?) > 0)",
  value: `|${email.toLowerCase()}|`,
});

export function canUseRoom(room: string, email: string): boolean {
  if (room === 'team') return true;
  return room.startsWith('dm:') && room.slice(3).toLowerCase().split('|').includes(email.toLowerCase());
}

interface Row {
  id: string;
  room: string;
  sender: string;
  body: string;
  kind: string;
  media: string | null;
  name: string | null;
  reactions: string;
  pinned_at: string | null;
  deleted_at: string | null;
  created_at: string;
}

type Result = { status: number; data: unknown };
const ok = (data: unknown = null): Result => ({ status: 200, data });
const bad = (message: string, status = 400): Result => ({ status, data: { message } });

export function addMessage(db: DatabaseSync, me: string, body: Record<string, unknown>): Result {
  const room = String(body.room || 'team');
  if (!canUseRoom(room, me)) return bad('You are not part of this conversation', 403);
  const kind = String(body.kind || 'text');
  if (!['text', 'image', 'video', 'file', 'call'].includes(kind)) return bad('Unknown kind of message');
  const text = String(body.body || '');
  // A call message holds the connection details, which are long.
  if (kind === 'call' && text.length > 100_000) return bad('That call could not be started');
  if (kind !== 'call' && kind !== 'text' && text.length > MAX_TEXT) return bad(`Keep a message under ${MAX_TEXT} letters`);
  if (kind === 'text' && (!text.trim() || text.length > MAX_TEXT)) {
    return bad(text.trim() ? `Keep a message under ${MAX_TEXT} letters` : 'Write a message first');
  }
  const replyTo = body.reply_to
    ? (db.prepare('SELECT id FROM staff_messages WHERE id = ? AND room = ?').get(String(body.reply_to), room) as { id: string } | undefined)
    : undefined;
  const id = crypto.randomUUID();
  // The sender is always the signed-in person, whatever the page sent.
  db.prepare(
    `INSERT INTO staff_messages (id, room, sender, body, kind, media, name, size, reply_to)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id, room, me, text, kind,
    body.media ? String(body.media) : null,
    body.name ? String(body.name).slice(0, 120) : null,
    Number(body.size) > 0 ? Number(body.size) : null,
    replyTo?.id ?? null,
  );
  return { status: 201, data: db.prepare('SELECT * FROM staff_messages WHERE id = ?').get(id) };
}

function overview(db: DatabaseSync, me: string): Result {
  const rule = roomRule(me);
  const people = db
    .prepare(
      `SELECT u.email, p.full_name AS name, p.position, s.last_seen
       FROM profiles p JOIN users u ON u.id = p.id LEFT JOIN staff_presence s ON lower(s.email) = lower(u.email)
       WHERE p.is_admin = 1 ORDER BY p.full_name`,
    )
    .all() as Array<{ email: string; name: string | null; position: string | null; last_seen: string | null }>;
  const rooms = db
    .prepare(
      `SELECT m.room,
              SUM(CASE WHEN m.sender <> ? AND m.deleted_at IS NULL AND m.created_at > COALESCE(r.read_at, '') THEN 1 ELSE 0 END) AS unread,
              MAX(m.created_at) AS last_at
       FROM staff_messages m LEFT JOIN staff_reads r ON r.room = m.room AND r.email = ?
       WHERE m.kind <> 'call' AND ${rule.clause.replaceAll('room', 'm.room')}
       GROUP BY m.room`,
    )
    .all(me, me, rule.value) as Array<{ room: string; unread: number; last_at: string }>;
  const lastOf = db.prepare(
    "SELECT sender, kind, body, name, deleted_at FROM staff_messages WHERE room = ? AND kind <> 'call' ORDER BY created_at DESC LIMIT 1",
  );
  return ok({
    people: people.map((p) => ({ ...p, online: Boolean(p.last_seen) && Date.now() - Date.parse(p.last_seen!) < 90000 })),
    rooms: rooms.map((r) => {
      const m = lastOf.get(r.room) as Pick<Row, 'sender' | 'kind' | 'body' | 'name' | 'deleted_at'>;
      const text = m.deleted_at ? 'Message deleted' : m.kind === 'text' ? m.body.slice(0, 90) : m.kind === 'image' ? 'Photo' : m.name || 'File';
      return { ...r, sender: m.sender, text };
    }),
    reads: db.prepare(`SELECT email, room, read_at FROM staff_reads WHERE ${rule.clause}`).all(rule.value),
  });
}

/** Handles the chat_* functions. The caller has already checked that this is a staff member. */
export async function chatAction(db: DatabaseSync, fn: string, me: string, body: Record<string, unknown>): Promise<Result> {
  if (fn === 'chat_overview') return overview(db, me);

  if (fn === 'chat_seen') {
    const room = String(body.p_room || '');
    const at = String(body.p_at || '');
    if (!canUseRoom(room, me) || !/^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(at)) return bad('Nothing to mark as read');
    const now = new Date().toISOString();
    const before = db.prepare('SELECT read_at FROM staff_reads WHERE email = ? AND room = ?').get(me, room) as { read_at: string } | undefined;
    db.prepare(
      `INSERT INTO staff_reads (email, room, read_at) VALUES (?, ?, ?)
       ON CONFLICT(email, room) DO UPDATE SET read_at = MAX(read_at, excluded.read_at)`,
    ).run(me, room, at < now ? at : now);
    return ok(before?.read_at ?? null);
  }

  const m = db.prepare('SELECT * FROM staff_messages WHERE id = ?').get(String(body.p_id || '')) as unknown as Row | undefined;
  if (!m || m.deleted_at || m.kind === 'call' || !canUseRoom(m.room, me)) return bad('That message is no longer there', 404);

  if (fn === 'chat_react') {
    const emoji = String(body.p_emoji || '');
    if (!REACTIONS.includes(emoji)) return bad('Unknown reaction');
    const all = JSON.parse(m.reactions || '{}') as Record<string, string[]>;
    const who = all[emoji] || [];
    const next = who.includes(me) ? who.filter((e) => e !== me) : [...who, me];
    if (next.length) all[emoji] = next;
    else delete all[emoji];
    db.prepare('UPDATE staff_messages SET reactions = ? WHERE id = ?').run(JSON.stringify(all), m.id);
    return ok();
  }

  if (fn === 'chat_pin') {
    db.prepare('UPDATE staff_messages SET pinned_at = ? WHERE id = ?').run(m.pinned_at ? null : new Date().toISOString(), m.id);
    return ok();
  }

  if (m.sender !== me) return bad('You can only change your own messages', 403);

  if (fn === 'chat_edit') {
    const text = String(body.p_body || '').trim();
    if (m.kind !== 'text' || !text || text.length > MAX_TEXT) return bad('Write a message first');
    db.prepare('UPDATE staff_messages SET body = ?, edited_at = ? WHERE id = ?').run(text, new Date().toISOString(), m.id);
    return ok();
  }

  if (fn === 'chat_delete') {
    db.prepare(
      "UPDATE staff_messages SET body = '', media = NULL, name = NULL, size = NULL, reactions = '{}', pinned_at = NULL, deleted_at = ? WHERE id = ?",
    ).run(new Date().toISOString(), m.id);
    // Only a file this chat made itself is removed, by its own random name.
    if (m.media && /^chat\/[0-9a-f-]{36}\.[a-z0-9]{1,8}$/.test(m.media)) {
      await fs.unlink(path.join(resolveUploadDir(), 'staff-chat', 'chat', path.basename(m.media))).catch(() => {});
    }
    return ok();
  }
  return bad('Unknown chat action', 404);
}
