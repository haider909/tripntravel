export const BUCKET = 'staff-chat';
export const MAX_CHAT_BYTES = 50 * 1024 * 1024;
export const REACTIONS = ['👍', '❤️', '😂', '🙏', '✅', '👀'];
export const EMOJIS = [
  '😀', '😂', '😊', '😍', '🤔', '😅', '😢', '😡', '👍', '👎', '👏', '🙏',
  '🤝', '💪', '❤️', '🎉', '🔥', '⭐', '✅', '❌', '⏰', '📞', '✈️', '🕋',
];

export interface ChatMessageRow {
  id: string;
  room: string;
  sender: string;
  body: string;
  kind: string;
  media: string | null;
  name: string | null;
  size: number | null;
  reply_to: string | null;
  edited_at: string | null;
  deleted_at: string | null;
  pinned_at: string | null;
  reactions: Record<string, string[]>;
  created_at: string;
}

export interface ChatPerson {
  email: string;
  name: string | null;
  position: string | null;
  last_seen: string | null;
  online: boolean;
  gone?: boolean;
}

export interface ChatRoom {
  room: string;
  unread: number;
  last_at: string;
  sender: string;
  text: string;
}

export interface ChatOverview {
  people: ChatPerson[];
  rooms: ChatRoom[];
  reads: Array<{ email: string; room: string; read_at: string }>;
}

export function roomFor(me: string, other: string | null): string {
  return other ? `dm:${[me, other].sort().join('|')}` : 'team';
}

export const shortName = (email: string) => email.split('@')[0];

export const dayLabel = (d: string) => {
  const date = new Date(d);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return 'Today';
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return date.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
};
export const timeOnly = (d: string) => new Date(d).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
/** Short time for the list: a clock time today, otherwise the date. */
export const listTime = (d: string) =>
  dayLabel(d) === 'Today' ? timeOnly(d) : new Date(d).toLocaleDateString([], { day: 'numeric', month: 'short' });

export function lastSeen(iso: string | null): string {
  if (!iso) return 'Not signed in yet';
  const mins = Math.max(1, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (mins < 60) return `Last seen ${mins} min ago`;
  if (mins < 60 * 24) return `Last seen ${Math.round(mins / 60)} h ago`;
  return `Last seen ${new Date(iso).toLocaleDateString([], { day: 'numeric', month: 'short' })}`;
}

export const fileExt = (name: string) => (name.match(/\.([a-z0-9]{1,8})$/i)?.[1] || '').toLowerCase();
export const fileSize = (bytes: number | null) =>
  !bytes ? '' : bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

/** What the browser can show in the page. Everything else is a download. */
export const PLAYABLE: Record<string, string> = {
  mp4: 'video/mp4', webm: 'video/webm', mov: 'video/mp4', m4v: 'video/mp4',
  mp3: 'audio/mpeg', m4a: 'audio/mp4', ogg: 'audio/ogg', opus: 'audio/ogg', wav: 'audio/wav', aac: 'audio/aac',
};
const GROUPS: Array<[string, string[]]> = [
  ['pdf', ['pdf']],
  ['doc', ['doc', 'docx', 'txt', 'rtf', 'odt', 'pages']],
  ['sheet', ['xls', 'xlsx', 'csv', 'ods', 'numbers']],
  ['slides', ['ppt', 'pptx', 'odp', 'key']],
  ['zip', ['zip', 'rar', '7z', 'gz', 'tar']],
];
export const fileGroup = (ext: string) => GROUPS.find(([, list]) => list.includes(ext))?.[0] ?? 'other';
