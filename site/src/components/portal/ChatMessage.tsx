'use client';

import React, { useEffect, useState } from 'react';
import { downloadFile, fetchFileBlob } from '@/lib/files';
import { ChatIcon } from './ChatIcons';
import { BUCKET, PLAYABLE, REACTIONS, fileExt, fileGroup, fileSize, timeOnly, type ChatMessageRow } from './chat-shared';

type Run = (action: () => Promise<void>) => Promise<void>;
export interface OpenPicture {
  src: string;
  name: string;
  save: () => void;
}

const hue = (email: string) => {
  let h = 0;
  for (const ch of email) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return h;
};

export function Avatar({ email, name, size = 36, online }: { email: string; name: string; size?: number; online?: boolean }) {
  return (
    <span
      className="chat-avatar"
      style={{ width: size, height: size, fontSize: size * 0.42, background: `hsl(${hue(email)} 55% 38%)` }}
      aria-hidden="true"
    >
      {name.charAt(0).toUpperCase()}
      {online !== undefined ? <i className={online ? 'dot on' : 'dot'} /> : null}
    </span>
  );
}

/** Loads a private chat file. Nothing is fetched until `wanted` is true. */
function useBlobUrl(media: string, type: string | undefined, getToken: () => Promise<string>, wanted: boolean) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!wanted) return;
    let active = true;
    let url: string | null = null;
    (async () => {
      const blob = await fetchFileBlob(await getToken(), media, BUCKET);
      if (!active) return;
      url = URL.createObjectURL(type ? new Blob([blob], { type }) : blob);
      setSrc(url);
    })().catch(() => {
      if (active) setFailed(true);
    });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [media, type, getToken, wanted]);
  return { src, failed };
}

function Attachment({ m, getToken, run, onPicture }: { m: ChatMessageRow; getToken: () => Promise<string>; run: Run; onPicture: (p: OpenPicture) => void }) {
  const name = m.name || 'file';
  const ext = fileExt(name);
  const isPicture = m.kind === 'image';
  const playType = isPicture ? undefined : PLAYABLE[ext];
  const [play, setPlay] = useState(false);
  const { src, failed } = useBlobUrl(m.media!, playType, getToken, isPicture || play);
  const save = () => void run(async () => downloadFile(await getToken(), m.media!, BUCKET, name));

  if (isPicture && !failed) {
    return src ? (
      <button type="button" className="chat-pic" aria-label={`Open picture ${name}`} onClick={() => onPicture({ src, name, save })}>
        <img src={src} alt={name} className="chat-img" />
      </button>
    ) : (
      <span className="chat-pic-wait">Loading picture…</span>
    );
  }
  if (playType && src) {
    return playType.startsWith('video') ? (
      <video className="chat-video" src={src} controls autoPlay />
    ) : (
      <audio className="chat-audio" src={src} controls autoPlay />
    );
  }
  return (
    <div className="chat-file">
      <span className={`chat-file-type t-${fileGroup(ext)}`} aria-hidden="true">
        {ext ? ext.slice(0, 4).toUpperCase() : <ChatIcon name="file" size={18} />}
      </span>
      <span className="chat-file-name">
        <b title={name}>{name}</b>
        <small>{failed ? 'Could not be opened. Try the download.' : fileSize(m.size)}</small>
      </span>
      {playType && !failed ? (
        <button type="button" className="chat-file-btn" disabled={play} onClick={() => setPlay(true)}>
          {play ? 'Loading…' : 'Play'}
        </button>
      ) : null}
      <button type="button" className="chat-file-btn" aria-label={`Download ${name}`} title="Download" onClick={save}>
        <ChatIcon name="download" size={18} />
      </button>
    </div>
  );
}

