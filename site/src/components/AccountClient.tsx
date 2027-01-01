'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useConfirm } from './useConfirm';
import { useRevealOnChange } from './useReveal';
import {
  asCustomer,
  forgetDrafts,
  getCustomerSession,
  keepCustomerSession,
  keepStaffSession,
  offerToSavePassword,
  rememberCustomerName,
  signOutCustomer,
  type AuthTokenResponse,
} from '@/lib/auth';
import { removeAllCustomerFiles } from '@/lib/files';
import { flagField } from '@/lib/form';
import { IS_LOCAL_MODE, todayIso } from '@/lib/site';
import {
  detailsFrom,
  memberSince,
  plainError,
  request,
  type ProfileDetails,
  type SupabaseError,
} from '@/lib/supabase';
import { AvatarPicker } from './AvatarPicker';
import { EmailStatusCard } from './EmailStatusCard';
import {
  CustomerBookingCard,
  type BookingOffer,
  type CustomerBooking,
} from './CustomerBookingCard';
import { ProfileDetailsFields } from './ProfileDetailsFields';
import { RevealablePassword } from './RevealablePassword';

type ViewMode =
  | 'loading'
  | 'signin'
  | 'signup'
  | 'forgot'
  | 'check_email_signup'
  | 'check_email_forgot'
  | 'email_confirmed'
  | 'link_failed'
  | 'new_password'
  | 'home';

interface CustomerUser {
  id: string;
  email: string;
  user_metadata?: { full_name?: string; phone?: string };
}

interface CustomerProfile {
  full_name?: string;
  phone?: string;
  details?: ProfileDetails;
  created_at?: string;
}

// An error that belongs to one field, so it is shown right under it.
class FieldError extends Error {
  constructor(
    public field: string,
    message: string,
  ) {
    super(message);
  }
}

const checkPhone = (phone: string) => {
  if (phone.replace(/\D/g, '').length < 10) {
    throw new FieldError('phone', 'Enter a mobile number with at least 10 digits.');
  }
};

