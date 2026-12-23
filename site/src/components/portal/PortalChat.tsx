'use client';

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { uploadFile } from '@/lib/files';
import { useConfirm } from '@/components/useConfirm';
import type { DbFn } from './types';
import { Icon } from './CallPanel';
import { ChatIcon } from './ChatIcons';
import { Avatar, ChatMessage, type MessageActions, type OpenPicture } from './ChatMessage';
import {
  BUCKET, EMOJIS, MAX_CHAT_BYTES, dayLabel, fileExt, lastSeen, listTime, roomFor, shortName, timeOnly, type ChatMessageRow,
} from './chat-shared';
import { VoicePanel } from './VoiceRoom';
import type { ChatOverviewApi } from './useChatOverview';
import type { VoiceApi } from './useVoiceRoom';

const PAGE = 100;
const MOST = 1000;
const POLL_MS = 4000;
const COLS = 'id,room,sender,body,kind,media,name,size,reply_to,edited_at,deleted_at,pinned_at,reactions,created_at';
const STARTERS = ['Salam team 👋', 'Any new bookings today?', 'Please check the receipts tab'];

const parseCall = (text: string): { t?: string; video?: boolean } => {
  try {
    return (JSON.parse(text) as { t?: string; video?: boolean }) || {};
  } catch {
    return {};
  }
};

