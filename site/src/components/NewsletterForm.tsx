'use client';

import React, { useState } from 'react';
import { plainError, request } from '@/lib/supabase';

export function NewsletterForm() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage('');
    setBusy(true);
    try {
      await request('/rest/v1/rpc/subscribe_newsletter', {
        method: 'POST',
        body: { p_email: email.trim() },
      });
      setSent(true);
      setMessage('Almost done. Open the email we sent you and tap Confirm.');
    } catch (err) {
      setMessage(plainError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="news-form" onSubmit={(e) => void submit(e)}>
      <div className="news-head">
        <div>
          <b>Featured packages in your inbox</b>
          <span>Umrah, tours and travel offers from time to time. Unsubscribe any time.</span>
        </div>
        <svg className="news-art" viewBox="0 0 160 112" aria-hidden="true" focusable="false" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d="M30 50c16-2 47-1 66 1l-1 38c-17 2-48 1-65-1z" stroke="#EDEDED" strokeWidth="2.6" />
          <path d="M31 51c14 12 31 20 33 19 7-3 21-12 31-19" stroke="#EDEDED" strokeWidth="2.6" />
          <path d="M33 86l20-17M93 87L74 70" stroke="#EDEDED" strokeWidth="2" opacity=".55" />
          <path d="M139 14L106 28l13 6 4 15 8-11z" stroke="#F5D000" strokeWidth="2.6" />
          <path d="M139 14L119 34" stroke="#F5D000" strokeWidth="2.2" />
          <path d="M97 72c12-8 16-21 8-26-8-4-12 9 0 11 12 2 16-12 20-18" stroke="#F5D000" strokeWidth="2.2" strokeDasharray="1 6" />
          <path d="M52 32c-6-6-10-10-5-13 3-2 5 1 5 2 0-1 3-4 6-2 5 3 0 8-6 13z" stroke="#F5D000" strokeWidth="2.4" />
          <path d="M16 24v10M11 29h10" stroke="#F5D000" strokeWidth="2.2" />
          <path d="M146 76l2.5 6 6 2.5-6 2.5-2.5 6-2.5-6-6-2.5 6-2.5z" stroke="#EDEDED" strokeWidth="2" />
          <path d="M22 102q6-7 12 0t12 0 12 0 12 0" stroke="#F5D000" strokeWidth="2.4" />
          <circle cx="76" cy="20" r="2" fill="#EDEDED" stroke="none" />
          <circle cx="126" cy="96" r="2.2" fill="#F5D000" stroke="none" />
        </svg>
      </div>
      {sent ? (
        <p className="news-msg" role="status">
          {message}
        </p>
      ) : (
        <>
          <div className="news-row">
            <label className="sr-only" htmlFor="news-email">
              Your email
            </label>
            <input
              id="news-email"
              type="email"
              required
              maxLength={200}
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <button className="btn" type="submit" disabled={busy}>
              {busy ? 'Please wait…' : 'Subscribe'}
            </button>
          </div>
          <p className="news-msg" role="alert">
            {message}
          </p>
        </>
      )}
    </form>
  );
}
