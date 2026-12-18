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
        <svg className="news-art" viewBox="0 0 120 96" aria-hidden="true" focusable="false">
          <path d="M6 70c18-4 26-22 44-24" fill="none" stroke="#F5D000" strokeWidth="2" strokeDasharray="3 5" strokeLinecap="round" />
          <rect x="22" y="38" width="62" height="44" rx="7" fill="#2E2E2E" stroke="#F5D000" strokeWidth="2.5" />
          <path d="M24 42l29 22 29-22" fill="none" stroke="#F5D000" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
          <path d="M104 8L62 30l14 6 6 16 8-12z" fill="#F5D000" />
          <path d="M104 8L76 36l6 16" fill="none" stroke="#161616" strokeWidth="2" strokeLinejoin="round" />
          <circle cx="100" cy="66" r="2.5" fill="#F5D000" />
          <circle cx="110" cy="52" r="1.8" fill="#F5D000" opacity=".6" />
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
