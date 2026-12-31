'use client';

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { StaffSession } from '@/lib/auth';
import { serverNow } from '@/lib/server-clock';
import { roomFor, shortName } from './chat-shared';
import type { DbFn, PortalTools } from './types';
import type { VoiceApi } from './useVoiceRoom';

// One-to-one calls between staff (WebRTC). The offer and the answer travel through the team chat table as hidden
// `call` rows. The team voice room is separate: useVoiceRoom.ts.
const ICE: RTCConfiguration = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };
const RING_MS = 45000;

export interface CallState {
  id: string;
  room: string;
  title: string;
  video: boolean;
  outgoing: boolean;
  status: string;
  incomingOffer?: { id: string; sdp: string };
  stream?: MediaStream;
  pc?: RTCPeerConnection;
  timeout?: ReturnType<typeof setTimeout>;
  muted: boolean;
  camOff: boolean;
  accepted: boolean;
  name?: string;
  remote?: MediaStream;
  connectedAt?: number;
  deafened?: boolean;
  sharing?: boolean;
  minimized?: boolean;
}

const gatherIce = (pc: RTCPeerConnection) =>
  new Promise<void>((done) => {
    if (pc.iceGatheringState === 'complete') {
      done();
      return;
    }
    pc.addEventListener('icegatheringstatechange', () => {
      if (pc.iceGatheringState === 'complete') done();
    });
    setTimeout(done, 3000);
  });

const setMic = (on: boolean, stream?: MediaStream) =>
  stream?.getAudioTracks().forEach((t) => {
    t.enabled = on;
  });

/**
 * The call that is on now, and what can be done with it. Rings for calls from colleagues while someone is signed in.
 * `staffId` is empty until then: it follows the person, not the session, so renewing a sign-in does not end a call.
 */
