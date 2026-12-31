'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { serverNow } from '@/lib/server-clock';
import type { DbFn } from './types';

// Team voice room: everyone who joins hears everyone else (a WebRTC mesh, fine for a small office team).
// Signalling travels through the existing team chat table as hidden `call` rows, so no new server piece is needed.
const ROOM = 'team';
const ICE: RTCConfiguration = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };
const POLL_MS = 2500;
const HEARTBEAT_MS = 25000;
const MEMBER_TTL_MS = 70000;
const OFFER_TIMEOUT_MS = 15000;

export interface VoiceMember {
  peerId: string;
  email: string;
  since: number;
}

export interface VoiceApi {
  members: VoiceMember[];
  joined: boolean;
  joining: boolean;
  muted: boolean;
  deafened: boolean;
  myPeerId: string;
  streams: Record<string, MediaStream>;
  localStream: MediaStream | null;
  join: () => Promise<void>;
  leave: () => void;
  toggleMute: () => void;
  toggleDeafen: () => void;
}

interface Row {
  id: string;
  sender: string;
  body: string;
  created_at: string;
}

interface Signal {
  t?: string;
  p?: string;
  to?: string;
  sdp?: string;
}

function parse(body: string): Signal {
  try {
    return (JSON.parse(body) as Signal) || {};
  } catch {
    return {};
  }
}

function gather(pc: RTCPeerConnection) {
  return new Promise<void>((done) => {
    if (pc.iceGatheringState === 'complete') return done();
    pc.addEventListener('icegatheringstatechange', () => {
      if (pc.iceGatheringState === 'complete') done();
    });
    setTimeout(done, 3000);
  });
}

