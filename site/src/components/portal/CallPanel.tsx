'use client';

import React, { useEffect, useRef, useState } from 'react';

export interface CallView {
  title: string;
  name: string;
  video: boolean;
  status: string;
  accepted: boolean;
  muted: boolean;
  deafened: boolean;
  camOff: boolean;
  sharing: boolean;
  minimized: boolean;
  connectedAt?: number;
  stream?: MediaStream;
  remote?: MediaStream;
}

interface Props {
  call: CallView;
  remoteVideoRef: React.RefObject<HTMLVideoElement | null>;
  localVideoRef: React.RefObject<HTMLVideoElement | null>;
  onMute: () => void;
  onDeafen: () => void;
  onCamera: () => void;
  onShare: () => void;
  onMinimize: (minimized: boolean) => void;
  onHangUp: () => void;
  onAccept: () => void;
}

/** True while the audio in this stream is loud enough to count as someone talking. */
export function useSpeaking(stream: MediaStream | undefined, silenced: boolean) {
  const [speaking, setSpeaking] = useState(false);
  useEffect(() => {
    if (!stream || silenced || !stream.getAudioTracks().length) return;
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    ctx.createMediaStreamSource(stream).connect(analyser);
    const data = new Uint8Array(analyser.fftSize);
    const timer = setInterval(() => {
      analyser.getByteTimeDomainData(data);
      let peak = 0;
      for (const v of data) peak = Math.max(peak, Math.abs(v - 128));
      setSpeaking(peak > 12);
    }, 150);
    return () => {
      clearInterval(timer);
      setSpeaking(false);
      void ctx.close().catch(() => {});
    };
  }, [stream, silenced]);
  return speaking && !silenced;
}

function Timer({ since }: { since?: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!since) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [since]);
  if (!since) return null;
  const s = Math.max(0, Math.floor((now - since) / 1000));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return <span className="call-timer">{s >= 3600 ? `${Math.floor(s / 3600)}:` : ''}{mm}:{ss}</span>;
}

const ICONS: Record<string, React.ReactNode> = {
  mic: <path d="M12 14a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v5a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.9V21h2v-3.1A7 7 0 0 0 19 11h-2Z" />,
  micOff: <path d="m4.3 3 16.7 16.7-1.3 1.3-3.4-3.4A7 7 0 0 1 13 17.9V21h-2v-3.1A7 7 0 0 1 5 11h2a5 5 0 0 0 7.4 4.4l-1.5-1.5A3 3 0 0 1 9 11V8.4L3 4.3 4.3 3ZM15 6v4.2l-6-6A3 3 0 0 1 15 6Zm4 5a7 7 0 0 1-.6 2.8l-1.5-1.5c.1-.4.1-.8.1-1.3h2Z" />,
  headset: <path d="M12 3a9 9 0 0 0-9 9v6a3 3 0 0 0 3 3h1v-8H5v-1a7 7 0 0 1 14 0v1h-2v8h1a3 3 0 0 0 3-3v-6a9 9 0 0 0-9-9Z" />,
  headsetOff: <path d="m4.3 3 16.7 16.7-1.3 1.3-2-2a3 3 0 0 1-1.7.6h-1v-6.3l-4-4V12H7v-1.3L3 6.7A9 9 0 0 1 3.7 5L3 4.3 4.3 3ZM12 3a9 9 0 0 1 9 9v6c0 .4-.1.8-.2 1.100L17 15.300V12h2a7 7 0 0 0-11.600-5.300L6 5.300A9 9 0 0 1 12 3Z" />,
  cam: <path d="M4 6h10a2 2 0 0 1 2 2v1.5l4-2.500v10l-4-2.500V16a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Z" />,
  camOff: <path d="m4.300 3 16.700 16.700-1.300 1.300-2-2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h.700L3 4.300 4.300 3ZM14 6a2 2 0 0 1 2 2v1.500l4-2.500v10l-1.500-.9L8.700 6H14Z" />,
  screen: <path d="M3 4h18a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1h-7v2h3v2H7v-2h3v-2H3a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Zm9 3-4 4h3v3h2v-3h3l-4-4Z" />,
  hang: <path d="M12 9c-3.300 0-6.300 1-8.500 2.800-.5.400-.6 1.100-.2 1.600l1.500 1.900c.4.500 1 .6 1.600.3l2.300-1.200c.4-.2.600-.6.600-1V11.500c1.400-.4 2.900-.4 4.300 0v1.900c0 .4.200.8.600 1l2.300 1.200c.6.300 1.200.2 1.600-.3l1.500-1.900c.4-.5.300-1.200-.2-1.600C18.300 10 15.300 9 12 9Z" />,
  accept: <path d="M6.600 10.800a15.100 15.100 0 0 0 6.600 6.600l2.200-2.200a1 1 0 0 1 1-.2c1.100.4 2.300.6 3.600.6a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.500a1 1 0 0 1 1 1c0 1.300.2 2.500.6 3.600a1 1 0 0 1-.2 1l-2.300 2.200Z" />,
  mini: <path d="M5 16h14v2H5v-2Z" />,
  expand: <path d="M4 4h6v2H6v4H4V4Zm10 0h6v6h-2V6h-4V4ZM4 14h2v4h4v2H4v-6Zm14 0h2v6h-6v-2h4v-4Z" />,
};