export function useStaffCalls({
  db,
  run,
  sessionRef,
  staffId,
  voice,
}: {
  db: DbFn;
  run: PortalTools['run'];
  sessionRef: RefObject<StaffSession | null>;
  staffId: string | undefined;
  voice: VoiceApi;
}) {
  const [callState, setCallState] = useState<CallState | null>(null);
  const callRef = useRef<CallState | null>(null);
  useEffect(() => {
    callRef.current = callState;
  });
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const screenRef = useRef<MediaStream | null>(null);
  const seenCallMsgsRef = useRef<Set<string>>(new Set());

  const closeCall = useCallback(() => {
    const c = callRef.current;
    if (!c) return;
    if (c.timeout) clearTimeout(c.timeout);
    c.stream?.getTracks().forEach((t) => t.stop());
    c.pc?.close();
    screenRef.current?.getTracks().forEach((t) => t.stop());
    screenRef.current = null;
    remoteStreamRef.current = null;
    callRef.current = null;
    setCallState(null);
  }, []);

  const signalCall = useCallback(
    (room: string, data: Record<string, unknown>) => {
      const me = sessionRef.current?.email;
      if (!me) return Promise.resolve();
      return db('staff_messages', {
        method: 'POST',
        prefer: 'return=minimal',
        body: { room, sender: me, kind: 'call', body: JSON.stringify(data) },
        // Hanging up still reaches the other person when it happens by closing the page.
        keepalive: data.t === 'end',
      });
    },
    [db, sessionRef],
  );

  /** Changes the call that is on now. A call that has already ended is never brought back. */
  const updateCall = useCallback((id: string, change: Partial<CallState>) => {
    if (callRef.current?.id !== id) return;
    callRef.current = { ...callRef.current, ...change };
    setCallState((prev) => (prev?.id === id ? { ...prev, ...change } : prev));
  }, []);

  const hangUp = useCallback(() => {
    const c = callRef.current;
    if (!c) return;
    signalCall(c.room, { t: 'end', id: c.id }).catch(() => {});
    closeCall();
  }, [closeCall, signalCall]);

  const connectCallMedia = useCallback(async (c: CallState) => {
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: c.video });
    } catch {
      throw new Error(
        c.video
          ? 'Allow the camera and microphone to make a video call.'
          : 'Allow the microphone to make a call.',
      );
    }
    if (callRef.current?.id !== c.id) {
      stream.getTracks().forEach((t) => t.stop());
      return null;
    }
    const pc = new RTCPeerConnection(ICE);
    stream.getTracks().forEach((t) => pc.addTrack(t, stream));
    // Mute or camera off may have been pressed while the browser was still asking for the microphone.
    const { muted, camOff } = callRef.current;
    stream.getAudioTracks().forEach((t) => (t.enabled = !muted));
    stream.getVideoTracks().forEach((t) => (t.enabled = !camOff));
    // Kept with the call straight away, so ending it at any moment turns the microphone and camera off.
    updateCall(c.id, { stream, pc });
    pc.ontrack = (e) => {
      if (callRef.current?.id !== c.id) return;
      remoteStreamRef.current = e.streams[0];
      if (remoteVideoRef.current) remoteVideoRef.current.srcObject = e.streams[0];
      updateCall(c.id, { remote: e.streams[0] });
    };
    pc.onconnectionstatechange = () => {
      const now = callRef.current;
      if (now?.id !== c.id) return;
      if (pc.connectionState === 'connected') {
        if (now.timeout) clearTimeout(now.timeout);
        updateCall(c.id, { status: 'Connected', connectedAt: now.connectedAt ?? Date.now() });
      }
      if (pc.connectionState === 'failed') {
        updateCall(c.id, { status: 'Could not connect. This network may block direct calls.' });
      }
    };
    return { stream, pc };
  }, [updateCall]);

  const startCall = useCallback(
    async (other: string, video: boolean) => {
      const me = sessionRef.current?.email;
      if (!me || callRef.current) return;
      if (voice.joined) throw new Error('Leave the team voice room before starting a call.');
      const c: CallState = {
        id: crypto.randomUUID(),
        room: roomFor(me, other),
        title: `${video ? 'Video' : 'Voice'} call with ${shortName(other)}`,
        name: shortName(other),
        video,
        outgoing: true,
        status: 'Calling…',
        muted: false,
        camOff: false,
        accepted: true,
      };
      callRef.current = c;
      setCallState(c);
      try {
        const media = await connectCallMedia(c);
        if (!media) return;
        if (localVideoRef.current) localVideoRef.current.srcObject = media.stream;

        await media.pc.setLocalDescription(await media.pc.createOffer());
        await gatherIce(media.pc);
        if (callRef.current?.id !== c.id) return;
        await signalCall(c.room, {
          t: 'offer',
          id: c.id,
          video,
          sdp: media.pc.localDescription?.sdp,
        });
        const timeout = setTimeout(() => {
          if (callRef.current?.id === c.id) {
            hangUp();
            void run(async () => {
              throw new Error('No answer.');
            });
          }
        }, RING_MS);
        updateCall(c.id, { timeout });
      } catch (e) {
        if (callRef.current?.id === c.id) closeCall();
        throw e;
      }
    },
    [closeCall, connectCallMedia, hangUp, run, sessionRef, signalCall, updateCall, voice.joined],
  );

  const acceptIncomingCall = useCallback(async () => {
    const c = callRef.current;
    if (!c || !c.incomingOffer) return;
    if (voice.joined) voice.leave();
    // Answered: the ringing time limit must not end the call while it is still connecting.
    if (c.timeout) clearTimeout(c.timeout);
    updateCall(c.id, { accepted: true, status: 'Connecting…', timeout: undefined });
    try {
      const media = await connectCallMedia(c);
      if (!media) return;
      if (localVideoRef.current) localVideoRef.current.srcObject = media.stream;
      await media.pc.setRemoteDescription({ type: 'offer', sdp: c.incomingOffer.sdp });
      await media.pc.setLocalDescription(await media.pc.createAnswer());
      await gatherIce(media.pc);
      if (callRef.current?.id === c.id) {
        await signalCall(c.room, {
          t: 'answer',
          id: c.id,
          sdp: media.pc.localDescription?.sdp,
        });
      }
    } catch (e) {
      if (callRef.current?.id === c.id) hangUp();
      throw e;
    }
  }, [connectCallMedia, hangUp, signalCall, updateCall, voice]);

  const toggleMute = () => {
    const c = callState;
    if (!c) return;
    // Un-muting while deafened also un-deafens, like Discord.
    const muted = !c.muted;
    setMic(!muted, c.stream);
    if (!muted && c.deafened && remoteVideoRef.current) remoteVideoRef.current.muted = false;
    setCallState((prev) =>
      prev ? { ...prev, muted, deafened: muted ? prev.deafened : false } : prev,
    );
  };

  const toggleDeafen = () => {
    const c = callState;
    if (!c) return;
    const deafened = !c.deafened;
    if (remoteVideoRef.current) remoteVideoRef.current.muted = deafened;
    // Deafening also mutes your microphone; undeafening restores it unless you muted yourself first.
    const muted = deafened ? true : c.muted && !c.deafened;
    setMic(!muted, c.stream);
    setCallState((prev) => (prev ? { ...prev, deafened, muted } : prev));
  };

  const toggleCamera = () => {
    const c = callState;
    if (!c) return;
    const tracks = c.stream?.getVideoTracks() || [];
    const camOff = !c.camOff;
    tracks.forEach((t) => {
      t.enabled = !camOff;
    });
    setCallState((prev) => (prev ? { ...prev, camOff } : prev));
  };

  const toggleScreenShare = async () => {
    const c = callState;
    const sender = c?.pc?.getSenders().find((x) => x.track?.kind === 'video');
    if (!c || !sender) throw new Error('Screen sharing works once the video call is connected.');
    const stopSharing = () => {
      screenRef.current?.getTracks().forEach((t) => t.stop());
      screenRef.current = null;
      const cam = callRef.current?.stream?.getVideoTracks()[0] ?? c.stream?.getVideoTracks()[0];
      if (cam) void sender.replaceTrack(cam);
      setCallState((prev) => (prev ? { ...prev, sharing: false } : prev));
    };
    if (c.sharing) {
      stopSharing();
      return;
    }
    let screen: MediaStream;
    try {
      screen = await navigator.mediaDevices.getDisplayMedia({ video: true });
    } catch {
      return; // the person closed the picker
    }
    // The call ended while the picker was open.
    if (callRef.current?.id !== c.id) {
      screen.getTracks().forEach((t) => t.stop());
      return;
    }
    screenRef.current = screen;
    const track = screen.getVideoTracks()[0];
    track.onended = stopSharing;
    await sender.replaceTrack(track);
    setCallState((prev) => (prev ? { ...prev, sharing: true } : prev));
  };

  useEffect(() => {
    if (localVideoRef.current && callState?.stream) {
      localVideoRef.current.srcObject = callState.stream;
    }
    if (remoteVideoRef.current && remoteStreamRef.current) {
      remoteVideoRef.current.srcObject = remoteStreamRef.current;
    }
  }, [callState]);

  // Calls from colleagues.
  useEffect(() => {
    if (!staffId) return;
    seenCallMsgsRef.current.clear();

    const checkCalls = async () => {
      const me = sessionRef.current?.email;
      if (!me) return;
      const rows = await db<
        Array<{ id: string; room: string; sender: string; body: string; created_at: string }>
      >(
        'staff_messages?select=id,room,sender,body,created_at&kind=eq.call&room=like.dm*&order=created_at.desc&limit=30',
      );
      const parsed = rows.map((r) => {
        try {
          return { row: r, data: JSON.parse(r.body) as Record<string, unknown> };
        } catch {
          return { row: r, data: {} as Record<string, unknown> };
        }
      });
      const ended = new Set(
        parsed
          .filter((x) => x.data.t === 'end' || x.data.t === 'answer')
          .map((x) => String(x.data.id)),
      );
      for (const { row, data } of parsed.reverse()) {
        if (seenCallMsgsRef.current.has(row.id)) continue;
        seenCallMsgsRef.current.add(row.id);
        if (row.sender === me) continue;
        if (data.t === 'offer') {
          // A call from a while ago (this page just opened, or the laptop was asleep) must not ring now.
          const old = serverNow() - new Date(row.created_at).getTime() > RING_MS;
          const offerId = String(data.id);
          if (ended.has(offerId) || old) continue;
          if (callRef.current) {
            await signalCall(row.room, { t: 'end', id: offerId }).catch(() => {});
          } else {
            const incoming: CallState = {
              id: offerId,
              room: row.room,
              title: `${shortName(row.sender)} is calling`,
              name: shortName(row.sender),
              video: Boolean(data.video),
              outgoing: false,
              status: data.video ? 'Incoming video call' : 'Incoming voice call',
              incomingOffer: { id: offerId, sdp: String(data.sdp || '') },
              muted: false,
              camOff: false,
              accepted: false,
            };
            incoming.timeout = setTimeout(() => {
              if (callRef.current?.id === offerId) closeCall();
            }, RING_MS);
            callRef.current = incoming;
            setCallState(incoming);
          }
        } else if (callRef.current && String(data.id) === callRef.current.id) {
          if (data.t === 'answer' && callRef.current.outgoing && callRef.current.pc) {
            if (callRef.current.timeout) clearTimeout(callRef.current.timeout);
            updateCall(callRef.current.id, { status: 'Connecting…', timeout: undefined });
            await callRef.current.pc.setRemoteDescription({
              type: 'answer',
              sdp: String(data.sdp || ''),
            });
          }
          if (data.t === 'end') closeCall();
        }
      }
    };

    checkCalls().catch(() => {});
    const callId = setInterval(() => {
      checkCalls().catch(() => {});
    }, 3000);
    const onClose = () => {
      if (callRef.current) hangUp();
    };
    window.addEventListener('pagehide', onClose);
    return () => {
      window.removeEventListener('pagehide', onClose);
      clearInterval(callId);
      onClose();
    };
  }, [staffId, db, sessionRef, signalCall, updateCall, closeCall, hangUp]);

  const setMinimized = (minimized: boolean) => setCallState((prev) => (prev ? { ...prev, minimized } : prev));

  return {
    call: callState,
    callRef,
    localVideoRef,
    remoteVideoRef,
    startCall,
    acceptIncomingCall,
    hangUp,
    toggleMute,
    toggleDeafen,
    toggleCamera,
    toggleScreenShare,
    setMinimized,
  };
}
