'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { downloadFile, fetchFileBlob, uploadFile } from '@/lib/files';
import type { DbFn, StaffPresenceRow } from './types';
import { Icon } from './CallPanel';
import { VoicePanel } from './VoiceRoom';
import type { VoiceApi } from './useVoiceRoom';

const BUCKET = 'staff-chat';
const MAX_CHAT_BYTES = 50 * 1024 * 1024;

export interface ChatMessageRow {
  id: string;
  room: string;
  sender: string;
  body: string;
  kind: string;
  media: string | null;
  name: string | null;
  size: number | null;
  created_at: string;
}

const shortName = (email: string) => email.split('@')[0];
const dayLabel = (d: string) => {
  const date = new Date(d);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return 'Today';
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return date.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
};
const timeOnly = (d: string) =>
  new Date(d).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const hue = (email: string) => {
  let h = 0;
  for (const ch of email) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return h;
};
function Avatar({ email, size = 36, online }: { email: string; size?: number; online?: boolean }) {
  return (
    <span
      className="chat-avatar"
      style={{ width: size, height: size, fontSize: size * 0.42, background: `hsl(${hue(email)} 55% 42%)` }}
      aria-hidden="true"
    >
      {email.charAt(0).toUpperCase()}
      {online !== undefined ? <i className={online ? 'dot on' : 'dot'} /> : null}
    </span>
  );
}
const parseJson = (text: string): Record<string, unknown> => {
  try {
    return (JSON.parse(text) as Record<string, unknown>) || {};
  } catch {
    return {};
  }
};

export function roomFor(me: string, other: string | null): string {
  return other ? `dm:${[me, other].sort().join('|')}` : 'team';
}

function ChatImageAttachment({
  media,
  name,
  getToken,
  onSave,
}: {
  media: string;
  name: string;
  getToken: () => Promise<string>;
  onSave: () => void;
}) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let objUrl: string | null = null;
    (async () => {
      const blob = await fetchFileBlob(await getToken(), media, BUCKET);
      if (!active) return;
      objUrl = URL.createObjectURL(blob);
      setSrc(objUrl);
    })().catch(() => {
      if (active) setFailed(true);
    });
    return () => {
      active = false;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [media, getToken]);

  if (failed) {
    return (
      <button type="button" className="textlink" onClick={onSave}>
        ⬇ {name}
      </button>
    );
  }
  if (!src) return <span className="note">Loading {name}…</span>;
  return (
    <img
      src={src}
      alt={name}
      className="chat-img"
      title="Click to download"
      onClick={onSave}
    />
  );
}

