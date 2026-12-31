'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  getStaffSession,
  keepStaffSession,
  offerToSavePassword,
  type AuthTokenResponse,
  type StaffSession,
} from '@/lib/auth';
import type { PackageRecord } from '@/lib/packages';
import { todayIso } from '@/lib/site';
import { BOOKING_STATUSES, can, hasRole, REQUEST_STATUSES, requestStatusProblem, type Right, type StaffPerson } from '@/lib/staff-roles';
import {
  detailsFrom,
  memberSince,
  plainError,
  request,
  type ProfileDetails,
  type RequestOptions,
  type SupabaseError,
} from '@/lib/supabase';
import { AvatarPicker } from '../AvatarPicker';
import { ActionIcon } from '../Icons';
import { ProfileDetailsFields } from '../ProfileDetailsFields';
import { RevealablePassword } from '../RevealablePassword';
import { PortalChat } from './PortalChat';
import { roomFor } from './chat-shared';
import { useChatOverview } from './useChatOverview';
import { CallPanel } from './CallPanel';
import { ChatDock } from './ChatDock';
import { VoiceAudio, VoicePill } from './VoiceRoom';
import { pricedBookings } from './pricedBookings';
import { serverNow } from '@/lib/server-clock';
import { useVoiceRoom } from './useVoiceRoom';
import { DateField } from '../Calendar';
import { PortalPackages } from './PortalPackages';
import { CouponPanel } from './CouponPanel';
import { PosterAgentPanel } from './PosterAgentPanel';
import { ReviewsPanel } from './ReviewsPanel';
import { PosPanel, DRAFT_KEY, POS_PICK_KEY } from './PosPanel';
import { TodayPanel } from './TodayPanel';
import { ExportPanel } from './ExportPanel';
import { StaffAccountsPanel } from './StaffAccountsPanel';
import { BusinessPhonePanel } from './BusinessPhonePanel';
import { OwnerNote } from './OwnerNote';
import { PaymentDetailsPanel } from './PaymentDetailsPanel';
import { findFilter, useFindRows, withFound } from './useFindRows';
import { MailTrouble } from './MailTrouble';
import { StaffBookingCard } from './StaffBookingCard';
import { emailLink } from './email-link';
import { useConfirm } from '../useConfirm';
import type {
  DbFn,
  PortalTools,
  QuoteRequestRow,
  StaffBookingOffer,
  StaffBookingRow,
  StaffTaskRow,
} from './types';

type TabName = 'today' | 'requests' | 'bookings' | 'pos' | 'packages' | 'tasks' | 'chat' | 'profile';
const TAB_NAMES: TabName[] = ['today', 'requests', 'bookings', 'pos', 'packages', 'tasks', 'chat', 'profile'];
/** A tab opens with any one of these rights. The other tabs are for everyone on the staff. */
const TAB_RIGHTS: Partial<Record<TabName, Right[]>> = {
  requests: ['seeBookings'],
  bookings: ['seeBookings'],
  pos: ['makeReceipts'],
  packages: ['packages', 'reviews', 'coupons'],
};
const mayOpen = (person: StaffPerson, tab: TabName) => !TAB_RIGHTS[tab] || TAB_RIGHTS[tab].some((r) => can(person, r));
const NOBODY: StaffPerson = { isAdmin: false, isOwner: false, position: null };
const TAB_KEY = 'tt-staff-tab';
// Staff are signed out after this long without touching the portal. The time is stored, so a refresh does not reset it.
const ACTIVE_KEY = 'tt-staff-active';
const IDLE_MS = 30 * 60 * 1000;
const TASK_COLUMNS: ReadonlyArray<readonly [StaffTaskRow['status'], string]> = [
  ['todo', 'To do'],
  ['doing', 'Pending'],
  ['done', 'Done'],
];
const PRIORITIES = ['normal', 'high', 'low'] as const;

const FINISHED: Record<string, string[]> = {
  review: ['Publish or hide review'],
  options_sent: ['Send price'],
  quoted: ['Contact customer'],
  paid: ['Contact customer'],
  completed: ['Contact customer'],
  pending_payment: ['Send price', 'Send bank details', 'Check payment'],
  payment_review: ['Send price', 'Send bank details'],
  confirmed: ['Send price', 'Send bank details', 'Check payment'],
  cancelled: ['Send price', 'Send bank details', 'Check payment', 'Contact customer'],
};

const ICE: RTCConfiguration = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };
const PAGE = 200; // requests and bookings loaded at a time
const DONE_PAGE = 30; // finished tasks loaded at a time
const RING_MS = 45000;

const words = (s: string) => String(s).replace(/_/g, ' ');
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const shortName = (email: string) => email.split('@')[0];

function timeAgo(iso: string) {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? 'yesterday' : `${days} days ago`;
}

interface CallState {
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

interface StaffProfile {
  full_name?: string;
  phone?: string;
  position?: string;
  details?: ProfileDetails;
  created_at?: string;
}

function RequestCard({
  row,
  tools,
}: {
  row: QuoteRequestRow;
  tools: PortalTools;
}) {
  const [status, setStatus] = useState(row.status);
  const [busy, setBusy] = useState(false);
  // Only the steps this person may take. A status from before this list stays selectable while it is the saved one.
  const choices = [
    ...((REQUEST_STATUSES as readonly string[]).includes(row.status) ? [] : [row.status]),
    ...REQUEST_STATUSES.filter((s) => !requestStatusProblem(tools.person, row.service, row.status, s)),
  ];

  return (
    <article className="box req-card">
      <div className="card-head">
        <div>
          <h3>{row.ref || 'No reference'}</h3>
          {row.service || row.name ? (
            <p className="req-sub">{[row.service, row.name].filter(Boolean).join(' · ')}</p>
          ) : null}
        </div>
        <span className={`badge st-${row.status}`}>{capital(words(row.status))}</span>
      </div>
      {row.ref ? <MailTrouble bookingRef={row.ref} subject={row.mail_unsent} tools={tools} /> : null}
      <p className="req-contact">
        {row.email ? <a href={`mailto:${row.email}`}>{row.email}</a> : null}
        {row.phone ? <a href={`tel:${row.phone}`}>{row.phone}</a> : null}
        {row.company ? <span>{row.company}</span> : null}
      </p>
      {row.details ? <p className="pre req-details">{row.details}</p> : null}
      <p className="note" title={new Date(row.created_at).toLocaleString()}>
        Received {timeAgo(row.created_at)} · {new Date(row.created_at).toLocaleDateString('en-GB')}
      </p>
      <div className="row">
        {row.email ? (
          <a
            className="btn ghost"
            href={emailLink(
              row.email,
              `TripnTravel request${row.ref ? ` ${row.ref}` : ''}`,
              `Salam${row.name ? ` ${row.name}` : ''}. TripnTravel here, about your request${row.ref ? ` ${row.ref}` : ''}.\n\n`,
            )}
            target="_blank"
            rel="noopener"
          >
            Email customer
          </a>
        ) : null}
        {choices.length > 1 ? (
        <select
          aria-label="Status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          {choices.map((s) => (
            <option key={s} value={s}>
              {words(s)}
            </option>
          ))}
        </select>
        ) : null}
        {choices.length > 1 ? (
        <button
          type="button"
          className="btn"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            void tools
              .run(async () => {
                await tools.change(`quote_requests?id=eq.${row.id}`, 'PATCH', { status });
                await tools.log(`quote_requests status: ${status}`, row.ref || undefined);
                await tools.finishTasks(row.ref, status);
                await tools.redraw();
              })
              .finally(() => setBusy(false));
          }}
        >
          {busy ? 'Please wait…' : 'Save status'}
        </button>
        ) : null}
      </div>
    </article>
  );
}