export function AccountClient() {
  const [confirm, confirmDialog] = useConfirm();
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawNext = searchParams.get('next') || '';
  const safeNext = /^\/(?!\/)[\w\-/]*(\?[\w\-=&%.+*]*)?$/.test(rawNext) ? rawNext : '';

  const [view, setView] = useState<ViewMode>('loading');
  const [message, setMessage] = useState('');
  const messageRef = useRef<HTMLParagraphElement>(null);
  useRevealOnChange(messageRef, message);
  const [success, setSuccess] = useState('');
  const successRef = useRef<HTMLParagraphElement>(null);
  useRevealOnChange(successRef, success);
  const [busy, setBusy] = useState(false);
  const [signupEmail, setSignupEmail] = useState('');

  // Home dashboard state
  const [sessionEmail, setSessionEmail] = useState('');
  const [bookingsLoading, setBookingsLoading] = useState(true);
  const [bookingsError, setBookingsError] = useState('');
  const [bookings, setBookings] = useState<CustomerBooking[]>([]);
  const [offers, setOffers] = useState<BookingOffer[]>([]);

  const [profileLoading, setProfileLoading] = useState(true);
  const [profileError, setProfileError] = useState('');
  const [profileUser, setProfileUser] = useState<CustomerUser | null>(null);
  const [profileData, setProfileData] = useState<CustomerProfile | null>(null);
  const [profileSavedMsg, setProfileSavedMsg] = useState('');

  const formRef = useRef<HTMLFormElement>(null);

  const loadBookings = useCallback(async () => {
    setBookingsLoading(true);
    setBookingsError('');
    try {
      const user = await asCustomer<CustomerUser>('/auth/v1/user');
      const rows = await asCustomer<CustomerBooking[]>(
        `/rest/v1/bookings?select=id,ref,product_type,product_title,travel_date,travellers,amount,status,lead_name,phone,payment_method,${IS_LOCAL_MODE ? 'payment_ref,payment_problem,receipt_path,' : ''}details,created_at&order=created_at.desc&user_id=eq.${user.id}`,
      );
      const offerRows = rows.length
        ? await asCustomer<BookingOffer[]>('/rest/v1/booking_offers?select=*').catch((e) => {
            const err = e as SupabaseError;
            if (err.status === 401) throw e;
            return [] as BookingOffer[];
          })
        : [];
      setBookings(rows);
      setOffers(offerRows);
    } catch (e) {
      const err = e as SupabaseError;
      if (err.status === 401) {
        setView('signin');
        return;
      }
      setBookingsError('We could not load your bookings. Please refresh the page.');
    } finally {
      setBookingsLoading(false);
    }
  }, []);

  const loadHome = useCallback(async () => {
    const session = getCustomerSession();
    if (!session) {
      setView('signin');
      return;
    }
    setSessionEmail(session.email);
    // Nothing of whoever was signed in here before may show while this person's details load.
    setProfileLoading(true);
    setProfileData(null);
    setProfileSavedMsg('');
    setView('home');
    await loadBookings();

    if (!getCustomerSession()) return;
    setProfileError('');
    try {
      const user = await asCustomer<CustomerUser>('/auth/v1/user');
      const rows = await asCustomer<CustomerProfile[]>(
        `/rest/v1/profiles?select=full_name,phone,details,created_at&id=eq.${user.id}`,
      );
      const me: CustomerProfile = rows[0] ? { ...rows[0] } : {};
      const given = user.user_metadata || {};
      if (!me.full_name && !me.phone && (given.full_name || given.phone)) {
        me.full_name = String(given.full_name || '');
        me.phone = String(given.phone || '');
        await asCustomer('/rest/v1/rpc/update_my_profile', {
          method: 'POST',
          body: { p_full_name: me.full_name, p_phone: me.phone },
        });
      }
      rememberCustomerName(me.full_name);
      setProfileUser(user);
      setProfileData(me);
    } catch {
      setProfileError('We could not load your profile. Please refresh the page.');
    } finally {
      setProfileLoading(false);
    }
  }, [loadBookings]);

  // What an email link (password reset, email confirmation) asked for. It is read only once:
  // cleaning the address bar re-runs the effect below, which must not lose the result.
  const emailLink = useRef<Promise<{ view?: ViewMode }> | null>(null);
  // A reset link's token only allows choosing the new password. It is never stored as a sign-in.
  const recoveryToken = useRef('');
  const [invited, setInvited] = useState(false);

  useEffect(() => {
    let active = true;

    const readEmailLink = async (): Promise<{ view?: ViewMode }> => {
      const hash = new URLSearchParams(window.location.hash.slice(1));
      const accessToken = hash.get('access_token');
      setInvited(hash.get('type') === 'invite');
      if (accessToken || hash.get('error_description')) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
      if (hash.get('error_description')) return { view: 'link_failed' };
      if (!accessToken) return {};
      try {
        await request('/auth/v1/user', { token: accessToken });
      } catch {
        return { view: 'link_failed' };
      }
      if (hash.get('type') === 'recovery' || hash.get('type') === 'invite') {
        recoveryToken.current = accessToken;
        return { view: 'new_password' };
      }
      // Any other link only confirms something: the person still presses Sign in themselves.
      void request('/auth/v1/logout?scope=local', { method: 'POST', token: accessToken }).catch(() => {});
      return hash.get('type') === 'signup' ? { view: 'email_confirmed' } : {};
    };

    (async () => {
      emailLink.current ??= readEmailLink();
      const link = await emailLink.current;
      if (!active) return;

      if (link.view && !searchParams.has('register')) {
        setView(link.view);
        return;
      }
      if (getCustomerSession()) {
        await loadHome();
      } else if (searchParams.has('register')) {
        setView('signup');
      } else {
        setView('signin');
      }
    })();

    return () => {
      active = false;
    };
  }, [loadHome, searchParams]);

  useEffect(() => {
    if (
      (view === 'signin' || view === 'signup') &&
      window.matchMedia('(hover: hover)').matches
    ) {
      formRef.current?.querySelector('input')?.focus();
    }
  }, [view]);

  const switchView = (nextView: ViewMode) => {
    setMessage('');
    setSuccess('');
    setView(nextView);
  };

  const runFormAction = async (
    e: React.FormEvent<HTMLFormElement>,
    action: (v: FormData) => Promise<void>,
  ) => {
    e.preventDefault();
    const form = e.currentTarget;
    setMessage('');
    setSuccess('');
    setBusy(true);
    try {
      await action(new FormData(form));
    } catch (err) {
      if (err instanceof FieldError) {
        flagField(form.elements.namedItem(err.field) as Element, err.message);
      } else {
        setMessage(plainError(err));
      }
    } finally {
      setBusy(false);
    }
  };

  const entered = async (data: AuthTokenResponse) => {
    keepCustomerSession(data);
    if (safeNext) {
      window.location.assign(safeNext);
      return;
    }
    await loadHome();
  };

  const getFreshToken = useCallback(async () => {
    await asCustomer('/auth/v1/user');
    return getCustomerSession()?.token || '';
  }, []);

  const handleDeleteAccount = async () => {
    if (
      !(await confirm(
        'Delete your account, bookings and uploaded documents? This cannot be undone.',
        { confirmLabel: 'Delete account' },
      ))
    ) {
      return;
    }
    try {
      const user = await asCustomer<{ id: string }>('/auth/v1/user');
      const token = getCustomerSession()?.token || '';
      // Staff accounts cannot be deleted here, so stop before any files are removed.
      if (await asCustomer<boolean>('/rest/v1/rpc/is_admin', { method: 'POST', body: {} })) {
        setMessage('Staff accounts are removed by the site owner.');
        return;
      }
      // The same rule the database applies, checked first so no files are removed for nothing.
      const mine = await asCustomer<Array<{ status: string; travel_date: string | null }>>(
        `/rest/v1/bookings?select=status,travel_date&user_id=eq.${user.id}`,
      );
      const busyBooking = mine.some(
        (b) =>
          b.status === 'payment_review' ||
          (b.status === 'confirmed' && Boolean(b.travel_date) && String(b.travel_date) >= todayIso()),
      );
      if (busyBooking) {
        setMessage('You have a booking in progress, so the account cannot be deleted yet. Please message us.');
        return;
      }
      // On our own server the files are removed together with the account.
      if (!IS_LOCAL_MODE) await removeAllCustomerFiles(token, user.id);
      await asCustomer('/rest/v1/rpc/delete_my_account', { method: 'POST', body: {} });
      keepCustomerSession(null);
      forgetDrafts();
      setView('signin');
      setMessage('');
      setSuccess('Your account has been deleted.');
    } catch (e) {
      // The server also counts the days of a trip that has already started, and refunds still being worked on.
      const busy = /(booking|refund request) in progress/i.exec((e as SupabaseError).message || '')?.[1].toLowerCase();
      setMessage(
        busy
          ? `You have a ${busy} in progress, so the account cannot be deleted yet. Please message us.`
          : 'We could not delete the account. Please email us and we will do it.',
      );
    }
  };

  const hereUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/account/${safeNext ? `?next=${encodeURIComponent(safeNext)}` : ''}`
      : 'https://tripntravel.pk/account/';

  if (view === 'check_email_signup') {
    return (
      <EmailStatusCard
        icon="mail"
        eyebrow="One more step"
        title="Check your email"
        text={
          <>
            If <b>{signupEmail}</b> is new to us, we have sent a confirmation link to it.
          </>
        }
        steps={[
          'Open the email from TripnTravel. Look in Spam too.',
          'Press “Confirm email”.',
          'You come back here. Sign in, and you are ready to book.',
        ]}
      >
        <button type="button" className="btn" onClick={() => switchView('signin')}>
          Go to sign in
        </button>
      </EmailStatusCard>
    );
  }

  if (view === 'check_email_forgot') {
    return (
      <EmailStatusCard
        icon="mail"
        eyebrow="Password reset"
        title="Check your email"
        text="If that address has an account, a link to choose a new password is on its way. Look in Spam too."
      >
        <button type="button" className="btn" onClick={() => switchView('signin')}>
          Go to sign in
        </button>
      </EmailStatusCard>
    );
  }

  if (view === 'email_confirmed') {
    return (
      <EmailStatusCard
        icon="check"
        eyebrow="Welcome to TripnTravel"
        title="Your email is confirmed"
        text="Your account is ready. Your bookings, payments and e-tickets will all be in one place."
      >
        <button
          type="button"
          className="btn"
          onClick={() => switchView('signin')}
        >
          Sign in
        </button>
        <Link className="btn ghost" href="/packages/">
          See packages
        </Link>
      </EmailStatusCard>
    );
  }

  if (view === 'link_failed') {
    return (
      <EmailStatusCard
        icon="alert"
        eyebrow="Email link"
        title="That link did not work"
        text={
          invited
            ? 'This staff invite has expired or was already used. If you chose a password already, sign in to the staff portal. If not, ask the owner to send the invite again.'
            : 'It has expired or was already used. If you were confirming your email, try signing in: it may already be done. If not, create the account again and we will send a new link.'
        }
      >
        {invited ? (
          <Link className="btn" href="/admin/">
            Staff sign in
          </Link>
        ) : (
          <button type="button" className="btn" onClick={() => switchView('signin')}>
            Go to sign in
          </button>
        )}
        <button type="button" className="btn ghost" onClick={() => switchView('forgot')}>
          Reset my password
        </button>
      </EmailStatusCard>
    );
  }

  return (
    <section className="sec booking">
      {confirmDialog}
      <div className="wrap">
        <h1>My account</h1>

        <div id="account">
          {(view === 'signin' || view === 'signup') && (
            <div className="tabs-row">
              <button
                type="button"
                className={view === 'signin' ? 'btn' : 'btn ghost'}
                onClick={() => switchView('signin')}
              >
                Sign in
              </button>
              <button
                type="button"
                className={view === 'signup' ? 'btn' : 'btn ghost'}
                onClick={() => switchView('signup')}
              >
                Create account
              </button>
            </div>
          )}

          {view === 'signin' && (
            <form
              ref={formRef}
              className="panel-card narrow"
              onSubmit={(e) =>
                void runFormAction(e, async (v) => {
                  const data = await request<AuthTokenResponse>(
                    '/auth/v1/token?grant_type=password',
                    {
                      method: 'POST',
                      body: { email: v.get('email'), password: v.get('password') },
                    },
                  );
                  offerToSavePassword(String(v.get('email') || ''), String(v.get('password') || ''));
                  await entered(data);
                })
              }
            >
              <h2>Welcome back</h2>
              <label>
                Email
                <input name="email" type="email" required autoComplete="username" />
              </label>
              <RevealablePassword label="Password" name="password" required autoComplete="current-password" />
              <button type="button" className="textlink" onClick={() => switchView('forgot')}>
                Forgot password?
              </button>
              <p className="note">
                New customer?{' '}
                <button type="button" className="textlink" onClick={() => switchView('signup')}>
                  Register here
                </button>
              </p>
              <div className="actions">
                <button className="btn" type="submit" disabled={busy}>
                  {busy ? 'Please wait…' : 'Sign in'}
                </button>
              </div>
            </form>
          )}

          {view === 'signup' && (
            <form
              ref={formRef}
              className="panel-card narrow"
              onSubmit={(e) =>
                void runFormAction(e, async (v) => {
                  const phone = String(v.get('phone') || '');
                  const pw = String(v.get('password') || '');
                  const confirm = String(v.get('confirm') || '');
                  const email = String(v.get('email') || '');
                  const fullName = String(v.get('full_name') || '').trim();
                  checkPhone(phone);
                  if (pw !== confirm) throw new FieldError('confirm', 'The two passwords do not match.');
                  const data = await request<Partial<AuthTokenResponse>>(
                    `/auth/v1/signup?redirect_to=${encodeURIComponent(hereUrl)}`,
                    {
                      method: 'POST',
                      body: {
                        email,
                        password: pw,
                        data: { full_name: fullName, phone: phone.trim() },
                      },
                    },
                  );
                  if (data.access_token && data.refresh_token && data.user) {
                    await entered(data as AuthTokenResponse);
                    return;
                  }
                  setSignupEmail(email);
                  setView('check_email_signup');
                })
              }
            >
              <h2>Create your account</h2>
              <p className="note">Keep your bookings, payments and e-tickets in one place.</p>
              <label>
                Full name
                <input name="full_name" required maxLength={100} autoComplete="name" />
              </label>
              <label>
                Mobile / WhatsApp
                <input
                  name="phone"
                  type="tel"
                  required
                  maxLength={30}
                  autoComplete="tel"
                  placeholder="03xx xxxxxxx"
                />
              </label>
              <label>
                Email
                <input name="email" type="email" required autoComplete="email" />
              </label>
              <RevealablePassword
                label="Password (at least 8 characters)"
                name="password"
                required
                autoComplete="new-password"
                minLength={8}
              />
              <RevealablePassword
                label="Confirm password"
                name="confirm"
                required
                autoComplete="new-password"
                minLength={8}
              />
              <div className="actions">
                <button className="btn" type="submit" disabled={busy}>
                  {busy ? 'Please wait…' : 'Create account'}
                </button>
              </div>
            </form>
          )}

          {view === 'forgot' && (
            <form
              className="panel-card narrow"
              onSubmit={(e) =>
                void runFormAction(e, async (v) => {
                  await request(`/auth/v1/recover?redirect_to=${encodeURIComponent(hereUrl)}`, {
                    method: 'POST',
                    body: { email: v.get('email') },
                  });
                  setView('check_email_forgot');
                })
              }
            >
              <h2>Reset your password</h2>
              <label>
                Email
                <input name="email" type="email" required autoComplete="email" />
              </label>
              <button type="button" className="textlink" onClick={() => switchView('signin')}>
                Back to sign in
              </button>
              <div className="actions">
                <button className="btn" type="submit" disabled={busy}>
                  {busy ? 'Please wait…' : 'Email me a reset link'}
                </button>
              </div>
            </form>
          )}

          {view === 'new_password' && (
            <form
              className="panel-card narrow"
              onSubmit={(e) =>
                void runFormAction(e, async (v) => {
                  const token = recoveryToken.current;
                  const saved = await request<{ staff?: boolean }>('/auth/v1/user', {
                    method: 'PUT',
                    token,
                    body: { password: v.get('password') },
                  });
                  recoveryToken.current = '';
                  void request('/auth/v1/logout?scope=local', { method: 'POST', token }).catch(() => {});
                  keepCustomerSession(null);
                  if (saved?.staff) {
                    // Someone else may still be signed in to the portal in this tab.
                    keepStaffSession(null);
                    router.push('/admin/');
                    return;
                  }
                  switchView('signin');
                  setSuccess('Password saved. Sign in with your new password.');
                })
              }
            >
              <h2>{invited ? 'Set up your staff account' : 'Choose a new password'}</h2>
              {invited ? (
                <p className="note">Choose your own password and do not share it. Next you sign in to the staff portal.</p>
              ) : null}
              <RevealablePassword
                label="New password (at least 8 characters)"
                name="password"
                required
                autoComplete="new-password"
                minLength={8}
              />
              <div className="actions">
                <button className="btn" type="submit" disabled={busy}>
                  {busy ? 'Please wait…' : 'Save password'}
                </button>
              </div>
            </form>
          )}

          {view === 'home' && (
            <>
              <div className="account-bar">
                <div className="portal-user">
                  <span className="portal-avatar" aria-hidden="true">
                    {(sessionEmail || '?').charAt(0).toUpperCase()}
                  </span>
                  <span className="portal-email" title={sessionEmail || undefined}>
                    <span className="sr-only">Signed in as </span>
                    {sessionEmail}
                  </span>
                  <button
                    type="button"
                    className="portal-signout"
                    onClick={async () => {
                      await signOutCustomer();
                      switchView('signin');
                    }}
                  >
                    Sign out
                  </button>
                </div>
                <Link className="btn" href="/book/">
                  Book a flight
                </Link>
              </div>

              <h2 className="section-gap">My bookings</h2>
              <div className="stack">
                {bookingsLoading ? (
                  <p className="note">Loading your bookings…</p>
                ) : bookingsError ? (
                  <p className="note">
                    {bookingsError}{' '}
                    <button type="button" className="textlink mini" onClick={() => void loadBookings()}>
                      Try again
                    </button>
                  </p>
                ) : bookings.length ? (
                  bookings.map((b) => (
                    <CustomerBookingCard
                      key={b.id}
                      booking={b}
                      offer={offers.find((o) => o.booking_id === b.id)}
                      onReload={loadBookings}
                    />
                  ))
                ) : (
                  <div className="box empty-bookings">
                    <b>No bookings yet</b>
                    <p className="note">Requests you send while signed in appear here, with their price and status.</p>
                    <span className="actions middle">
                      <Link className="btn" href="/request/">
                        Send a request
                      </Link>
                      <Link className="btn ghost" href="/umrah-packages/">
                        See Umrah packages
                      </Link>
                    </span>
                  </div>
                )}
              </div>

              <h2 className="section-gap">My profile</h2>
              <div className="stack">
                {profileError ? (
                  <p className="note">{profileError}</p>
                ) : !profileLoading && profileUser && profileData ? (
                  <form
                    className="panel-card profile-card account-profile"
                    onSubmit={(e) =>
                      void runFormAction(e, async (v) => {
                        setProfileSavedMsg('');
                        const fullName = String(v.get('full_name') || '');
                        const phone = String(v.get('phone') || '');
                        checkPhone(phone);
                        await asCustomer('/rest/v1/rpc/update_my_profile', {
                          method: 'POST',
                          body: { p_full_name: fullName, p_phone: phone },
                        });
                        rememberCustomerName(fullName);
                        const rawDetails = Object.fromEntries(
                          Array.from(v.entries()).map(([k, val]) => [k, String(val)]),
                        );
                        const nextDetails = detailsFrom(rawDetails);
                        await asCustomer('/rest/v1/rpc/update_my_profile_details', {
                          method: 'POST',
                          body: { p_details: nextDetails },
                        });
                        setProfileData((prev) => ({
                          ...prev,
                          full_name: fullName,
                          phone,
                          details: nextDetails,
                        }));
                        setProfileSavedMsg('Profile saved.');
                      })
                    }
                  >
                    <AvatarPicker
                      userId={profileUser.id}
                      name={profileData.full_name}
                      email={profileUser.email}
                      extra={memberSince(profileData.created_at)}
                      getToken={getFreshToken}
                    />
                    <div className="two">
                      <label>
                        Full name
                        <input
                          name="full_name"
                          required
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
                          required
                          maxLength={30}
                          autoComplete="tel"
                          placeholder="03xx xxxxxxx"
                          defaultValue={profileData.phone || ''}
                        />
                      </label>
                    </div>
                    <ProfileDetailsFields details={profileData.details} />
                    <div className="actions account-save">
                      <p className="note" role="status">
                        {profileSavedMsg}
                      </p>
                      <button className="btn" type="submit" disabled={busy}>
                        {busy ? 'Please wait…' : 'Save profile'}
                      </button>
                    </div>
                  </form>
                ) : (
                  <p className="note">Loading your profile…</p>
                )}
              </div>

              <div className="panel-card account-delete">
                <div>
                  <h3>Delete account</h3>
                  <p className="note">
                    Removes your account, bookings and uploaded documents. This cannot be undone.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn ghost danger-outline"
                  onClick={() => void handleDeleteAccount()}
                >
                  Delete my account
                </button>
              </div>
            </>
          )}
        </div>

        {success ? (
          <p ref={successRef} className="sent" role="status">
            {success}
          </p>
        ) : null}
        <p ref={messageRef} id="message" className="error" role="alert">
          {message}
        </p>
      </div>
    </section>
  );
}