export function PortalChat({
  db,
  getToken,
  run,
  me,
  onStartCall,
  voice,
}: {
  db: DbFn;
  getToken: () => Promise<string>;
  run: (action: () => Promise<void>) => Promise<void>;
  me: string;
  onStartCall: (other: string, video: boolean) => Promise<void>;
  voice: VoiceApi;
}) {
  const [voiceView, setVoiceView] = useState(voice.joined);
  const [people, setPeople] = useState<StaffPresenceRow[]>([]);
  const [other, setOther] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessageRow[]>([]);
  const [loadingRoom, setLoadingRoom] = useState(true);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);

  const historyRef = useRef<HTMLDivElement>(null);
  const filePickerRef = useRef<HTMLInputElement>(null);
  const versionRef = useRef(0);
  const prevCountRef = useRef(0);

  const refresh = useCallback(
    async (targetOther: string | null, v: number) => {
      const rows = await db<ChatMessageRow[]>(
        `staff_messages?select=id,room,sender,body,kind,media,name,size,created_at&room=eq.${encodeURIComponent(
          roomFor(me, targetOther),
            )}${targetOther ? '' : '&kind=neq.call'}&order=created_at.desc&limit=100`,
      );
      if (v !== versionRef.current) return;
      const ordered = [...rows].reverse();
      const el = historyRef.current;
      const atEnd =
        !prevCountRef.current ||
        !el ||
        el.scrollHeight - el.scrollTop - el.clientHeight < 60;
      prevCountRef.current = ordered.length;
      setMessages(ordered);
      setLoadingRoom(false);
      if (atEnd) {
        requestAnimationFrame(() => {
          if (historyRef.current) {
            historyRef.current.scrollTop = historyRef.current.scrollHeight;
          }
        });
      }
    },
    [db, me],
  );

  useEffect(() => {
    let active = true;
    db<StaffPresenceRow[]>('staff_presence?select=email,last_seen')
      .then((rows) => {
        if (active) setPeople(rows);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [db]);

  useEffect(() => {
    versionRef.current += 1;
    const v = versionRef.current;
    prevCountRef.current = 0;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset the thread when the conversation changes
    setLoadingRoom(true);
    setMessages([]);
    void run(() => refresh(other, v));

    const interval = setInterval(() => {
      refresh(other, v).catch(() => {});
    }, 4000);
    return () => clearInterval(interval);
  }, [other, refresh, run]);

  const openRoom = (email: string | null) => {
    setVoiceView(false);
    if (other !== email) setDraft('');
    setOther(email);
  };

  const postMessage = async (fields: Record<string, unknown>) => {
    await db('staff_messages', {
      method: 'POST',
      prefer: 'return=minimal',
      body: { room: roomFor(me, other), sender: me, ...fields },
    });
  };

  const sendText = async () => {
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    await run(async () => {
      await postMessage({ kind: 'text', body });
      setDraft('');
      await refresh(other, versionRef.current);
      if (historyRef.current) {
        historyRef.current.scrollTop = historyRef.current.scrollHeight;
      }
    }).finally(() => setSending(false));
  };

  const sendFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_CHAT_BYTES) throw new Error('The file must be 50 MB or smaller.');
    setUploading(true);
    try {
      const ext = (file.name.match(/\.([a-z0-9]{1,8})$/i)?.[1] || 'bin').toLowerCase();
      const path = `chat/${crypto.randomUUID()}.${ext}`;
      const targetRoom = roomFor(me, other);
      await uploadFile(await getToken(), path, file, BUCKET);
      const kind = /^image\/(jpeg|png|webp|gif)$/.test(file.type)
        ? 'image'
        : file.type.startsWith('video/')
          ? 'video'
          : 'file';
      await db('staff_messages', {
        method: 'POST',
        prefer: 'return=minimal',
        body: {
          room: targetRoom,
          sender: me,
          kind,
          body: '',
          media: path,
          name: file.name.slice(0, 120),
          size: file.size,
        },
      });
      await refresh(other, versionRef.current);
    } finally {
      setUploading(false);
    }
  };

  const isOnline = (p: StaffPresenceRow) =>
    // eslint-disable-next-line react-hooks/purity -- presence is relative to the current time
    Date.now() - new Date(p.last_seen).getTime() < 90000;
  const onlineNow = (email: string) => {
    const p = people.find((x) => x.email === email);
    return p ? isOnline(p) : false;
  };
  const colleagues = people.filter((p) => p.email !== me);

  return (
    <div className="chat-app">
      <aside className="chat-people" aria-label="Conversations">
        <p className="chat-section">Channels</p>
        <button
          type="button"
          className="chat-person"
          aria-pressed={!voiceView && other === null}
          onClick={() => openRoom(null)}
        >
          <span className="chat-hash" aria-hidden="true">#</span>
          <span className="chat-person-name">Whole team</span>
        </button>
        <button
          type="button"
          className="chat-person"
          aria-pressed={voiceView}
          onClick={() => setVoiceView(true)}
        >
          <span className="chat-hash" aria-hidden="true">🔊</span>
          <span className="chat-person-name">Voice room</span>
          {voice.members.length ? <span className="voice-count">{voice.members.length}</span> : null}
        </button>

        <p className="chat-section">Direct messages</p>
        {colleagues.map((p) => {
          const on = isOnline(p);
          return (
            <button
              key={p.email}
              type="button"
              className="chat-person"
              aria-pressed={!voiceView && other === p.email}
              onClick={() => openRoom(p.email)}
            >
              <Avatar email={p.email} size={28} online={on} />
              <span className="chat-person-name">{shortName(p.email)}</span>
              <span className="sr-only">{on ? ' (online)' : ' (offline)'}</span>
            </button>
          );
        })}
        {!colleagues.length ? (
          <p className="note">Your colleagues show up here once they sign in to the portal.</p>
        ) : null}
      </aside>

      {voiceView ? (
        <section className="chat-main">
          <VoicePanel voice={voice} run={run} />
        </section>
      ) : (
      <section className="chat-main">
        <div className="chat-head">
          <div className="chat-head-title">
            {other ? <Avatar email={other} size={36} online={onlineNow(other)} /> : <span className="chat-hash big" aria-hidden="true">#</span>}
            <div>
              <b>{other ? shortName(other) : 'Whole team'}</b>
              <small>
                {other ? (onlineNow(other) ? 'Online now' : 'Offline') : 'Everyone on the staff portal'}
              </small>
            </div>
          </div>
          {other ? (
            <span className="row chat-head-actions">
              <button
                type="button"
                className="chat-icon-btn"
                aria-label={`Voice call ${shortName(other)}`}
                title="Voice call"
                onClick={() => void run(() => onStartCall(other, false))}
              >
                <Icon name="accept" />
              </button>
              <button
                type="button"
                className="chat-icon-btn"
                aria-label={`Video call ${shortName(other)}`}
                title="Video call"
                onClick={() => void run(() => onStartCall(other, true))}
              >
                <Icon name="cam" />
              </button>
            </span>
          ) : (
            <button type="button" className="chat-icon-btn wide" onClick={() => setVoiceView(true)}>
              🔊 Open voice room
            </button>
          )}
        </div>

        <div ref={historyRef} className="chat-log" aria-live="polite">
          {loadingRoom ? (
            <div className="chat-empty"><span>Loading messages…</span></div>
          ) : !messages.length ? (
            <div className="chat-empty">
              <span className="chat-empty-icon" aria-hidden="true">💬</span>
              <b>No messages yet</b>
              <span>{other ? `Start the conversation with ${shortName(other)}.` : 'Say salam to the team.'}</span>
            </div>
          ) : (
            messages.map((m, i) => {
              const mine = m.sender === me;
              let content: React.ReactNode = m.body;
              if (m.kind === 'call') {
                const data = parseJson(m.body);
                if (data.t && data.t !== 'offer') return null;
                content = data.video ? '📹 Video call' : '📞 Voice call';
              } else if (m.kind !== 'text') {
                if (!m.media) {
                  content = `[${m.kind}]`;
                } else {
                  const fileName = m.name || 'file';
                  const onSave = () =>
                    void run(async () =>
                      downloadFile(await getToken(), m.media!, BUCKET, fileName),
                    );
                  if (m.kind === 'image') {
                    content = (
                      <ChatImageAttachment
                        media={m.media}
                        name={fileName}
                        getToken={getToken}
                        onSave={onSave}
                      />
                    );
                  } else {
                    const kb = m.size ? ` (${Math.max(1, Math.round(m.size / 1024))} KB)` : '';
                    content = (
                      <button type="button" className="textlink" onClick={onSave}>
                        ⬇ {fileName}
                        {kb}
                      </button>
                    );
                  }
                }
              }

              const prev = messages[i - 1];
              const newDay = !prev || dayLabel(prev.created_at) !== dayLabel(m.created_at);
              const grouped =
                !newDay &&
                prev.sender === m.sender &&
                prev.kind !== 'call' &&
                new Date(m.created_at).getTime() - new Date(prev.created_at).getTime() < 5 * 60000;

              return (
                <React.Fragment key={m.id}>
                  {newDay ? <p className="chat-day"><span>{dayLabel(m.created_at)}</span></p> : null}
                  {m.kind === 'call' ? (
                    <p className="chat-system">
                      {content} · {mine ? 'you called' : `${shortName(m.sender)} called`} · {timeOnly(m.created_at)}
                    </p>
                  ) : (
                    <div className={`msg-row${mine ? ' mine' : ''}${grouped ? ' grouped' : ''}`}>
                      {!mine ? (
                        grouped ? <span className="chat-avatar-gap" /> : <Avatar email={m.sender} size={32} />
                      ) : null}
                      <div className={mine ? 'msg mine' : 'msg'}>
                        {!mine && !grouped ? <b>{shortName(m.sender)}</b> : null}
                        <div className="pre">{content}</div>
                        <small>{timeOnly(m.created_at)}</small>
                      </div>
                    </div>
                  )}
                </React.Fragment>
              );
                        })
          )}
        </div>

        <form
          className="chat-send"
          onSubmit={(e) => {
            e.preventDefault();
            void sendText();
          }}
        >
          <button
            type="button"
            className="chat-icon-btn"
            disabled={uploading}
            aria-label="Attach a photo or file"
            title="Attach a photo or file"
            onClick={() => filePickerRef.current?.click()}
          >
            {uploading ? '…' : '📎'}
          </button>
          <input
            ref={filePickerRef}
            type="file"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              void run(() => sendFile(file));
            }}
          />
          <textarea
            rows={1}
            maxLength={1000}
            placeholder={other ? `Message ${shortName(other)}` : 'Message the whole team'}
            aria-label="Message"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void sendText();
              }
            }}
            onPaste={(e) => {
              const file = e.clipboardData.files[0];
              if (file) {
                e.preventDefault();
                void run(() => sendFile(file));
              }
            }}
          />
          <button
            className="chat-send-btn"
            type="submit"
            disabled={sending || !draft.trim()}
            aria-label="Send message"
            title="Send (Enter)"
          >
            <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
              <path d="M3.4 20.4 21 12 3.4 3.6 3.4 10l12 2-12 2z" />
            </svg>
          </button>
        </form>
        <p className="chat-hint">Enter to send · Shift+Enter for a new line · paste or attach photos and files</p>
      </section>
      )}
    </div>
  );
}