export function useVoiceRoom(db: DbFn, me: string | undefined, enabled: boolean): VoiceApi {
  const [members, setMembers] = useState<VoiceMember[]>([]);
  const [joined, setJoined] = useState(false);
  const [joining, setJoining] = useState(false);
  const [muted, setMuted] = useState(false);
  const [deafened, setDeafened] = useState(false);
  const [streams, setStreams] = useState<Record<string, MediaStream>>({});
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [myPeerId, setMyPeerId] = useState('');

  const peerIdRef = useRef('');
  const joinedAtRef = useRef(0);
  const localRef = useRef<MediaStream | null>(null);
  const pcsRef = useRef(new Map<string, { pc: RTCPeerConnection; at: number; offerer: boolean }>());
  const seenRef = useRef(new Set<string>());
  const membersRef = useRef<VoiceMember[]>([]);
  const mutedRef = useRef(false);
  const deafRef = useRef(false);

  const send = useCallback(
    (data: Record<string, unknown>, keepalive = false) => {
      if (!me) return Promise.resolve();
      return db('staff_messages', {
        method: 'POST',
        prefer: 'return=minimal',
        keepalive,
        body: { room: ROOM, sender: me, kind: 'call', body: JSON.stringify(data) },
      });
    },
    [db, me],
  );

  const dropPeer = useCallback((peerId: string) => {
    const entry = pcsRef.current.get(peerId);
    if (entry) {
      entry.pc.close();
      pcsRef.current.delete(peerId);
    }
    setStreams((prev) => {
      if (!(peerId in prev)) return prev;
      const next = { ...prev };
      delete next[peerId];
      return next;
    });
  }, []);

  const makePeer = useCallback(
    (peerId: string, offerer: boolean) => {
      const old = pcsRef.current.get(peerId);
      if (old) old.pc.close();
      const pc = new RTCPeerConnection(ICE);
      localRef.current?.getTracks().forEach((t) => pc.addTrack(t, localRef.current as MediaStream));
      pc.ontrack = (e) => setStreams((prev) => ({ ...prev, [peerId]: e.streams[0] }));
      pc.onconnectionstatechange = () => {
        const current = pcsRef.current.get(peerId);
        if (current?.pc !== pc) return;
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') dropPeer(peerId);
      };
      pcsRef.current.set(peerId, { pc, at: Date.now(), offerer });
      return pc;
    },
    [dropPeer],
  );

  const handleSignal = useCallback(
    async (row: Row, data: Signal) => {
      const mine = peerIdRef.current;
      if (!mine || data.to !== mine || !data.p || !data.sdp) return;
      if (data.t === 'v-offer') {
        const pc = makePeer(data.p, false);
        await pc.setRemoteDescription({ type: 'offer', sdp: data.sdp });
        await pc.setLocalDescription(await pc.createAnswer());
        await gather(pc);
        await send({ t: 'v-answer', p: mine, to: data.p, sdp: pc.localDescription?.sdp });
      } else if (data.t === 'v-answer') {
        const entry = pcsRef.current.get(data.p);
        if (entry && entry.offerer && entry.pc.signalingState === 'have-local-offer') {
          await entry.pc.setRemoteDescription({ type: 'answer', sdp: data.sdp });
        }
      }
      void row;
    },
    [makePeer, send],
  );

  const offerTo = useCallback(
    async (peerId: string) => {
      const mine = peerIdRef.current;
      const pc = makePeer(peerId, true);
      await pc.setLocalDescription(await pc.createOffer());
      await gather(pc);
      await send({ t: 'v-offer', p: mine, to: peerId, sdp: pc.localDescription?.sdp });
    },
    [makePeer, send],
  );

  const poll = useCallback(async () => {
    const rows = await db<Row[]>(
      `staff_messages?select=id,sender,body,created_at&kind=eq.call&room=eq.${ROOM}&order=created_at.desc&limit=80`,
    );
    const now = serverNow();
    const byPeer = new Map<string, VoiceMember & { last: number; left: boolean }>();
    const ordered = [...rows].reverse();
    for (const row of ordered) {
      const data = parse(row.body);
      if (!data.t?.startsWith('v-') || !data.p) continue;
      const at = new Date(row.created_at).getTime();
      if (data.t === 'v-join' || data.t === 'v-hb') {
        const prev = byPeer.get(data.p);
        byPeer.set(data.p, {
          peerId: data.p,
          email: row.sender,
          since: prev && !prev.left ? Math.min(prev.since, at) : at,
          last: at,
          left: false,
        });
      } else if (data.t === 'v-leave') {
        const prev = byPeer.get(data.p);
        if (prev) prev.left = true;
      }
    }
    const live = [...byPeer.values()]
      .filter((m) => !m.left && now - m.last < MEMBER_TTL_MS)
      .map(({ peerId, email, since }) => ({ peerId, email, since }))
      .sort((a, b) => a.since - b.since || a.peerId.localeCompare(b.peerId));
    membersRef.current = live;
    setMembers(live);

    const mine = peerIdRef.current;
    if (!mine) return;

    // Answer offers addressed to me that arrived after I joined.
    for (const row of ordered) {
      if (seenRef.current.has(row.id)) continue;
      seenRef.current.add(row.id);
      if (row.sender === me && !parse(row.body).to) continue;
      if (new Date(row.created_at).getTime() < joinedAtRef.current - 3000) continue;
      const data = parse(row.body);
      if (data.t === 'v-offer' || data.t === 'v-answer') {
        await handleSignal(row, data).catch(() => {});
      }
    }

    const ids = new Set(live.map((m) => m.peerId));
    for (const peerId of [...pcsRef.current.keys()]) {
      if (!ids.has(peerId)) dropPeer(peerId);
    }
    const self = live.find((m) => m.peerId === mine);
    for (const m of live) {
      if (m.peerId === mine) continue;
      const entry = pcsRef.current.get(m.peerId);
      if (entry) {
        // An offer nobody answered: try again.
        if (entry.offerer && entry.pc.signalingState === 'have-local-offer' && Date.now() - entry.at > OFFER_TIMEOUT_MS) {
          dropPeer(m.peerId);
        } else continue;
      }
      // The person who joined later starts the connection, so each pair is set up exactly once.
      const iStartIt = self
        ? self.since > m.since || (self.since === m.since && mine > m.peerId)
        : joinedAtRef.current > m.since;
      if (iStartIt) await offerTo(m.peerId).catch(() => dropPeer(m.peerId));
    }
  }, [db, me, dropPeer, handleSignal, offerTo]);

  const leave = useCallback(() => {
    const mine = peerIdRef.current;
    if (mine) void send({ t: 'v-leave', p: mine }, true).catch(() => {});
    for (const peerId of [...pcsRef.current.keys()]) dropPeer(peerId);
    localRef.current?.getTracks().forEach((t) => t.stop());
    localRef.current = null;
    setLocalStream(null);
    peerIdRef.current = '';
    setMyPeerId('');
    joinedAtRef.current = 0;
    mutedRef.current = false;
    deafRef.current = false;
    setJoined(false);
    setMuted(false);
    setDeafened(false);
  }, [dropPeer, send]);

  const join = useCallback(async () => {
    if (!me || peerIdRef.current) return;
    setJoining(true);
    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        });
      } catch {
        throw new Error('Allow the microphone to join the voice room.');
      }
      localRef.current = stream;
      setLocalStream(stream);
      const peerId = crypto.randomUUID();
      peerIdRef.current = peerId;
      setMyPeerId(peerId);
      joinedAtRef.current = serverNow();
      seenRef.current = new Set();
      await send({ t: 'v-join', p: peerId });
      setJoined(true);
      await poll().catch(() => {});
    } catch (e) {
      leave();
      throw e;
    } finally {
      setJoining(false);
    }
  }, [leave, me, poll, send]);

  // Watch the room (so the sidebar can show who is in it) and keep our own presence fresh while joined.
  useEffect(() => {
    if (!enabled || !me) return;
    const watch = () => {
      poll().catch(() => {});
    };
    watch();
    const pollId = setInterval(watch, POLL_MS);
    const beatId = setInterval(() => {
      const mine = peerIdRef.current;
      if (mine) void send({ t: 'v-hb', p: mine }).catch(() => {});
    }, HEARTBEAT_MS);
    return () => {
      clearInterval(pollId);
      clearInterval(beatId);
    };
  }, [enabled, me, poll, send]);

  // Leave when the portal closes or the staff member signs out.
  useEffect(() => {
    const onClose = () => {
      if (peerIdRef.current) leave();
    };
    window.addEventListener('pagehide', onClose);
    return () => {
      window.removeEventListener('pagehide', onClose);
      onClose();
    };
  }, [leave]);

  const applyMic = useCallback(() => {
    const on = !mutedRef.current && !deafRef.current;
    localRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = on;
    });
    setMuted(mutedRef.current || deafRef.current);
    setDeafened(deafRef.current);
  }, []);

  const toggleMute = useCallback(() => {
    // Unmuting while deafened also lets you hear again, like Discord.
    if (deafRef.current) {
      deafRef.current = false;
      mutedRef.current = false;
    } else {
      mutedRef.current = !mutedRef.current;
    }
    applyMic();
  }, [applyMic]);

  const toggleDeafen = useCallback(() => {
    deafRef.current = !deafRef.current;
    applyMic();
  }, [applyMic]);

  return {
    members,
    joined,
    joining,
    muted,
    deafened,
    myPeerId,
    streams,
    localStream,
    join,
    leave,
    toggleMute,
    toggleDeafen,
  };
}
