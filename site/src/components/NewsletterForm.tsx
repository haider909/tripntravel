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
