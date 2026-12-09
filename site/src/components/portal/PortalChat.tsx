'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { downloadFile, fetchFileBlob, uploadFile } from '@/lib/files';
import type { DbFn, StaffPresenceRow } from './types';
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
const clock = (d: string) =>
  new Date(d).toLocaleString([], {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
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
  const colleagues = people.filter((p) => p.email !== me);

  return (
    <div className="chat-app">
      <aside className="chat-people" aria-label="Conversations">
        <button
          type="button"
          className="chat-person"
          aria-pressed={!voiceView && other === null}
          onClick={() => openRoom(null)}
        >
          Whole team
        </button>
        <button
          type="button"
          className="chat-person"
          aria-pressed={voiceView}
          onClick={() => setVoiceView(true)}
        >
          🔊 Voice room
          {voice.members.length ? <span className="voice-count">{voice.members.length}</span> : null}
        </button>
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
              <i className={on ? 'dot on' : 'dot'} title={on ? 'Online' : 'Offline'} />
              {shortName(p.email)}
            </button>
          );
        })}
        {!colleagues.length ? (
          <p className="note">Colleagues appear here after they sign in to the portal.</p>
        ) : null}
      </aside>

      {voiceView ? (
        <section className="chat-main">
          <VoicePanel voice={voice} run={run} />
        </section>
      ) : (
      <section className="chat-main">
        <div className="chat-head">
          <b>{other ? shortName(other) : 'Whole team'}</b>
          {other ? (
            <span className="row">
              <button
                type="button"
                className="btn ghost"
                onClick={() => void run(() => onStartCall(other, false))}
              >
                📞 Voice call
              </button>
              <button
                type="button"
                className="btn ghost"
                onClick={() => void run(() => onStartCall(other, true))}
              >
                📹 Video call
              </button>
            </span>
          ) : (
            <span className="note">To call someone, open their name.</span>
          )}
        </div>

        <div ref={historyRef} className="chat-log" aria-live="polite">
          {loadingRoom ? (
            <p className="chat-empty">Loading…</p>
          ) : !messages.length ? (
            <p className="chat-empty">No messages yet. Say salam.</p>
          ) : (
            messages.map((m) => {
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

              return (
                <div key={m.id} className={mine ? 'msg mine' : 'msg'}>
                  {!mine ? <b>{shortName(m.sender)}</b> : null}
                  <div className="pre">{content}</div>
                  <small>{clock(m.created_at)}</small>
                </div>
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
            className="btn ghost"
            disabled={uploading}
            onClick={() => filePickerRef.current?.click()}
          >
            {uploading ? 'Uploading…' : '📎 Photo or file'}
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
            placeholder="Write a message"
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
          <button className="btn" type="submit" disabled={sending}>
            Send
          </button>
        </form>
      </section>
      )}
    </div>
  );
}