export function PortalChat({
  db, getToken, run, me, onStartCall, onOpenRef, voice, chat,
}: {
  db: DbFn;
  getToken: () => Promise<string>;
  run: (action: () => Promise<void>) => Promise<void>;
  me: string;
  onStartCall: (other: string, video: boolean) => Promise<void>;
  /** Opens the booking or request with this number. */
  onOpenRef: (ref: string) => Promise<void>;
  voice: VoiceApi;
  chat: ChatOverviewApi;
}) {
  const [voiceView, setVoiceView] = useState(voice.joined);
  const [other, setOther] = useState<string | null>(null);
  // On a narrow screen either the list or the conversation shows, never both.
  const [listOpen, setListOpen] = useState(!voice.joined);
  const [messages, setMessages] = useState<ChatMessageRow[]>([]);
  const [pinned, setPinned] = useState<ChatMessageRow[]>([]);
  const [hasOlder, setHasOlder] = useState(false);
  const [loadingRoom, setLoadingRoom] = useState(true);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [replyTo, setReplyTo] = useState<ChatMessageRow | null>(null);
  const [editing, setEditing] = useState<ChatMessageRow | null>(null);
  const [editText, setEditText] = useState('');
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState('');
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [newFrom, setNewFrom] = useState<string | null>(null);
  const [away, setAway] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [search, setSearch] = useState<string | null>(null);
  const [found, setFound] = useState<ChatMessageRow[] | null>(null);
  const [picture, setPicture] = useState<OpenPicture | null>(null);
  const [confirm, confirmDialog] = useConfirm();

  const room = roomFor(me, other);
  const draft = editing ? editText : drafts[room] || '';
  const setDraft = (text: string) => (editing ? setEditText(text) : setDrafts((all) => ({ ...all, [room]: text })));

  const logRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLTextAreaElement>(null);
  const pickerRef = useRef<HTMLInputElement>(null);
  const pictureRef = useRef<HTMLDialogElement>(null);
  const versionRef = useRef(0);
  const roomRef = useRef('');
  const askedRef = useRef(0);
  const shownRef = useRef(0);
  const limitRef = useRef(PAGE);
  const firstRef = useRef(true);
  const seenRef = useRef('');
  const jumpRef = useRef<string | null>(null);
  const placeRef = useRef<'end' | { before: number } | null>(null);
  const refreshList = chat.refresh;

  const toEnd = () => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  };

  const flash = useCallback((id: string) => {
    const el = logRef.current?.querySelector(`[data-id="${CSS.escape(id)}"]`);
    if (!el) return false;
    el.scrollIntoView({ block: 'center' });
    el.classList.add('flash');
    setTimeout(() => el.classList.remove('flash'), 1600);
    return true;
  }, []);

  const refresh = useCallback(
    async (target: string, v: number, keepPlace = false) => {
      const asked = ++askedRef.current;
      const where = `room=eq.${encodeURIComponent(target)}`;
      const [rows, pins] = await Promise.all([
        db<ChatMessageRow[]>(
          `staff_messages?select=${COLS}&${where}${target === 'team' ? '&kind=neq.call' : ''}&order=created_at.desc&limit=${limitRef.current}`,
        ),
        db<ChatMessageRow[]>(`staff_messages?select=${COLS}&${where}&pinned_at=gt.0&order=pinned_at.desc&limit=5`),
      ]);
      // A slow answer to an earlier question must not replace a newer one.
      if (v !== versionRef.current || asked < shownRef.current) return;
      shownRef.current = asked;
      const el = logRef.current;
      const first = firstRef.current;
      const atEnd = first || !el || el.scrollHeight - el.scrollTop - el.clientHeight < 60;
      const before = el ? el.scrollHeight : 0;
      firstRef.current = false;
      const ordered = [...rows].reverse();
      setMessages(ordered);
      setPinned(pins);
      setHasOlder(rows.length >= limitRef.current && limitRef.current < MOST);
      setLoadingRoom(false);
      placeRef.current = keepPlace ? { before } : atEnd ? 'end' : null;

      // Read only counts when the conversation is really on the screen.
      const newest = ordered[ordered.length - 1]?.created_at || '';
      if (newest > seenRef.current && el?.offsetParent && !document.hidden) {
        const firstLook = !seenRef.current;
        seenRef.current = newest;
        // Not waited for: sending and editing must not be held up by the read mark.
        db<string | null>('rpc/chat_seen', { method: 'POST', body: { p_room: target, p_at: newest } })
          .then((previous) => {
            if (v !== versionRef.current) return;
            if (firstLook && previous) setNewFrom(previous);
            return refreshList();
          })
          .catch(() => {
            if (v === versionRef.current) seenRef.current = ''; // try again on the next round
          });
      }
    },
    [db, refreshList],
  );

  // Scroll once the new messages are really on the page, before they are painted.
  useLayoutEffect(() => {
    const log = logRef.current;
    const place = placeRef.current;
    placeRef.current = null;
    if (!log) return;
    if (jumpRef.current) {
      flash(jumpRef.current);
      jumpRef.current = null;
    } else if (place === 'end') log.scrollTop = log.scrollHeight;
    else if (place) log.scrollTop += log.scrollHeight - place.before;
  }, [messages, flash]);

  useEffect(() => {
    versionRef.current += 1;
    const v = versionRef.current;
    roomRef.current = room;
    limitRef.current = PAGE;
    firstRef.current = true;
    seenRef.current = '';
    void run(() => refresh(room, v));
    const id = setInterval(() => {
      refresh(room, v).catch(() => {});
    }, POLL_MS);
    return () => {
      versionRef.current += 1;
      clearInterval(id);
    };
  }, [room, refresh, run]);

  // The writing box grows with the text.
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    box.style.height = 'auto';
    box.style.height = `${Math.min(box.scrollHeight + 2, 140)}px`;
  }, [draft, listOpen, voiceView]);

  useEffect(() => {
    if (picture && pictureRef.current && !pictureRef.current.open) pictureRef.current.showModal();
  }, [picture]);

  const term = (search || '').replace(/[,()*%]/g, ' ').trim();
  useEffect(() => {
    if (term.length < 2) return;
    let active = true;
    const id = setTimeout(() => {
      const like = encodeURIComponent(`*${term}*`);
      db<ChatMessageRow[]>(
        `staff_messages?select=${COLS}&room=eq.${encodeURIComponent(room)}&kind=neq.call&or=(body.ilike.${like},name.ilike.${like})&order=created_at.desc&limit=50`,
      )
        .then((rows) => {
          if (active) setFound(rows);
        })
        .catch(() => {
          if (active) setFound([]);
        });
    }, 300);
    return () => {
      active = false;
      clearTimeout(id);
    };
  }, [term, room, db]);

  // Always the conversation on the screen now, even when a send that began in another one has just finished.
  const reload = () => refresh(roomRef.current, versionRef.current);

  const openRoom = (email: string | null) => {
    setVoiceView(false);
    setListOpen(false);
    setSearch(null);
    setFound(null);
    setEmojiOpen(false);
    if (email === other) {
      // Coming back from the list on a phone: load now, so the messages count as read straight away.
      requestAnimationFrame(() => {
        toEnd();
        reload().catch(() => {});
      });
      return;
    }
    setReplyTo(null);
    setEditing(null);
    setOpenId(null);
    setNewFrom(null);
    setAway(false);
    setMessages([]);
    setPinned([]);
    setLoadingRoom(true);
    setOther(email);
  };
  const openVoice = () => {
    setVoiceView(true);
    setListOpen(false);
  };

  const action = (fn: string, body: Record<string, unknown>) =>
    void run(async () => {
      await db(`rpc/${fn}`, { method: 'POST', body });
      await reload();
    });

  const jump = (id: string) => {
    setSearch(null);
    setFound(null);
    requestAnimationFrame(() => {
      if (flash(id)) return;
      limitRef.current = MOST;
      jumpRef.current = id;
      reload().catch(() => {});
    });
  };

  const actions: MessageActions = {
    reply: (m) => {
      setEditing(null);
      setReplyTo(m);
      boxRef.current?.focus();
    },
    edit: (m) => {
      setReplyTo(null);
      setEditing(m);
      setEditText(m.body);
      boxRef.current?.focus();
    },
    remove: (m) =>
      void confirm(m.media ? 'Delete this file for everyone?' : 'Delete this message for everyone?').then((yes) => {
        if (yes) action('chat_delete', { p_id: m.id });
      }),
    pin: (m) => action('chat_pin', { p_id: m.id }),
    copy: (m) => void run(() => navigator.clipboard.writeText(m.body)),
    react: (m, emoji) => action('chat_react', { p_id: m.id, p_emoji: emoji }),
    jump,
    openRef: (ref) => void run(() => onOpenRef(ref)),
    picture: setPicture,
  };

  const send = async () => {
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    setEmojiOpen(false);
    await run(async () => {
      if (editing) {
        await db('rpc/chat_edit', { method: 'POST', body: { p_id: editing.id, p_body: body } });
        setEditing(null);
        await reload();
        return;
      }
      await db('staff_messages', {
        method: 'POST',
        prefer: 'return=minimal',
        body: { room, sender: me, kind: 'text', body, reply_to: replyTo?.id ?? null },
      });
      setDraft('');
      setReplyTo(null);
      await reload();
      requestAnimationFrame(toEnd);
    }).finally(() => setSending(false));
  };

  const sendFiles = async (files: File[]) => {
    if (!files.length || uploading) return;
    const tooBig = files.find((f) => f.size > MAX_CHAT_BYTES);
    if (tooBig) throw new Error(`"${tooBig.name}" is over 50 MB. Send a smaller file.`);
    const empty = files.find((f) => !f.size);
    if (empty) throw new Error(`"${empty.name}" is empty or a folder. Zip a folder first.`);
    try {
      for (const [i, file] of files.entries()) {
        setUploading(files.length > 1 ? `Sending ${i + 1} of ${files.length}: ${file.name}` : `Sending ${file.name}`);
        const path = `chat/${crypto.randomUUID()}.${fileExt(file.name) || 'bin'}`;
        await uploadFile(await getToken(), path, file, BUCKET);
        await db('staff_messages', {
          method: 'POST',
          prefer: 'return=minimal',
          body: {
            room,
            sender: me,
            kind: /^image\/(jpeg|png|webp|gif)$/.test(file.type) ? 'image' : file.type.startsWith('video/') ? 'video' : 'file',
            body: '',
            media: path,
            name: file.name.slice(-120),
            size: file.size,
            reply_to: i === 0 ? (replyTo?.id ?? null) : null,
          },
        });
      }
      setReplyTo(null);
    } finally {
      setUploading('');
      await reload().catch(() => {});
      requestAnimationFrame(toEnd);
    }
  };

  const nameOf = (email: string) => chat.people.find((p) => p.email === email)?.name || shortName(email);
  const roomInfo = (r: string) => chat.rooms.find((x) => x.room === r);
  const colleagues = chat.people
    .filter((p) => p.email !== me)
    .sort((a, b) => (roomInfo(roomFor(me, b.email))?.last_at || '').localeCompare(roomInfo(roomFor(me, a.email))?.last_at || ''));
  const otherPerson = chat.people.find((p) => p.email === other);
  const onlineCount = chat.people.filter((p) => p.online).length;

  const lastMine = [...messages].reverse().find((m) => m.sender === me && m.kind !== 'call' && !m.deleted_at);
  const readers = lastMine
    ? chat.reads.filter((r) => r.room === room && r.email !== me && r.read_at >= lastMine.created_at).map((r) => nameOf(r.email))
    : [];
  const seenText = !readers.length ? '' : other ? 'Seen' : `Seen by ${readers.slice(0, 3).join(', ')}${readers.length > 3 ? ` +${readers.length - 3}` : ''}`;
  const shown = messages.filter((m) => m.kind !== 'call' || !parseCall(m.body).t || parseCall(m.body).t === 'offer');
  const firstNew = newFrom ? shown.find((m) => m.created_at > newFrom && m.sender !== me)?.id : undefined;

  const preview = (r: string) => {
    const info = roomInfo(r);
    return info ? `${info.sender === me ? 'You: ' : r === 'team' ? `${nameOf(info.sender)}: ` : ''}${info.text}` : '';
  };
  const row = (key: string, picture_: React.ReactNode, name: string, r: string, fallback: string, email: string | null, extra?: string) => {
    const info = roomInfo(r);
    return (
      <button
        key={key}
        type="button"
        className="chat-person"
        aria-pressed={!voiceView && other === email}
        onClick={() => openRoom(email)}
      >
        {picture_}
        <span className="chat-person-name">
          <b>{name}</b>
          <small>{preview(r) || fallback}</small>
        </span>
        <span className="chat-person-side">
          {info ? <small>{listTime(info.last_at)}</small> : null}
          {info?.unread ? <span className="chat-unread">{info.unread > 99 ? '99+' : info.unread}<span className="sr-only"> unread</span></span> : null}
        </span>
        {extra ? <span className="sr-only">{extra}</span> : null}
      </button>
    );
  };

  const back = (
    <button type="button" className="chat-icon-btn chat-back" aria-label="Back to conversations" onClick={() => setListOpen(true)}>
      <ChatIcon name="back" />
    </button>
  );

  return (
    <div className="chat-shell">
      {confirmDialog}
      <div className={listOpen ? 'chat-app show-list' : 'chat-app'}>
        <aside className="chat-people" aria-label="Conversations">
          <p className="chat-section">Team</p>
          {row('team', <span className="chat-hash" aria-hidden="true">#</span>, 'Whole team', 'team', 'Everyone on the staff portal', null)}
          <button type="button" className="chat-person" aria-pressed={voiceView} onClick={openVoice}>
            <span className="chat-hash" aria-hidden="true"><ChatIcon name="sound" size={18} /></span>
            <span className="chat-person-name">
              <b>Voice room</b>
              <small>{voice.members.length ? `${voice.members.length} talking now` : 'Nobody is in it'}</small>
            </span>
            {voice.members.length ? <span className="voice-count">{voice.members.length}</span> : null}
          </button>
          <p className="chat-section">Direct messages</p>
          {colleagues.map((p) =>
            row(
              p.email,
              <Avatar email={p.email} name={p.name || p.email} size={36} online={p.online} />,
              p.name || shortName(p.email),
              roomFor(me, p.email),
              p.online ? 'Online now' : p.position || lastSeen(p.last_seen),
              p.email,
              p.online ? ' (online)' : ' (offline)',
            ),
          )}
          {chat.ready && !colleagues.length ? <p className="note">Your colleagues show up here once they have a staff account.</p> : null}
        </aside>

        {voiceView ? (
          <section className="chat-main">
            <VoicePanel voice={voice} run={run} back={back} />
          </section>
        ) : (
          <section
            className="chat-main"
            onDragOver={(e) => {
              if (!e.dataTransfer.types.includes('Files')) return;
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
            }}
            onDrop={(e) => {
              if (!e.dataTransfer.files.length) return;
              e.preventDefault();
              setDragging(false);
              const files = [...e.dataTransfer.files];
              void run(() => sendFiles(files));
            }}
          >
            <div className="chat-head">
              {back}
              <div className="chat-head-title">
                {other ? (
                  <Avatar email={other} name={nameOf(other)} size={36} online={Boolean(otherPerson?.online)} />
                ) : (
                  <span className="chat-hash big" aria-hidden="true">#</span>
                )}
                <div>
                  <b>{other ? nameOf(other) : 'Whole team'}</b>
                  <small>
                    {other
                      ? otherPerson?.online ? 'Online now' : lastSeen(otherPerson?.last_seen ?? null)
                      : `${chat.people.filter((p) => !p.gone).length} staff · ${onlineCount} online`}
                  </small>
                </div>
              </div>
              <div className="chat-head-actions">
                <button
                  type="button"
                  className="chat-icon-btn"
                  aria-label="Search this conversation"
                  title="Search"
                  aria-expanded={search !== null}
                  onClick={() => {
                    setSearch(search === null ? '' : null);
                    setFound(null);
                  }}
                >
                  <ChatIcon name="search" />
                </button>
                {other ? (
                  <>
                    <button type="button" className="chat-icon-btn" aria-label={`Voice call ${nameOf(other)}`} title="Voice call" onClick={() => void run(() => onStartCall(other, false))}>
                      <Icon name="accept" />
                    </button>
                    <button type="button" className="chat-icon-btn" aria-label={`Video call ${nameOf(other)}`} title="Video call" onClick={() => void run(() => onStartCall(other, true))}>
                      <Icon name="cam" />
                    </button>
                  </>
                ) : (
                  <button type="button" className="chat-icon-btn" aria-label="Open the voice room" title="Voice room" onClick={openVoice}>
                    <ChatIcon name="sound" />
                  </button>
                )}
              </div>
            </div>

            {search !== null ? (
              <div className="chat-search">
                <input
                  type="search"
                  autoFocus
                  placeholder="Search messages and file names"
                  aria-label="Search messages and file names"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setFound(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setSearch(null);
                  }}
                />
                {term.length >= 2 ? (
                  <div className="chat-found" role="status">
                    {found === null ? <p className="note">Searching…</p> : !found.length ? <p className="note">Nothing found.</p> : null}
                    {(found || []).map((m) => (
                      <button key={m.id} type="button" onClick={() => jump(m.id)}>
                        <b>{m.sender === me ? 'You' : nameOf(m.sender)}</b> <small>{dayLabel(m.created_at)}, {timeOnly(m.created_at)}</small>
                        <span>{m.body || m.name}</span>
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : pinned.length ? (
              <div className="chat-pinned">
                <ChatIcon name="pin" size={16} />
                <button type="button" className="chat-pinned-text" onClick={() => jump(pinned[0].id)}>
                  <b>Pinned{pinned.length > 1 ? ` (newest of ${pinned.length})` : ''}</b>
                  <span>{pinned[0].body || pinned[0].name}</span>
                </button>
                <button type="button" className="chat-mini-btn" aria-label="Unpin this message" title="Unpin" onClick={() => actions.pin(pinned[0])}>
                  <ChatIcon name="close" size={16} />
                </button>
              </div>
            ) : null}

            <div className="chat-log-wrap">
              <div
                ref={logRef}
                className="chat-log"
                aria-live="polite"
                onLoadCapture={() => {
                  // A picture that finishes loading must not push the newest message out of view.
                  if (!away) toEnd();
                }}
                onScroll={(e) => {
                  const el = e.currentTarget;
                  setAway(el.scrollHeight - el.scrollTop - el.clientHeight > 200);
                }}
              >
                {loadingRoom ? (
                  <div className="chat-empty"><span>Loading messages…</span></div>
                ) : !shown.length ? (
                  <div className="chat-empty">
                    <span className="chat-empty-icon"><ChatIcon name="chat" size={30} /></span>
                    <b>{other ? `Message ${nameOf(other)}` : 'Start the team chat'}</b>
                    <span>{other ? 'Only the two of you can read this.' : 'Everyone on the staff portal can read this.'}</span>
                    {!other ? (
                      <span className="chat-starters">
                        {STARTERS.map((s) => (
                          <button key={s} type="button" onClick={() => { setDraft(s); boxRef.current?.focus(); }}>{s}</button>
                        ))}
                      </span>
                    ) : null}
                  </div>
                ) : (
                  <>
                    {hasOlder ? (
                      <button
                        type="button"
                        className="chat-older"
                        onClick={() => {
                          limitRef.current = Math.min(MOST, limitRef.current + PAGE);
                          void run(() => refresh(room, versionRef.current, true));
                        }}
                      >
                        Load older messages
                      </button>
                    ) : null}
                    {shown.map((m, i) => {
                      const prev = shown[i - 1];
                      const newDay = !prev || dayLabel(prev.created_at) !== dayLabel(m.created_at);
                      const grouped =
                        !newDay && m.id !== firstNew && prev.sender === m.sender && prev.kind !== 'call' &&
                        Date.parse(m.created_at) - Date.parse(prev.created_at) < 5 * 60000;
                      return (
                        <React.Fragment key={m.id}>
                          {newDay ? <p className="chat-day"><span>{dayLabel(m.created_at)}</span></p> : null}
                          {m.id === firstNew ? <p className="chat-day new"><span>New messages</span></p> : null}
                          {m.kind === 'call' ? (
                            <p className="chat-system">
                              {parseCall(m.body).video ? 'Video call' : 'Voice call'} · {m.sender === me ? 'you called' : `${nameOf(m.sender)} called`} · {timeOnly(m.created_at)}
                            </p>
                          ) : (
                            <ChatMessage
                              m={m}
                              me={me}
                              grouped={grouped}
                              quoted={m.reply_to ? messages.find((q) => q.id === m.reply_to) : undefined}
                              nameOf={nameOf}
                              seen={m.id === lastMine?.id ? seenText : undefined}
                              open={openId === m.id}
                              onOpen={setOpenId}
                              actions={actions}
                              getToken={getToken}
                              run={run}
                            />
                          )}
                        </React.Fragment>
                      );
                    })}
                  </>
                )}
              </div>
              {away ? (
                <button type="button" className="chat-to-end" aria-label="Go to the newest message" title="Newest message" onClick={toEnd}>
                  <ChatIcon name="down" />
                </button>
              ) : null}
              {dragging ? <div className="chat-drop">Drop files to send them</div> : null}
            </div>

            {replyTo || editing ? (
              <div className="chat-context">
                <ChatIcon name={editing ? 'edit' : 'reply'} size={18} />
                <span>
                  <b>{editing ? 'Editing your message' : `Replying to ${replyTo!.sender === me ? 'yourself' : nameOf(replyTo!.sender)}`}</b>
                  <small>{(editing || replyTo)!.body || (editing || replyTo)!.name}</small>
                </span>
                <button type="button" className="chat-mini-btn" aria-label="Cancel" title="Cancel" onClick={() => { setReplyTo(null); setEditing(null); }}>
                  <ChatIcon name="close" size={16} />
                </button>
              </div>
            ) : null}
            {uploading ? <p className="chat-sending" role="status">{uploading}</p> : null}
            {emojiOpen ? (
              <div className="chat-emojis" role="group" aria-label="Emoji">
                {EMOJIS.map((emoji) => (
                  <button key={emoji} type="button" onClick={() => { setDraft(draft + emoji); boxRef.current?.focus(); }}>{emoji}</button>
                ))}
              </div>
            ) : null}

            <form
              className="chat-send"
              onSubmit={(e) => {
                e.preventDefault();
                void send();
              }}
            >
              <button
                type="button"
                className="chat-icon-btn"
                disabled={Boolean(uploading) || Boolean(editing)}
                aria-label="Attach files"
                title="Attach files: PDF, Word, Excel, pictures, video, ZIP or any other, up to 50 MB each"
                onClick={() => pickerRef.current?.click()}
              >
                <ChatIcon name="attach" />
              </button>
              <input
                ref={pickerRef}
                type="file"
                multiple
                hidden
                onChange={(e) => {
                  const files = [...(e.target.files || [])];
                  e.target.value = '';
                  void run(() => sendFiles(files));
                }}
              />
              <button type="button" className="chat-icon-btn" aria-label="Emoji" title="Emoji" aria-expanded={emojiOpen} onClick={() => setEmojiOpen((v) => !v)}>
                <ChatIcon name="smile" />
              </button>
              <textarea
                ref={boxRef}
                rows={1}
                maxLength={2000}
                placeholder={other ? `Message ${nameOf(other)}` : 'Message the team'}
                aria-label="Message"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    void send();
                  } else if (e.key === 'Escape' && (replyTo || editing)) {
                    setReplyTo(null);
                    setEditing(null);
                  }
                }}
                onPaste={(e) => {
                  const files = [...e.clipboardData.files];
                  // Text copied from Excel or Word also carries a picture of itself: then the text is what is wanted.
                  if (files.length && !e.clipboardData.getData('text/plain')) {
                    e.preventDefault();
                    void run(() => sendFiles(files));
                  }
                }}
              />
              <button className="chat-send-btn" type="submit" disabled={sending || !draft.trim()} aria-label={editing ? 'Save the change' : 'Send message'} title={editing ? 'Save (Enter)' : 'Send (Enter)'}>
                <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
                  <path d="M3.4 20.4 21 12 3.4 3.6 3.4 10l12 2-12 2z" />
                </svg>
              </button>
            </form>
            <p className="chat-hint">Shift+Enter for a new line · drop or paste any files, up to 50 MB each</p>
          </section>
        )}
      </div>

      {picture ? (
        <dialog
          ref={pictureRef}
          className="chat-viewer"
          aria-label={picture.name}
          onClose={() => setPicture(null)}
          onClick={(e) => {
            if (e.target === e.currentTarget) e.currentTarget.close();
          }}
        >
          <div className="chat-viewer-bar">
            <span>{picture.name}</span>
            <button type="button" className="btn" onClick={picture.save}>Download</button>
            <button type="button" className="chat-icon-btn" aria-label="Close" onClick={() => pictureRef.current?.close()}><ChatIcon name="close" /></button>
          </div>
          <img src={picture.src} alt={picture.name} />
        </dialog>
      ) : null}
    </div>
  );
}