export function StaffPortal() {
  const [confirm, confirmDialog] = useConfirm();
  const [session, setSession] = useState<StaffSession | null>(null);
  const [verifiedStaff, setVerifiedStaff] = useState(false);
  /** Who is signed in and what their role is. Read at sign-in and again every 30 seconds. */
  const [person, setPerson] = useState<StaffPerson>(NOBODY);
  const isOwner = person.isOwner;
  const [authView, setAuthView] = useState<'signin' | 'forgot' | 'forgot_sent'>('signin');
  const [chosenTab, setTab] = useState<TabName>('today');
  // A tab the role does not open, or no longer opens, shows Today instead.
  const tab = mayOpen(person, chosenTab) ? chosenTab : 'today';
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const [savedToast, setSavedToast] = useState<string | null>(null);
  const [alertToast, setAlertToast] = useState<{ tab: TabName; text: string } | null>(null);
  const [waiting, setWaiting] = useState({ requests: 0, bookings: 0 });
  const [notifPerm, setNotifPerm] = useState<NotificationPermission | null>(null);

  // Tab data
  const [requestsRows, setRequestsRows] = useState<QuoteRequestRow[]>([]);
  const [requestFilter, setRequestFilter] = useState('all');
  const [requestSearch, setRequestSearch] = useState('');
  // How many of the newest rows are loaded; "Load older" raises it.
  const [requestLimit, setRequestLimit] = useState(PAGE);
  const [bookingLimit, setBookingLimit] = useState(PAGE);
  const [doneLimit, setDoneLimit] = useState(DONE_PAGE);

  const [bookingRows, setBookingRows] = useState<StaffBookingRow[]>([]);
  const [bookingOffers, setBookingOffers] = useState<StaffBookingOffer[]>([]);
  const [offersReady, setOffersReady] = useState(true);
  const [lastInstructions, setLastInstructions] = useState('');
  const [bookingFilter, setBookingFilter] = useState('all');
  const [bookingSearch, setBookingSearch] = useState('');

  const [packageRows, setPackageRows] = useState<PackageRecord[]>([]);
  const [packagesLoaded, setPackagesLoaded] = useState(false);

  const [taskRows, setTaskRows] = useState<StaffTaskRow[]>([]);
  const [openedRef, setOpenedRef] = useState<string | null>(null);
  const [openedWorkData, setOpenedWorkData] = useState<{
    /** The reference these belong to, so an earlier booking never shows under a new one. */
    ref: string;
    booking?: StaffBookingRow;
    offer?: StaffBookingOffer | null;
    offersReady: boolean;
    lastInstructions: string;
    enquiry?: QuoteRequestRow;
  } | null>(null);

  const [profileData, setProfileData] = useState<StaffProfile | null>(null);

  // Call overlay state
  const [callState, setCallState] = useState<CallState | null>(null);
  const callRef = useRef<CallState | null>(null);
  useEffect(() => {
    callRef.current = callState;
  });
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const screenRef = useRef<MediaStream | null>(null);

  const sessionRef = useRef<StaffSession | null>(null);
  useEffect(() => {
    sessionRef.current = session;
  });
  const renewingRef = useRef<Promise<AuthTokenResponse> | null>(null);
  const knownAlertsRef = useRef<Set<string> | null>(null);
  const seenCallMsgsRef = useRef<Set<string>>(new Set());
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const openedSectionRef = useRef<HTMLElement>(null);
  const signInFormRef = useRef<HTMLFormElement>(null);

  const showSaved = useCallback((text = 'Saved') => {
    setSavedToast(text);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setSavedToast(null), 3000);
  }, []);

  const db = useCallback<DbFn>(async <T,>(path: string, options: RequestOptions = {}) => {
    const s = sessionRef.current;
    if (!s) throw new Error('Please sign in again.');
    try {
      return await request<T>('/rest/v1/' + path, { ...options, token: s.token });
    } catch (e) {
      const err = e as SupabaseError;
      if (err.status !== 401) throw e;
      // Another request may have renewed the token while this one was out.
      const current = sessionRef.current;
      if (current && current.token !== s.token) {
        return request<T>('/rest/v1/' + path, { ...options, token: current.token });
      }
      try {
        // A tab fires several requests at once; they share one renewal, as a refresh token is single use.
        renewingRef.current ??= request<AuthTokenResponse>('/auth/v1/token?grant_type=refresh_token', {
          method: 'POST',
          body: { refresh_token: s.refresh },
        }).finally(() => {
          renewingRef.current = null;
        });
        const renewed = await renewingRef.current;
        const nextSession = keepStaffSession(renewed);
        sessionRef.current = nextSession;
        setSession(nextSession);
      } catch (renewError) {
        const rErr = renewError as SupabaseError;
        if (!(rErr.status && rErr.status >= 400 && rErr.status < 500)) throw renewError;
        keepStaffSession(null);
        sessionRef.current = null;
        setSession(null);
        setVerifiedStaff(false);
        setAuthView('signin');
        throw renewError;
      }
      return request<T>('/rest/v1/' + path, { ...options, token: sessionRef.current?.token });
    }
  }, []);

  const getToken = useCallback(async () => {
    await db('profiles?select=id&limit=1');
    return sessionRef.current?.token || '';
  }, [db]);

  const change = useCallback(
    async (path: string, method: string, body?: unknown) => {
      const rows = await db<unknown[]>(path, {
        method,
        body,
        prefer: 'return=representation',
      });
      if (!rows.length) {
        throw new Error('Nothing was changed. You may not have permission.');
      }
    },
    [db],
  );

  const log = useCallback(
    async (action: string, ref?: string) => {
      showSaved(
        action.charAt(0).toUpperCase() +
          action.slice(1).replace('quote_requests', 'request').replace(/_/g, ' '),
      );
      await db('staff_activity', {
        method: 'POST',
        body: { actor: sessionRef.current?.email, action, ref },
      }).catch(() => {});
    },
    [db, showSaved],
  );

  const finishTasks = useCallback(
    async (ref: string | null | undefined, stage: string) => {
      if (!ref || !FINISHED[stage]) return;
      const titles = FINISHED[stage].map((what) => `"${what}: ${ref}"`).join(',');
      await db(
        `staff_tasks?status=neq.done&created_by=eq.automatic&title=in.(${encodeURIComponent(
          titles,
        )})`,
        { method: 'PATCH', body: { status: 'done' } },
      ).catch(() => {});
    },
    [db],
  );

  const run = useCallback(async (action: () => Promise<void>) => {
    setMessage('');
    try {
      await action();
    } catch (e) {
      setMessage(plainError(e));
    }
  }, []);

  /** Offers of these bookings, asked for in small groups so the address never gets too long. */
  const offersFor = useCallback(
    async (ids: string[]) => {
      const groups: string[][] = [];
      for (let i = 0; i < ids.length; i += 80) groups.push(ids.slice(i, i + 80));
      const lists = await Promise.all(
        groups.map((g) => db<StaffBookingOffer[]>(`booking_offers?select=*&booking_id=in.(${g.join(',')})`)),
      );
      return lists.flat();
    },
    [db],
  );

  /** The newest rows of a list, read in pages because the server gives at most 1000 at a time. */
  const newest = useCallback(
    async <T,>(table: string, count: number) => {
      const all: T[] = [];
      while (all.length < count) {
        const ask = Math.min(500, count - all.length);
        const page = await db<T[]>(`${table}?select=*&order=created_at.desc,id&limit=${ask}&offset=${all.length}`);
        all.push(...page);
        if (page.length < ask) break;
      }
      return all;
    },
    [db],
  );

  const loadOffers = useCallback(async (bookingIds: string[] = []) => {
    try {
      const offers = await db<StaffBookingOffer[]>(
        'booking_offers?select=*&order=updated_at.desc&limit=500',
      );
      if (offers.length === 500) {
        // There are more: also read the ones of the bookings on screen, or their price would look unsent.
        const have = new Set(offers.map((o) => o.booking_id));
        offers.push(...(await offersFor(bookingIds.filter((id) => !have.has(id)))));
      }
      // The saved payment details come first; before any are saved, the last ones sent are used.
      const saved = await db<Array<{ details: string }>>('payment_settings?select=details').catch(() => []);
      return {
        offers,
        offersReady: true,
        lastInstructions:
          saved[0]?.details ?? offers.find((o) => o.payment_instructions)?.payment_instructions ?? '',
      };
    } catch (e) {
      const err = e as SupabaseError;
      if (err.status !== 404) throw e;
      return { offers: [] as StaffBookingOffer[], offersReady: false, lastInstructions: '' };
    }
  }, [db, offersFor]);

  const seesBookings = can(person, 'seeBookings');
  const watch = useCallback(async () => {
    if (!sessionRef.current) return;
    if (!seesBookings) {
      setWaiting({ requests: 0, bookings: 0 });
      document.title = 'Staff portal | TripnTravel';
      return;
    }
    const [requests, open] = await Promise.all([
      db<Array<{ id: string }>>('quote_requests?select=id&status=eq.new&limit=200'),
      db<Array<{ id: string; status: string }>>(
        'bookings?select=id,status&status=in.(quote_requested,payment_review)&limit=500',
      ),
    ]);
    const quoted = await pricedBookings(db, open.filter((b) => b.status === 'quote_requested').map((b) => b.id));
    const bookings = open.filter(
      (b) => b.status !== 'quote_requested' || !quoted.has(b.id),
    );
    const now = [
      ...requests.map((r) => `r:${r.id}`),
      ...bookings.map((b) => `b:${b.id}:${b.status}`),
    ];
    const fresh = knownAlertsRef.current
      ? now.filter((k) => !knownAlertsRef.current!.has(k))
      : [];
    knownAlertsRef.current = new Set(now);
    const nextWaiting = { requests: requests.length, bookings: bookings.length };
    setWaiting(nextWaiting);

    const total = nextWaiting.requests + nextWaiting.bookings;
    document.title = (total ? `(${total}) ` : '') + 'Staff portal | TripnTravel';

    if (fresh.some((k) => k.startsWith('b:'))) {
      const text = fresh.some((k) => k.endsWith(':payment_review'))
        ? 'A payment receipt arrived'
        : 'New booking request';
      setAlertToast({ tab: 'bookings', text });
      if (window.Notification?.permission === 'granted') {
        new Notification('TripnTravel', { body: text });
      }
    } else if (fresh.length) {
      setAlertToast({ tab: 'requests', text: 'New request' });
      if (window.Notification?.permission === 'granted') {
        new Notification('TripnTravel', { body: 'New request' });
      }
    }
  }, [db, seesBookings]);

  const chat = useChatOverview(db, verifiedStaff && session ? session.email : null);

  /** A booking number clicked in the chat opens that booking or request with its tasks. */
  const openRefFromChat = async (ref: string) => {
    if (!seesBookings) throw new Error('Your role does not open bookings.');
    const [bookings, requests] = await Promise.all([
      db<Array<{ ref: string }>>(`bookings?select=ref&ref=eq.${ref}`),
      db<Array<{ ref: string }>>(`quote_requests?select=ref&ref=eq.${ref}`),
    ]);
    if (!bookings.length && !requests.length) throw new Error(`No booking or request has the number ${ref}.`);
    setTab('tasks');
    setOpenedRef(ref);
  };

  const loadTab = useCallback(
    async (targetTab: TabName, currentOpenedRef: string | null) => {
      if (targetTab === 'requests') {
        setRequestsRows(await newest<QuoteRequestRow>('quote_requests', requestLimit));
      } else if (targetTab === 'bookings') {
        const rows = await newest<StaffBookingRow>('bookings', bookingLimit);
        const offerData = await loadOffers(rows.map((r) => r.id));
        setBookingRows(rows);
        setBookingOffers(offerData.offers);
        setOffersReady(offerData.offersReady);
        setLastInstructions(offerData.lastInstructions);
      } else if (targetTab === 'packages') {
        const rows = await db<PackageRecord[]>('products?select=*&order=created_at.desc');
        setPackageRows(rows);
        setPackagesLoaded(true);
      } else if (targetTab === 'tasks') {
        const [openTasks, doneTasks] = await Promise.all([
          db<StaffTaskRow[]>('staff_tasks?select=*&status=neq.done&order=created_at.desc'),
          db<StaffTaskRow[]>(`staff_tasks?select=*&status=eq.done&order=created_at.desc&limit=${doneLimit}`),
        ]);
        setTaskRows([...openTasks, ...doneTasks]);
        if (currentOpenedRef && seesBookings) {
          const [[booking], [enquiry]] = await Promise.all([
            db<StaffBookingRow[]>(`bookings?select=*&ref=eq.${currentOpenedRef}`),
            db<QuoteRequestRow[]>(`quote_requests?select=*&ref=eq.${currentOpenedRef}`),
          ]);
          const offerData = booking
            ? await loadOffers([booking.id])
            : { offers: [], offersReady: false, lastInstructions: '' };
          setOpenedWorkData({
            ref: currentOpenedRef,
            booking,
            offer: booking
              ? offerData.offers.find((o) => o.booking_id === booking.id) || null
              : null,
            offersReady: offerData.offersReady,
            lastInstructions: offerData.lastInstructions,
            enquiry,
          });
        } else {
          setOpenedWorkData(null);
        }
      } else if (targetTab === 'profile' && sessionRef.current) {
        const rows = await db<StaffProfile[]>(
          `profiles?select=full_name,phone,position,details,created_at&id=eq.${sessionRef.current.id}`,
        );
        setProfileData(rows[0] || {});
      }
    },
    [db, loadOffers, newest, requestLimit, bookingLimit, doneLimit, seesBookings],
  );

  const redraw = useCallback(async () => {
    if (!sessionRef.current || !verifiedStaff) return;
    watch().catch(() => {});
    await loadTab(tab, openedRef);
  }, [loadTab, openedRef, tab, verifiedStaff, watch]);

  const tools: PortalTools = useMemo(
    () => ({
      db,
      change,
      log,
      run,
      redraw,
      token: getToken,
      finishTasks,
      saved: showSaved,
      isOwner,
      person,
      can: (right: Right) => can(person, right),
    }),
    [db, change, log, run, redraw, getToken, finishTasks, showSaved, isOwner, person],
  );

  const voice = useVoiceRoom(db, session?.email, verifiedStaff);
  const joinVoice = useCallback(async () => {
    if (callRef.current) throw new Error('Finish your current call before joining the voice room.');
    await voice.join();
  }, [voice]);

  /* WebRTC Call management */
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
    [db],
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
    [closeCall, connectCallMedia, hangUp, run, signalCall, updateCall, voice.joined],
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

  const setMic = (on: boolean, stream?: MediaStream) =>
    stream?.getAudioTracks().forEach((t) => {
      t.enabled = on;
    });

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

  const verifyAndBoot = useCallback(
    async (s: StaffSession) => {
      sessionRef.current = s;
      const [profile] = await db<Array<{ is_admin?: boolean; is_owner?: boolean; position?: string | null }>>(
        `profiles?select=is_admin,is_owner,position&id=eq.${s.id}`,
      );
      if (!profile?.is_admin) {
        await request('/auth/v1/logout?scope=local', { method: 'POST', token: s.token }).catch(
          () => {},
        );
        keepStaffSession(null);
        sessionRef.current = null;
        setSession(null);
        setVerifiedStaff(false);
        throw new Error('This account does not have staff access.');
      }
      // Set the ref before rendering the tabs: their effects run before this component's and already call db.
      // The stored session is the newest one, as the check above may have renewed the token.
      const live = getStaffSession() || s;
      sessionRef.current = live;
      // The profile form must never open with the details of whoever used this tab before.
      setProfileData(null);
      setPerson({ isAdmin: true, isOwner: profile.is_owner === true, position: profile.position ?? null });
      setSession(live);
      setVerifiedStaff(true);
    },
    [db],
  );

  // Initial session load
  useEffect(() => {
    const savedTab = sessionStorage.getItem(TAB_KEY) as TabName | null;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the saved tab and notification permission live in the browser, so they are read after hydration
    if (savedTab && TAB_NAMES.includes(savedTab)) setTab(savedTab);
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setNotifPerm(Notification.permission);
    }

    const existing = getStaffSession();
    if (existing) {
      void run(() => verifyAndBoot(existing)).catch(() => {});
    }
  }, [run, verifyAndBoot]);

  // Logo home reset listener
  useEffect(() => {
    const onHome = () => {
      setTab('today');
      setOpenedRef(null);
    };
    window.addEventListener('tt-staff-home', onHome);
    return () => window.removeEventListener('tt-staff-home', onHome);
  }, []);

  // The Receipts tab reads the booking once, fills in the customer and the booking, then forgets it.
  const makeReceipt = (row: StaffBookingRow) => {
    try {
      sessionStorage.setItem(POS_PICK_KEY, JSON.stringify(row));
    } catch {
      // Without storage the tab still opens; staff pick the booking there.
    }
    setTab('pos');
    setOpenedRef(null);
  };

  // Load current tab data whenever verified/tab/openedRef changes
  useEffect(() => {
    if (!verifiedStaff || !session) return;
    sessionStorage.setItem(TAB_KEY, tab);
    // On phones the tabs scroll sideways, so the open one is brought into view.
    const bar = document.querySelector<HTMLElement>('.portal-bar');
    const open = bar?.querySelector<HTMLElement>('.portal-tab[aria-current]');
    if (bar && open) {
      bar.scrollLeft += open.getBoundingClientRect().left - bar.getBoundingClientRect().left - (bar.clientWidth - open.offsetWidth) / 2;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loading a tab fetches data and flags loading state
    void run(() => loadTab(tab, openedRef));
  }, [verifiedStaff, session, tab, openedRef, loadTab, run]);

  useEffect(() => {
    if (openedWorkData && openedSectionRef.current) {
      openedSectionRef.current.scrollIntoView({ block: 'nearest' });
    }
  }, [openedWorkData]);

  // Background watchers: alerts + presence + WebRTC call signaling.
  // They follow the person, not the session: a sign-in renewed in the background must not end a call.
  const staffId = session?.id;
  useEffect(() => {
    if (!verifiedStaff || !staffId) return;
    knownAlertsRef.current = null;
    seenCallMsgsRef.current.clear();

    const checkWatch = () => {
      watch().catch(() => {});
    };
    const beat = () => {
      const email = sessionRef.current?.email;
      if (!email) return;
      db('staff_presence?on_conflict=email', {
        method: 'POST',
        prefer: 'resolution=merge-duplicates,return=minimal',
        body: { email, last_seen: new Date().toISOString() },
      }).catch(() => {});
    };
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

    checkWatch();
    beat();
    checkCalls().catch(() => {});

    const watchId = setInterval(checkWatch, 30000);
    const beatId = setInterval(beat, 30000);
    const callId = setInterval(() => {
      checkCalls().catch(() => {});
    }, 3000);
    const onClose = () => {
      if (callRef.current) hangUp();
    };
    window.addEventListener('pagehide', onClose);

    return () => {
      window.removeEventListener('pagehide', onClose);
      clearInterval(watchId);
      clearInterval(beatId);
      clearInterval(callId);
      onClose();
      document.title = 'Staff portal | TripnTravel';
    };
  }, [verifiedStaff, staffId, db, watch, signalCall, updateCall, closeCall, hangUp]);

  useEffect(() => {
    if (!verifiedStaff && authView === 'signin' && window.matchMedia('(hover: hover)').matches) {
      signInFormRef.current?.querySelector('input')?.focus();
    }
  }, [verifiedStaff, authView]);

  const handleSignOut = async () => {
    if (callRef.current) hangUp();
    // An unfinished receipt holds a customer's name and phone; the next person to sign in must not see it.
    try {
      sessionStorage.removeItem(DRAFT_KEY);
      sessionStorage.removeItem(POS_PICK_KEY);
      sessionStorage.removeItem(ACTIVE_KEY);
    } catch {
      // Storage can be blocked, and then there is nothing to remove.
    }
    const s = sessionRef.current;
    if (s) {
      await request('/auth/v1/logout?scope=local', { method: 'POST', token: s.token }).catch(
        () => {},
      );
    }
    keepStaffSession(null);
    sessionRef.current = null;
    setSession(null);
    setVerifiedStaff(false);
    setPerson(NOBODY);
    setOpenedRef(null);
    setAlertToast(null);
    setAuthView('signin');
  };

  const [timedOut, setTimedOut] = useState(false);
  const [accessEnded, setAccessEnded] = useState(false);
  const signOutRef = useRef(handleSignOut);
  useEffect(() => {
    signOutRef.current = handleSignOut;
  });
  // The owner can change or remove this person's access while the page is open: the page follows, so no customer
  // details stay on the screen of someone who has left.
  useEffect(() => {
    if (!verifiedStaff || !staffId) return;
    let live = true;
    const check = async () => {
      const [mine] = await db<Array<{ is_admin?: boolean; is_owner?: boolean; position?: string | null }>>(
        `profiles?select=is_admin,is_owner,position&id=eq.${staffId}`,
      );
      if (!live) return;
      if (mine?.is_admin === true) {
        const now: StaffPerson = { isAdmin: true, isOwner: mine.is_owner === true, position: mine.position ?? null };
        // The same object while nothing changed, so the open tab is not read again every 30 seconds.
        setPerson((was) => (was.isAdmin && was.isOwner === now.isOwner && was.position === now.position ? was : now));
        return;
      }
      setAccessEnded(true);
      await signOutRef.current();
    };
    const tick = () => void check().catch(() => {});
    tick();
    const id = setInterval(tick, 30000);
    return () => {
      live = false;
      clearInterval(id);
    };
  }, [db, staffId, verifiedStaff]);
  const inVoice = voice.joined;
  useEffect(() => {
    if (!verifiedStaff) return;
    let last = Number(sessionStorage.getItem(ACTIVE_KEY)) || Date.now();
    let written = 0;
    const save = () => {
      written = last;
      sessionStorage.setItem(ACTIVE_KEY, String(last));
    };
    const check = () => {
      // Someone on a call or in the voice room is still working, even without clicks.
      if (callRef.current || inVoice) {
        last = Date.now();
        save();
        return false;
      }
      if (Date.now() - last < IDLE_MS) return false;
      setTimedOut(true);
      void signOutRef.current();
      return true;
    };
    if (check()) return;
    setTimedOut(false);
    save();
    const touch = () => {
      // A laptop waking up after hours must not count its first click as activity.
      if (check()) return;
      last = Date.now();
      if (last - written > 5000) save();
    };
    const events = ['pointerdown', 'keydown', 'wheel', 'touchstart'];
    events.forEach((e) => window.addEventListener(e, touch, { passive: true }));
    const id = setInterval(check, 15000);
    return () => {
      events.forEach((e) => window.removeEventListener(e, touch));
      clearInterval(id);
    };
  }, [verifiedStaff, inVoice]);

  const renderFilterBar = (
    currentFilter: string,
    setFilter: (s: string) => void,
    statuses: readonly string[],
    rows: Array<{ status: string }>,
  ) => (
    <div className="chips" role="group" aria-label="Show">
      {['all', ...statuses].map((s) => {
        const count = s === 'all' ? rows.length : rows.filter((r) => r.status === s).length;
        return (
          <button
            key={s}
            type="button"
            className="chip"
            aria-pressed={currentFilter === s}
            onClick={() => setFilter(s)}
          >
            {capital(words(s))} {count}
          </button>
        );
      })}
    </div>
  );

  const searchRequests = useCallback(
    (term: string) =>
      db<QuoteRequestRow[]>(
        `quote_requests?select=*&${findFilter(term, ['ref', 'name', 'email', 'phone', 'company', 'details'])}&order=created_at.desc&limit=50`,
      ),
    [db],
  );
  const searchBookings = useCallback(
    async (term: string) => {
      const rows = await db<StaffBookingRow[]>(
        `bookings?select=*&${findFilter(term, ['ref', 'lead_name', 'phone', 'product_title'])}&order=created_at.desc&limit=50`,
      );
      return { rows, offers: await offersFor(rows.map((r) => r.id)) };
    },
    [db, offersFor],
  );
  const foundRequests = useFindRows(requestSearch, searchRequests, requestsRows);
  const foundBookings = useFindRows(bookingSearch, searchBookings, bookingRows);

  const searchTerm = requestSearch.trim().toLowerCase();
  const visibleRequests = withFound(requestsRows, foundRequests ?? undefined).filter(
    (r) =>
      (requestFilter === 'all' || r.status === requestFilter) &&
      (!searchTerm ||
        foundRequests?.some((f) => f.id === r.id) ||
        [r.ref, r.name, r.email, r.phone, r.company, r.service, r.details]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(searchTerm)),
  );
  const bookingTerm = bookingSearch.trim().toLowerCase();
  const visibleBookings = withFound(bookingRows, foundBookings?.rows).filter(
    (b) =>
      (bookingFilter === 'all' || b.status === bookingFilter) &&
      (!bookingTerm ||
        foundBookings?.rows.some((f) => f.id === b.id) ||
        [b.ref, b.lead_name, b.phone, b.product_title].filter(Boolean).join(' ').toLowerCase().includes(bookingTerm)),
  );
  // Tasks go to people who work here now, also to someone who has not been online yet.
  const staffEmails = useMemo(
    () =>
      session
        ? [...new Set([session.email, ...chat.people.filter((p) => !p.gone).map((p) => p.email)])]
        : [],
    [session, chat.people],
  );
  const today = todayIso();

  return (
    <section className="sec">
      {confirmDialog}
      <div className="wrap">
        <h1>Staff portal</h1>

        <div id="portal" className="stack">
          {!verifiedStaff || !session ? (
            authView === 'signin' ? (
              <form
                ref={signInFormRef}
                className="box narrow"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (busy) return;
                  setBusy(true);
                  const data = new FormData(e.currentTarget);
                  void run(async () => {
                    const authData = await request<AuthTokenResponse>(
                      '/auth/v1/token?grant_type=password',
                      {
                        method: 'POST',
                        body: { email: data.get('email'), password: data.get('password') },
                      },
                    );
                    offerToSavePassword(String(data.get('email') || ''), String(data.get('password') || ''));
                    sessionStorage.removeItem(ACTIVE_KEY);
                    setAccessEnded(false);
                    const nextSession = keepStaffSession(authData);
                    if (nextSession) await verifyAndBoot(nextSession);
                  }).finally(() => setBusy(false));
                }}
              >
                <h3>Staff sign in</h3>
                <p className="note" role="status">
                  {accessEnded ? 'Your staff access has ended. Ask the owner if this is a mistake.' : timedOut ? 'You were signed out after 30 minutes without use.' : 'For TripnTravel staff only.'}
                </p>
                <label>
                  Staff email
                  <input name="email" type="email" required autoComplete="username" />
                </label>
                <RevealablePassword
                  label="Password"
                  name="password"
                  required
                  autoComplete="current-password"
                />
                <button className="btn" type="submit" disabled={busy}>
                  {busy ? 'Please wait…' : 'Sign in'}
                </button>
                <button
                  type="button"
                  className="textlink"
                  onClick={() => {
                    setMessage('');
                    setAuthView('forgot');
                  }}
                >
                  Forgot password?
                </button>
                <p className="note">
                  Are you a customer? <Link href="/account/">Go to My account</Link>
                </p>
              </form>
            ) : authView === 'forgot' ? (
              <form
                className="box narrow"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (busy) return;
                  setBusy(true);
                  const data = new FormData(e.currentTarget);
                  void run(async () => {
                    try {
                      await request(
                        `/auth/v1/recover?redirect_to=${encodeURIComponent(
                          `${window.location.origin}/account/`,
                        )}`,
                        { method: 'POST', body: { email: data.get('email') } },
                      );
                    } catch (err) {
                      const sErr = err as SupabaseError;
                      if (sErr.status === 429) {
                        throw new Error('Too many emails. Please wait a while and try again.');
                      }
                      throw err;
                    }
                    setAuthView('forgot_sent');
                  }).finally(() => setBusy(false));
                }}
              >
                <h3>Reset your password</h3>
                <label>
                  Staff email
                  <input name="email" type="email" required autoComplete="username" />
                </label>
                <button className="btn" type="submit" disabled={busy}>
                  {busy ? 'Please wait…' : 'Email me a reset link'}
                </button>
                <button
                  type="button"
                  className="textlink"
                  onClick={() => {
                    setMessage('');
                    setAuthView('signin');
                  }}
                >
                  Back to sign in
                </button>
              </form>
            ) : (
              <div className="box narrow" role="status">
                <h3>Check your email</h3>
                <p>
                  If that address has an account, a reset link is on its way. After choosing a new
                  password, come back here to sign in.
                </p>
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setMessage('');
                    setAuthView('signin');
                  }}
                >
                  Back to sign in
                </button>
              </div>
            )
          ) : (
            <>
              <div className="portal-bar">
                <nav aria-label="Portal">
                  {TAB_NAMES.filter((name) => mayOpen(person, name)).map((name) => {
                    const badgeCount =
                      name === 'requests'
                        ? waiting.requests
                        : name === 'bookings'
                          ? waiting.bookings
                          : name === 'chat'
                            ? chat.unread
                            : 0;
                    return (
                      <button
                        key={name}
                        type="button"
                        className="portal-tab"
                        data-tab={name}
                        data-count={badgeCount || undefined}
                        aria-current={tab === name ? 'page' : undefined}
                        onClick={() => {
                          setTab(name);
                          setOpenedRef(null);
                        }}
                      >
                        {name === 'pos' ? 'Receipts' : name === 'packages' && !can(person, 'packages') ? 'Reviews' : capital(name)}
                      </button>
                    );
                  })}
                </nav>

                {notifPerm === 'default' ? (
                  <button
                    type="button"
                    className="chip"
                    onClick={async () => {
                      const perm = await Notification.requestPermission();
                      setNotifPerm(perm);
                    }}
                  >
                    Turn on alerts
                  </button>
                ) : null}

                <div className="portal-user">
                  <span className="portal-avatar" aria-hidden="true">
                    {(session.email || '?').charAt(0).toUpperCase()}
                  </span>
                  <span className="portal-email" title={session.email}>
                    {session.email}
                  </span>
                  <button type="button" className="portal-signout" onClick={() => void run(handleSignOut)}>
                    Sign out
                  </button>
                </div>
              </div>

              <div className="stack">
                {tab === 'today' && !isOwner && !hasRole(person.position) ? (
                  <p className="note" role="status">
                    You have no role yet, so you see only tasks and chat. Ask the owner to choose your role in Staff accounts.
                  </p>
                ) : null}
                {tab === 'today' && (
                  <TodayPanel
                    tools={tools}
                    email={session.email}
                    changed={`${waiting.requests}-${waiting.bookings}`}
                    onOpen={({ tab: target, filter }) => {
                      // Show the whole list, not an earlier search.
                      if (target === 'requests') {
                        setRequestFilter(filter || 'all');
                        setRequestSearch('');
                      } else if (target === 'bookings') {
                        setBookingFilter(filter || 'all');
                        setBookingSearch('');
                      }
                      setOpenedRef(null);
                      setTab(target);
                    }}
                  />
                )}

                {tab === 'requests' && (
                  <>
                    {renderFilterBar(
                      requestFilter,
                      setRequestFilter,
                      REQUEST_STATUSES,
                      requestsRows,
                    )}
                    <div className="portal-search">
                      <input
                        type="search"
                        aria-label="Search requests"
                        placeholder="Search by reference, name, phone or email"
                        value={requestSearch}
                        onChange={(e) => setRequestSearch(e.target.value)}
                      />
                      <span className="note" role="status">
                        {searchTerm
                          ? `${visibleRequests.length} found`
                          : `${visibleRequests.length} of ${requestsRows.length}${requestsRows.length === requestLimit ? ' newest' : ''}`}
                      </span>
                    </div>
                    {visibleRequests.length ? (
                      visibleRequests.map((r) => (
                        <RequestCard key={r.id} row={r} tools={tools} />
                      ))
                    ) : (
                      <p className="empty">
                        {requestsRows.length
                          ? 'No requests match. Clear the search or pick another status.'
                          : 'No requests yet.'}
                      </p>
                    )}
                    {requestsRows.length === requestLimit && !searchTerm ? (
                      <button type="button" className="btn ghost" onClick={() => setRequestLimit((n) => n + PAGE)}>
                        Load older requests
                      </button>
                    ) : null}
                  </>
                )}

                {tab === 'bookings' && (
                  <>
                    <div className="summary">
                      {(
                        [
                          ['Confirmed', 'confirmed'],
                          ['Receipts to check', 'payment_review'],
                          ['Awaiting payment', 'pending_payment'],
                        ] as const
                      ).map(([label, st]) => {
                        const total = bookingRows
                          .filter((r) => r.status === st)
                          .reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
                        return (
                          <div key={st}>
                            <b>PKR {total.toLocaleString('en-PK')}</b>
                            <span>{label}</span>
                          </div>
                        );
                      })}
                    </div>

                    <PaymentDetailsPanel tools={tools} />
                    {isOwner ? <BusinessPhonePanel tools={tools} /> : can(person, 'bookings') ? <OwnerNote tools={tools} /> : null}

                    {renderFilterBar(
                      bookingFilter,
                      setBookingFilter,
                      BOOKING_STATUSES,
                      bookingRows,
                    )}
                    <div className="portal-search">
                      <input
                        type="search"
                        aria-label="Search bookings"
                        placeholder="Search by reference, name, phone or trip"
                        value={bookingSearch}
                        onChange={(e) => setBookingSearch(e.target.value)}
                      />
                      <span className="note" role="status">
                        {bookingTerm
                          ? `${visibleBookings.length} found`
                          : `${visibleBookings.length} of ${bookingRows.length}${bookingRows.length === bookingLimit ? ' newest' : ''}`}
                      </span>
                    </div>

                    {!offersReady ? (
                      <p className="note">
                        Prices and e-tickets could not be loaded. Refresh the page. If this stays, tell the
                        person who looks after the website.
                      </p>
                    ) : null}

                    {visibleBookings.length ? (
                      visibleBookings.map((b) => (
                        <StaffBookingCard
                          key={b.id}
                          booking={b}
                          offer={
                            bookingOffers.find((o) => o.booking_id === b.id) ||
                            foundBookings?.offers.find((o) => o.booking_id === b.id) ||
                            null
                          }
                          offersReady={offersReady}
                          lastInstructions={lastInstructions}
                          tools={tools}
                          onMakeReceipt={makeReceipt}
                        />
                      ))
                    ) : (
                      <p className="empty">
                        {bookingRows.length
                          ? 'No bookings with this status.'
                          : 'No bookings yet. Requests from signed-in customers appear here.'}
                      </p>
                    )}
                    {bookingRows.length === bookingLimit && !bookingTerm ? (
                      <button type="button" className="btn ghost" onClick={() => setBookingLimit((n) => n + PAGE)}>
                        Load older bookings
                      </button>
                    ) : null}
                  </>
                )}

                {tab === 'pos' && <PosPanel tools={tools} />}

                {tab === 'packages' && (
                  <>
                    {can(person, 'coupons') ? <CouponPanel tools={tools} /> : null}
                    {can(person, 'packages') ? <PosterAgentPanel tools={tools} /> : null}
                    {can(person, 'reviews') ? <ReviewsPanel tools={tools} /> : null}
                    {can(person, 'packages') ? <PortalPackages rows={packageRows} loaded={packagesLoaded} tools={tools} /> : null}
                  </>
                )}

                {tab === 'tasks' && (
                  <>
                    <form
                      className="box task-add"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const formEl = e.currentTarget;
                        const data = new FormData(formEl);
                        void run(async () => {
                          await change('staff_tasks', 'POST', {
                            title: String(data.get('title') || '').trim(),
                            priority: data.get('priority'),
                            assignee: data.get('assignee'),
                            due: data.get('due'),
                            created_by: session.email,
                          });
                          formEl.reset();
                          await redraw();
                        });
                      }}
                    >
                      <label>
                        New task
                        <input
                          name="title"
                          required
                          maxLength={200}
                          placeholder="What needs doing?"
                        />
                      </label>
                      <label>
                        Priority
                        <select name="priority" defaultValue="normal">
                          {PRIORITIES.map((p) => (
                            <option key={p} value={p}>
                              {p}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Assigned to
                        <select name="assignee" defaultValue="">
                          <option value="">No one</option>
                          {staffEmails.map((em) => (
                            <option key={em} value={em}>
                              {em.split('@')[0]}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Due date
                        <DateField name="due" placeholder="No date" />
                      </label>
                      <button className="btn" type="submit">
                        + Add task
                      </button>
                    </form>

                    {openedRef && seesBookings && openedWorkData?.ref === openedRef ? (
                      <section ref={openedSectionRef} className="stack opened-work">
                        <div className="toolbar">
                          <b>Working on {openedRef}</b>
                          <button
                            type="button"
                            className="btn ghost"
                            onClick={() => setOpenedRef(null)}
                          >
                            Close
                          </button>
                        </div>
                        {openedWorkData.booking ? (
                          <StaffBookingCard
                            key={openedWorkData.booking.id}
                            booking={openedWorkData.booking}
                            offer={openedWorkData.offer || null}
                            offersReady={openedWorkData.offersReady}
                            lastInstructions={openedWorkData.lastInstructions}
                            tools={tools}
                            onMakeReceipt={makeReceipt}
                          />
                        ) : openedWorkData.enquiry ? (
                          <RequestCard key={openedWorkData.enquiry.id} row={openedWorkData.enquiry} tools={tools} />
                        ) : (
                          <p className="empty">No booking or request has this reference.</p>
                        )}
                      </section>
                    ) : null}

                    <div className="board">
                      {TASK_COLUMNS.map(([colId, colLabel]) => {
                        const mine = taskRows.filter((t) => t.status === colId);
                        return (
                          <section key={colId} className={`column ${colId}`}>
                            <h3>
                              {colLabel} ({mine.length}
                              {colId === 'done' && mine.length === doneLimit ? '+' : ''})
                            </h3>
                            {mine.length ? (
                              mine.map((t) => {
                                const late = Boolean(
                                  t.due && t.due < today && t.status !== 'done',
                                );
                                const refMatch = /TT-[A-Z0-9]{6}/.exec(
                                  `${t.ref || ''} ${t.title}`.toUpperCase(),
                                )?.[0];
                                return (
                                  <article key={t.id} className="task">
                                    <b>{t.title}</b>
                                    <div className="task-meta">
                                      {t.priority && t.priority !== 'normal' ? (
                                        <span
                                          className={`badge ${
                                            t.priority === 'high' ? 'high' : 'off'
                                          }`}
                                        >
                                          {capital(t.priority)}
                                        </span>
                                      ) : null}
                                      {t.assignee ? (
                                        <span>{t.assignee.split('@')[0]}</span>
                                      ) : null}
                                      {t.due ? (
                                        <span className={late ? 'late' : undefined}>
                                          {late ? 'Overdue ' : 'Due '}
                                          {t.due}
                                        </span>
                                      ) : null}
                                    </div>
                                    <div className="row">
                                      {refMatch && seesBookings ? (
                                        <button
                                          type="button"
                                          className="chip"
                                          onClick={() => setOpenedRef(refMatch)}
                                        >
                                          Do it
                                        </button>
                                      ) : null}
                                      {TASK_COLUMNS.filter(([id]) => id !== t.status).map(
                                        ([nextId, nextLabel]) => (
                                          <button
                                            key={nextId}
                                            type="button"
                                            className="chip"
                                            onClick={() =>
                                              void run(async () => {
                                                if (
                                                  nextId === 'done' &&
                                                  t.title.startsWith('Send price: ') &&
                                                  t.ref &&
                                                  /^TT-[A-Z0-9]{6}$/.test(t.ref)
                                                ) {
                                                  const [booking] = await db<
                                                    Array<{ id: string; status: string }>
                                                  >(`bookings?select=id,status&ref=eq.${t.ref}`);
                                                  const offers =
                                                    booking?.status === 'quote_requested'
                                                      ? await db<
                                                          Array<{ options: unknown[] | null }>
                                                        >(
                                                          `booking_offers?select=options&booking_id=eq.${booking.id}`,
                                                        ).catch(() => [])
                                                      : null;
                                                  if (
                                                    offers &&
                                                    !offers[0]?.options?.length &&
                                                    !(await confirm(
                                                      'No price has been sent for this booking, so it stays on the Bookings badge. Mark the task done anyway?',
                                                      { confirmLabel: 'Mark done', danger: false },
                                                    ))
                                                  ) {
                                                    return;
                                                  }
                                                }
                                                await change(
                                                  `staff_tasks?id=eq.${t.id}`,
                                                  'PATCH',
                                                  { status: nextId },
                                                );
                                                showSaved(`Task moved to ${nextLabel}`);
                                                if (
                                                  nextId === 'done' &&
                                                  openedRef &&
                                                  t.title.includes(openedRef)
                                                ) {
                                                  setOpenedRef(null);
                                                }
                                                await redraw();
                                              })
                                            }
                                          >
                                            → {nextLabel}
                                          </button>
                                        ),
                                      )}
                                      <button
                                        type="button"
                                        className="icon-btn delete small"
                                        title="Delete"
                                        aria-label="Delete task"
                                        onClick={async () => {
                                          if (!(await confirm('Delete this task?'))) return;
                                          void run(async () => {
                                            await change(`staff_tasks?id=eq.${t.id}`, 'DELETE');
                                            await redraw();
                                          });
                                        }}
                                      >
                                        <ActionIcon name="delete" />
                                      </button>
                                    </div>
                                  </article>
                                );
                              })
                            ) : (
                              <p className="empty">Nothing here.</p>
                            )}
                            {colId === 'done' && mine.length === doneLimit ? (
                              <button
                                type="button"
                                className="btn ghost"
                                onClick={() => setDoneLimit((n) => n + DONE_PAGE)}
                              >
                                Show older finished tasks
                              </button>
                            ) : null}
                          </section>
                        );
                      })}
                    </div>
                  </>
                )}

                {tab === 'chat' && (
                  <PortalChat
                    db={db}
                    getToken={getToken}
                    run={run}
                    me={session.email}
                    onStartCall={startCall}
                    onOpenRef={openRefFromChat}
                    voice={{ ...voice, join: joinVoice }}
                    chat={chat}
                  />
                )}

                {tab === 'profile' && isOwner ? <StaffAccountsPanel tools={tools} /> : null}
                {tab === 'profile' && isOwner ? <ExportPanel tools={tools} /> : null}

                {tab === 'profile' && profileData && (
                  <form
                    className="box profile-card"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const v = new FormData(e.currentTarget);
                      void run(async () => {
                        await db('rpc/update_my_profile', {
                          method: 'POST',
                          body: {
                            p_full_name: v.get('full_name'),
                            p_phone: v.get('phone'),
                          },
                        });
                        const rawDetails = Object.fromEntries(
                          Array.from(v.entries()).map(([k, val]) => [k, String(val)]),
                        );
                        await db('rpc/update_my_profile_details', {
                          method: 'POST',
                          body: { p_details: detailsFrom(rawDetails) },
                        });
                        showSaved('Profile saved');
                        await redraw();
                      });
                    }}
                  >
                    <h3>My profile</h3>
                    <AvatarPicker
                      userId={session.id}
                      name={profileData.full_name}
                      email={session.email}
                      extra={[
                        profileData.position || 'No position set',
                        memberSince(profileData.created_at),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                      getToken={getToken}
                    />
                    <div className="two">
                      <label>
                        Full name
                        <input
                          name="full_name"
                          maxLength={100}
                          autoComplete="name"
                          defaultValue={profileData.full_name || ''}
                        />
                      </label>
                      <label>
                        Mobile / WhatsApp
                        <input
                          name="phone"
                          type="tel"
                          maxLength={30}
                          autoComplete="tel"
                          placeholder="03xx xxxxxxx"
                          defaultValue={profileData.phone || ''}
                        />
                      </label>
                    </div>
                    <ProfileDetailsFields details={profileData.details} staff />
                    <button className="btn" type="submit">
                      Save profile
                    </button>
                  </form>
                )}
              </div>
            </>
          )}
        </div>

        <p id="message" className="error" role="alert">
          {message}
        </p>
      </div>

      {savedToast ? (
        <div className="saved-toast" role="status">
          ✓ {savedToast}
        </div>
      ) : null}

      {alertToast ? (
        <button
          type="button"
          className="alert-toast"
          role="status"
          onClick={() => {
            const target = alertToast.tab;
            setAlertToast(null);
            setTab(target);
          }}
        >
          {alertToast.text} · View
        </button>
      ) : null}

      {tab !== 'chat' && verifiedStaff && session ? (
        <ChatDock
          db={db}
          getToken={getToken}
          run={run}
          me={session.email}
          onStartCall={startCall}
          onOpenRef={openRefFromChat}
          voice={{ ...voice, join: joinVoice }}
          chat={chat}
          onOpenFull={() => setTab('chat')}
        />
      ) : null}
      <VoiceAudio voice={voice} />
      <VoicePill voice={voice} onOpen={() => setTab('chat')} />

      {callState ? (
        <CallPanel
          call={{
            title: callState.title,
            name: callState.name || 'Colleague',
            video: callState.video,
            status: callState.status,
            accepted: callState.accepted,
            muted: callState.muted,
            deafened: Boolean(callState.deafened),
            camOff: callState.camOff,
            sharing: Boolean(callState.sharing),
            minimized: Boolean(callState.minimized),
            connectedAt: callState.connectedAt,
            stream: callState.stream,
            remote: callState.remote,
          }}
          remoteVideoRef={remoteVideoRef}
          localVideoRef={localVideoRef}
          onMute={toggleMute}
          onDeafen={toggleDeafen}
          onCamera={toggleCamera}
          onShare={() => void run(toggleScreenShare)}
          onMinimize={(minimized) =>
            setCallState((prev) => (prev ? { ...prev, minimized } : prev))
          }
          onHangUp={hangUp}
          onAccept={() => void run(acceptIncomingCall)}
        />
      ) : null}
    </section>
  );
}