export function Icon({ name }: { name: string }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
      {ICONS[name]}
    </svg>
  );
}

export function RoundButton({
  icon,
  label,
  onClick,
  active,
  danger,
  good,
}: {
  icon: string;
  label: string;
  onClick: () => void;
  active?: boolean;
  danger?: boolean;
  good?: boolean;
}) {
  const cls = ['call-ctl', active ? 'is-on' : '', danger ? 'is-danger' : '', good ? 'is-good' : '']
    .filter(Boolean)
    .join(' ');
  return (
    <button type="button" className={cls} onClick={onClick} aria-label={label} title={label} aria-pressed={active}>
      <Icon name={icon} />
    </button>
  );
}

export function CallPanel({
  call,
  remoteVideoRef,
  localVideoRef,
  onMute,
  onDeafen,
  onCamera,
  onShare,
  onMinimize,
  onHangUp,
  onAccept,
}: Props) {
  const meSpeaking = useSpeaking(call.stream, call.muted || call.deafened);
  const themSpeaking = useSpeaking(call.remote, call.deafened);
  const initial = call.name.charAt(0).toUpperCase() || '?';
  const showVideo = call.video && call.accepted;
  const full = !(call.minimized && call.accepted);
  const dialogRef = useRef<HTMLDivElement>(null);

  // While the call covers the screen, Tab stays inside it.
  useEffect(() => {
    const box = dialogRef.current;
    if (!full || !box) return;
    box.querySelector('button')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const items = Array.from(box.querySelectorAll('button'));
      if (!items.length) return;
      const at = items.indexOf(document.activeElement as HTMLButtonElement);
      const next = at < 0 ? 0 : (at + (e.shiftKey ? -1 : 1) + items.length) % items.length;
      e.preventDefault();
      items[next].focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [full, call.accepted]);

  return (
    <div
      ref={dialogRef}
      className={full ? 'call-overlay' : 'call-overlay mini'}
      role="dialog"
      aria-modal={full}
      aria-label={call.title}
    >
      <div className={call.video ? 'call-box discord' : 'call-box discord voice'}>
        <div className="call-top">
          <div>
            <h2>{call.title}</h2>
            <p role="status" className="call-status">
              {call.accepted && call.connectedAt ? <span className="live-dot" aria-hidden="true" /> : null}
              {call.status}
              <Timer since={call.connectedAt} />
            </p>
          </div>
          {call.accepted ? (
            <button
              type="button"
              className="call-min"
              onClick={() => onMinimize(!call.minimized)}
              aria-label={call.minimized ? 'Expand call' : 'Minimise call'}
              title={call.minimized ? 'Expand call' : 'Minimise call'}
            >
              <Icon name={call.minimized ? 'expand' : 'mini'} />
            </button>
          ) : null}
        </div>

        <div className={showVideo ? 'call-stage has-video' : 'call-stage'}>
          <video ref={remoteVideoRef} autoPlay playsInline className="call-remote" />
          <div className="call-tiles">
            <div className={themSpeaking ? 'call-tile speaking' : 'call-tile'}>
              <span className="call-avatar" aria-hidden="true">{initial}</span>
              <b>{call.name}</b>
            </div>
            <div className={meSpeaking ? 'call-tile speaking' : 'call-tile'}>
              <span className="call-avatar me" aria-hidden="true">You</span>
              <b>
                You{call.muted || call.deafened ? ' (muted)' : ''}
              </b>
            </div>
          </div>
          <video ref={localVideoRef} autoPlay playsInline muted className="call-local" />
        </div>

        <div className="call-bar">
          {call.accepted ? (
            <>
              <RoundButton
                icon={call.muted ? 'micOff' : 'mic'}
                label={call.muted ? 'Unmute' : 'Mute'}
                active={call.muted}
                onClick={onMute}
              />
              <RoundButton
                icon={call.deafened ? 'headsetOff' : 'headset'}
                label={call.deafened ? 'Undeafen' : 'Deafen'}
                active={call.deafened}
                onClick={onDeafen}
              />
              {call.video ? (
                <>
                  <RoundButton
                    icon={call.camOff ? 'camOff' : 'cam'}
                    label={call.camOff ? 'Turn camera on' : 'Turn camera off'}
                    active={call.camOff}
                    onClick={onCamera}
                  />
                  <RoundButton
                    icon="screen"
                    label={call.sharing ? 'Stop sharing screen' : 'Share your screen'}
                    active={call.sharing}
                    good={call.sharing}
                    onClick={onShare}
                  />
                </>
              ) : null}
              <RoundButton icon="hang" label="Leave call" danger onClick={onHangUp} />
            </>
          ) : (
            <>
              <RoundButton icon="accept" label="Accept" good onClick={onAccept} />
              <RoundButton icon="hang" label="Decline" danger onClick={onHangUp} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
