'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  getStaffSession,
  keepStaffSession,
  type AuthTokenResponse,
  type StaffSession,
} from '@/lib/auth';
import type { PackageRecord } from '@/lib/packages';
import { BOOKING_STATUSES, can, hasRole, REQUEST_STATUSES, type Right, type StaffPerson } from '@/lib/staff-roles';
import {
  plainError,
  request,
  type RequestOptions,
  type SupabaseError,
} from '@/lib/supabase';
import { PortalChat } from './PortalChat';
import { useChatOverview } from './useChatOverview';
import { CallPanel } from './CallPanel';
import { ChatDock } from './ChatDock';
import { VoiceAudio, VoicePill } from './VoiceRoom';
import { pricedBookings } from './pricedBookings';
import { useVoiceRoom } from './useVoiceRoom';
import { useStaffCalls } from './useStaffCalls';
import { capital } from './labels';
import { FilterBar, ListSearch } from './ListTools';
import { ProfileForm, type StaffProfile } from './ProfileForm';
import { RequestCard } from './RequestCard';
import { StaffSignIn } from './StaffSignIn';
import { TaskBoard, type OpenedWork } from './TaskBoard';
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
import { StaffBookingCard } from './StaffBookingCard';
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
/** What the server says about the person who is signed in. */
interface OwnAccess {
  is_admin?: boolean;
  is_owner?: boolean;
  position?: string | null;
  role_rights?: Right[];
}
const staffPerson = (p: OwnAccess): StaffPerson => ({
  isAdmin: true,
  isOwner: p.is_owner === true,
  position: p.position ?? null,
  roleRights: p.role_rights ?? null,
});
const TAB_KEY = 'tt-staff-tab';
// Staff are signed out after this long without touching the portal. The time is stored, so a refresh does not reset it.
const ACTIVE_KEY = 'tt-staff-active';
const IDLE_MS = 30 * 60 * 1000;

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

const PAGE = 200; // requests and bookings loaded at a time
const DONE_PAGE = 30; // finished tasks loaded at a time

