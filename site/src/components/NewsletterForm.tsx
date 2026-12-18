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
        <svg className="news-art" viewBox="0 0 140 100" aria-hidden="true" focusable="false" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <rect x="12" y="46" width="62" height="42" rx="6" stroke="#EDEDED" strokeWidth="2.5" />
          <path d="M14 50l29 21 29-21" stroke="#EDEDED" strokeWidth="2.5" />
          <path d="M72 40c12-14 18 12 30-2s10-14 12-16" stroke="#F5D000" strokeWidth="2.2" strokeDasharray="1 6" />
          <path d="M134 8l-30 12 12 5 4 13 7-9z" fill="#F5D000" />
          <path d="M134 8l-18 17" stroke="#161616" strokeWidth="2" />
          <path d="M108 70l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" stroke="#F5D000" strokeWidth="1.8" />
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