const LINKS = /(https?:\/\/[^\s<>"]+|\bTT-[A-Z0-9]{6}\b)/g;

/** Message text with working web links, and booking numbers that open the booking. */
function RichText({ text, onRef }: { text: string; onRef: (ref: string) => void }) {
  return (
    <>
      {text.split(LINKS).map((part, i) => {
        if (i % 2 === 0) return part;
        if (part.startsWith('TT-')) {
          return (
            <button key={i} type="button" className="chat-ref" title="Open this booking" onClick={() => onRef(part)}>
              {part}
            </button>
          );
        }
        const url = part.replace(/[.,!?)]+$/, '');
        return (
          <React.Fragment key={i}>
            <a href={url} target="_blank" rel="noopener noreferrer">{url}</a>
            {part.slice(url.length)}
          </React.Fragment>
        );
      })}
    </>
  );
}

export interface MessageActions {
  reply: (m: ChatMessageRow) => void;
  edit: (m: ChatMessageRow) => void;
  remove: (m: ChatMessageRow) => void;
  pin: (m: ChatMessageRow) => void;
  copy: (m: ChatMessageRow) => void;
  react: (m: ChatMessageRow, emoji: string) => void;
  jump: (id: string) => void;
  openRef: (ref: string) => void;
  picture: (p: OpenPicture) => void;
}

export function ChatMessage({
  m, me, grouped, quoted, nameOf, seen, open, onOpen, actions, getToken, run,
}: {
  m: ChatMessageRow;
  me: string;
  grouped: boolean;
  quoted?: ChatMessageRow;
  nameOf: (email: string) => string;
  /** Text under my newest message, like "Seen". */
  seen?: string;
  /** The buttons of this message are showing (touch screens have no hover). */
  open: boolean;
  onOpen: (id: string | null) => void;
  actions: MessageActions;
  getToken: () => Promise<string>;
  run: Run;
}) {
  const mine = m.sender === me;
  const [picking, setPicking] = useState(false);
  const act = (fn: () => void) => () => {
    setPicking(false);
    onOpen(null);
    fn();
  };
  const reactions = Object.entries(m.reactions || {});

  return (
    <div className={`msg-row${mine ? ' mine' : ''}${grouped ? ' grouped' : ''}${open ? ' open' : ''}`} data-id={m.id}>
      {!mine ? grouped ? <span className="chat-avatar-gap" /> : <Avatar email={m.sender} name={nameOf(m.sender)} size={32} /> : null}
      <div className="msg-wrap">
        <div
          className={`msg${mine ? ' mine' : ''}${m.deleted_at ? ' gone' : ''}`}
          onClick={(e) => {
            if (!m.deleted_at && !(e.target as HTMLElement).closest('button,a,video,audio')) onOpen(open ? null : m.id);
          }}
        >
          {!mine && !grouped ? <b className="msg-name">{nameOf(m.sender)}</b> : null}
          {m.reply_to && !m.deleted_at ? (
            <button type="button" className="msg-quote" onClick={() => actions.jump(m.reply_to!)}>
              <b>{quoted ? (quoted.sender === me ? 'You' : nameOf(quoted.sender)) : 'Earlier message'}</b>
              <span>{quoted ? (quoted.deleted_at ? 'Message deleted' : quoted.body || quoted.name || 'File') : 'Tap to see it'}</span>
            </button>
          ) : null}
          <div className="pre">
            {m.deleted_at ? 'Message deleted' : m.media ? (
              <Attachment m={m} getToken={getToken} run={run} onPicture={actions.picture} />
            ) : (
              <RichText text={m.body} onRef={actions.openRef} />
            )}
          </div>
          <small className="msg-time">
            {m.pinned_at ? <span title="Pinned"><ChatIcon name="pin" size={12} /></span> : null}
            {m.edited_at && !m.deleted_at ? 'edited · ' : ''}
            {timeOnly(m.created_at)}
          </small>
        </div>

        {!m.deleted_at ? (
          <div className="msg-tools" role="group" aria-label="Message actions">
            {picking ? (
              REACTIONS.map((emoji) => (
                <button key={emoji} type="button" aria-label={`React ${emoji}`} onClick={act(() => actions.react(m, emoji))}>
                  {emoji}
                </button>
              ))
            ) : (
              <>
                <button type="button" aria-label="Add a reaction" title="React" onClick={() => setPicking(true)}><ChatIcon name="smile" size={18} /></button>
                <button type="button" aria-label="Reply" title="Reply" onClick={act(() => actions.reply(m))}><ChatIcon name="reply" size={18} /></button>
                {m.kind === 'text' ? (
                  <button type="button" aria-label="Copy text" title="Copy" onClick={act(() => actions.copy(m))}><ChatIcon name="copy" size={18} /></button>
                ) : null}
                <button type="button" aria-label={m.pinned_at ? 'Unpin' : 'Pin'} title={m.pinned_at ? 'Unpin' : 'Pin'} onClick={act(() => actions.pin(m))}><ChatIcon name="pin" size={18} /></button>
                {mine && m.kind === 'text' ? (
                  <button type="button" aria-label="Edit" title="Edit" onClick={act(() => actions.edit(m))}><ChatIcon name="edit" size={18} /></button>
                ) : null}
                {mine ? (
                  <button type="button" aria-label="Delete" title="Delete" onClick={act(() => actions.remove(m))}><ChatIcon name="trash" size={18} /></button>
                ) : null}
              </>
            )}
          </div>
        ) : null}

        {reactions.length ? (
          <div className="msg-reactions">
            {reactions.map(([emoji, who]) => (
              <button
                key={emoji}
                type="button"
                aria-pressed={who.includes(me)}
                aria-label={`${emoji} from ${who.map(nameOf).join(', ')}`}
                title={who.map((e) => (e === me ? 'You' : nameOf(e))).join(', ')}
                onClick={() => actions.react(m, emoji)}
              >
                {emoji} {who.length}
              </button>
            ))}
          </div>
        ) : null}
        {seen ? <small className="msg-seen">{seen}</small> : null}
      </div>
    </div>
  );
}