export function StaffPortal() {
  const [confirm, confirmDialog] = useConfirm();
  const [session, setSession] = useState<StaffSession | null>(null);
  const [verifiedStaff, setVerifiedStaff] = useState(false);
  /** Who is signed in and what their role is. Read at sign-in and again every 30 seconds. */
  const [person, setPerson] = useState<StaffPerson>(NOBODY);
  const isOwner = person.isOwner;
  const [chosenTab, setTab] = useState<TabName>('today');
  // A tab the role does not open, or no longer opens, shows Today instead.
  const tab = mayOpen(person, chosenTab) ? chosenTab : 'today';
  const [message, setMessage] = useState('');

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
  const [openedWorkData, setOpenedWorkData] = useState<OpenedWork | null>(null);

  const [profileData, setProfileData] = useState<StaffProfile | null>(null);

  const sessionRef = useRef<StaffSession | null>(null);
  useEffect(() => {
    sessionRef.current = session;
  });
  const renewingRef = useRef<Promise<AuthTokenResponse> | null>(null);
  const knownAlertsRef = useRef<Set<string> | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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

  // Calls and the background watchers follow the person, not the session: a sign-in renewed in the background must not
  // end a call.
  const staffId = verifiedStaff ? session?.id : undefined;
  const {
    call,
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
  } = useStaffCalls({ db, run, sessionRef, staffId, voice });
  const joinVoice = async () => {
    if (callRef.current) throw new Error('Finish your current call before joining the voice room.');
    await voice.join();
  };

  const verifyAndBoot = useCallback(
    async (s: StaffSession) => {
      sessionRef.current = s;
      const [profile] = await db<OwnAccess[]>(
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
      setPerson(staffPerson(profile));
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

  // Background watchers: alerts and presence.
  useEffect(() => {
    if (!staffId) return;
    knownAlertsRef.current = null;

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
    checkWatch();
    beat();

    const watchId = setInterval(checkWatch, 30000);
    const beatId = setInterval(beat, 30000);
    return () => {
      clearInterval(watchId);
      clearInterval(beatId);
      document.title = 'Staff portal | TripnTravel';
    };
  }, [staffId, db, watch]);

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
    if (!staffId) return;
    let live = true;
    const check = async () => {
      const [mine] = await db<OwnAccess[]>(
        `profiles?select=is_admin,is_owner,position&id=eq.${staffId}`,
      );
      if (!live) return;
      if (mine?.is_admin === true) {
        const now = staffPerson(mine);
        // The same object while nothing changed, so the open tab is not read again every 30 seconds.
        setPerson((was) => (JSON.stringify(was) === JSON.stringify(now) ? was : now));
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
  }, [db, staffId]);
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
  }, [callRef, verifiedStaff, inVoice]);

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

  return (
    <section className="sec">
      {confirmDialog}
      <div className="wrap">
        <h1>Staff portal</h1>

        <div id="portal" className="stack">
          {!verifiedStaff || !session ? (
            <StaffSignIn
              note={
                accessEnded
                  ? 'Your staff access has ended. Ask the owner if this is a mistake.'
                  : timedOut
                    ? 'You were signed out after 30 minutes without use.'
                    : 'For TripnTravel staff only.'
              }
              run={run}
              clearMessage={() => setMessage('')}
              onSignedIn={async (authData) => {
                sessionStorage.removeItem(ACTIVE_KEY);
                setAccessEnded(false);
                const nextSession = keepStaffSession(authData);
                if (nextSession) await verifyAndBoot(nextSession);
              }}
            />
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
                {tab === 'today' && !isOwner && !hasRole(person) ? (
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
                    <FilterBar
                      value={requestFilter}
                      onChange={setRequestFilter}
                      statuses={REQUEST_STATUSES}
                      rows={requestsRows}
                    />
                    <ListSearch
                      label="Search requests"
                      placeholder="Search by reference, name, phone or email"
                      value={requestSearch}
                      onChange={setRequestSearch}
                      shown={visibleRequests.length}
                      loaded={requestsRows.length}
                      more={requestsRows.length === requestLimit}
                    />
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

                    <FilterBar
                      value={bookingFilter}
                      onChange={setBookingFilter}
                      statuses={BOOKING_STATUSES}
                      rows={bookingRows}
                    />
                    <ListSearch
                      label="Search bookings"
                      placeholder="Search by reference, name, phone or trip"
                      value={bookingSearch}
                      onChange={setBookingSearch}
                      shown={visibleBookings.length}
                      loaded={bookingRows.length}
                      more={bookingRows.length === bookingLimit}
                    />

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
                  <TaskBoard
                    rows={taskRows}
                    tools={tools}
                    confirm={confirm}
                    me={session.email}
                    staffEmails={staffEmails}
                    openedRef={openedRef}
                    opened={openedWorkData}
                    onOpenRef={setOpenedRef}
                    onMakeReceipt={makeReceipt}
                    doneLimit={doneLimit}
                    onShowOlder={() => setDoneLimit((n) => n + DONE_PAGE)}
                  />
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
                  <ProfileForm profile={profileData} userId={session.id} email={session.email} tools={tools} />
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

      {call ? (
        <CallPanel
          call={{
            title: call.title,
            name: call.name || 'Colleague',
            video: call.video,
            status: call.status,
            accepted: call.accepted,
            muted: call.muted,
            deafened: Boolean(call.deafened),
            camOff: call.camOff,
            sharing: Boolean(call.sharing),
            minimized: Boolean(call.minimized),
            connectedAt: call.connectedAt,
            stream: call.stream,
            remote: call.remote,
          }}
          remoteVideoRef={remoteVideoRef}
          localVideoRef={localVideoRef}
          onMute={toggleMute}
          onDeafen={toggleDeafen}
          onCamera={toggleCamera}
          onShare={() => void run(toggleScreenShare)}
          onMinimize={setMinimized}
          onHangUp={hangUp}
          onAccept={() => void run(acceptIncomingCall)}
        />
      ) : null}
    </section>
  );
}
