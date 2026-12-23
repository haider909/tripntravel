'use client';

import React, { useEffect, useRef } from 'react';
import { ChatIcon } from './ChatIcons';
import { RoundButton, useSpeaking } from './CallPanel';
import type { VoiceApi, VoiceMember } from './useVoiceRoom';

const shortName = (email: string) => email.split('@')[0];

function PeerAudio({ stream, deafened }: { stream: MediaStream; deafened: boolean }) {
  const ref = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.srcObject = stream;
  }, [stream]);
  return <audio ref={ref} autoPlay muted={deafened} />;
}

/** Plays everyone else in the room. Always mounted while joined, so audio continues on any tab. */
export function VoiceAudio({ voice }: { voice: VoiceApi }) {
  if (!voice.joined) return null;
  return (
    <>
      {Object.entries(voice.streams).map(([peerId, stream]) => (
        <PeerAudio key={peerId} stream={stream} deafened={voice.deafened} />
      ))}
    </>
  );
}

function Tile({
  member,
  stream,
  isMe,
  muted,
}: {
  member: VoiceMember;
  stream?: MediaStream;
  isMe: boolean;
  muted: boolean;
}) {
  const speaking = useSpeaking(stream, muted);
  const name = isMe ? 'You' : shortName(member.email);
  return (
    <div className={speaking ? 'call-tile speaking' : 'call-tile'}>
      <span className={isMe ? 'call-avatar me' : 'call-avatar'} aria-hidden="true">
        {name.charAt(0).toUpperCase()}
      </span>
      <b>
        {name}
        {isMe && muted ? ' (muted)' : ''}
      </b>
    </div>
  );
}

export function VoicePanel({
  voice,
  run,
  back,
}: {
  voice: VoiceApi;
  run: (action: () => Promise<void>) => Promise<void>;
  /** Button back to the list on narrow screens. */
  back?: React.ReactNode;
}) {
  const count = voice.members.length;
  return (
    <div className="voice-room">
      <div className="chat-head">
        {back}
        <div className="chat-head-title">
          <span className="chat-hash big" aria-hidden="true"><ChatIcon name="sound" /></span>
          <div>
            <b>Team voice room</b>
            <small>{count ? `${count} in the room` : 'Nobody is here yet'}</small>
          </div>
        </div>
      </div>
      <div className="voice-body">
        {count ? (
          <div className="call-tiles voice-tiles">
            {voice.members.map((m) => {
              const isMe = m.peerId === voice.myPeerId;
              return (
                <Tile
                  key={m.peerId}
                  member={m}
                  isMe={isMe}
                  muted={isMe && voice.muted}
                  stream={isMe ? voice.localStream ?? undefined : voice.streams[m.peerId]}
                />
              );
            })}
          </div>
        ) : (
          <p className="chat-empty">
            Join to talk with the team. Anyone who joins later can hear you straight away.
          </p>
        )}
        <div className="call-bar voice-bar">
          {voice.joined ? (
            <>
              <RoundButton
                icon={voice.muted ? 'micOff' : 'mic'}
                label={voice.muted ? 'Unmute' : 'Mute'}
                active={voice.muted}
                onClick={voice.toggleMute}
              />
              <RoundButton
                icon={voice.deafened ? 'headsetOff' : 'headset'}
                label={voice.deafened ? 'Undeafen' : 'Deafen'}
                active={voice.deafened}
                onClick={voice.toggleDeafen}
              />
              <RoundButton icon="hang" label="Leave voice room" danger onClick={voice.leave} />
            </>
          ) : (
            <button
              type="button"
              className="btn"
              disabled={voice.joining}
              onClick={() => void run(voice.join)}
            >
              {voice.joining ? 'Joining…' : 'Join voice room'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** Small control strip so you can mute or leave while using another tab. */
export function VoicePill({ voice, onOpen }: { voice: VoiceApi; onOpen: () => void }) {
  if (!voice.joined) return null;
  return (
    <div className="voice-pill" role="status">
      <button type="button" className="voice-pill-open" onClick={onOpen}>
        <span className="live-dot" aria-hidden="true" /> In team voice · {voice.members.length}
      </button>
      <RoundButton
        icon={voice.muted ? 'micOff' : 'mic'}
        label={voice.muted ? 'Unmute' : 'Mute'}
        active={voice.muted}
        onClick={voice.toggleMute}
      />
      <RoundButton icon="hang" label="Leave voice room" danger onClick={voice.leave} />
    </div>
  );
}
