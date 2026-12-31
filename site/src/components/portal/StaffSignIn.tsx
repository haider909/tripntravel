'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { offerToSavePassword, type AuthTokenResponse } from '@/lib/auth';
import { request, type SupabaseError } from '@/lib/supabase';
import { RevealablePassword } from '../RevealablePassword';
import type { PortalTools } from './types';

/** Staff sign-in, and the forgotten-password steps. */
export function StaffSignIn({
  note,
  run,
  clearMessage,
  onSignedIn,
}: {
  /** The line under the title, such as why the person was signed out. */
  note: string;
  run: PortalTools['run'];
  clearMessage: () => void;
  onSignedIn: (auth: AuthTokenResponse) => Promise<void>;
}) {
  const [view, setView] = useState<'signin' | 'forgot' | 'forgot_sent'>('signin');
  const [busy, setBusy] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (view === 'signin' && window.matchMedia('(hover: hover)').matches) {
      formRef.current?.querySelector('input')?.focus();
    }
  }, [view]);

  return view === 'signin' ? (
    <form
      ref={formRef}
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
          await onSignedIn(authData);
        }).finally(() => setBusy(false));
      }}
    >
      <h3>Staff sign in</h3>
      <p className="note" role="status">
        {note}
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
          clearMessage();
          setView('forgot');
        }}
      >
        Forgot password?
      </button>
      <p className="note">
        Are you a customer? <Link href="/account/">Go to My account</Link>
      </p>
    </form>
  ) : view === 'forgot' ? (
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
          setView('forgot_sent');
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
          clearMessage();
          setView('signin');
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
          clearMessage();
          setView('signin');
        }}
      >
        Back to sign in
      </button>
    </div>
  );
}
