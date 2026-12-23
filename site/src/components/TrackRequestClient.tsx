'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import { request } from '@/lib/supabase';
import { SITE } from '@/lib/site';
import { useRevealOnChange } from './useReveal';

const STATUS_LABELS: Record<string, string> = {
  new: 'Received. We will contact you with the price.',
  quoted: 'Price sent. Check your email.',
  paid: 'Payment received.',
  completed: 'Completed.',
  cancelled: 'Cancelled. Message us if this is unexpected.',
  quote_requested: 'Received. We will email you the price.',
  pending_payment: 'Waiting for your payment.',
  payment_review: 'We got your receipt and are checking it.',
  confirmed: 'Confirmed.',
};

interface TrackResult {
  ref: string;
  status: string;
  created_at: string;
}

/** The status check. `embedded` is the compact version shown as a tab in the home search box. */
export function TrackRequestClient({ embedded = false }: { embedded?: boolean }) {
  const [refInput, setRefInput] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<TrackResult | null>(null);
  const [error, setError] = useState('');
  const [notFound, setNotFound] = useState(false);
  const resultRef = useRef<HTMLDivElement>(null);
  const messageRef = useRef<HTMLParagraphElement>(null);
  useRevealOnChange(resultRef, result);
  useRevealOnChange(messageRef, error);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setResult(null);
    setError('');
    setNotFound(false);
    setLoading(true);
    try {
      const rows = await request<TrackResult[]>('/rest/v1/rpc/track_request', {
        method: 'POST',
        body: { p_ref: refInput, p_phone: phoneInput },
      });
      const found = rows[0];
      if (!found) {
        setError(
          'No booking or request found with that reference and mobile number. Check the reference (TT- and 6 characters) and use the same mobile number you gave us.',
        );
        setNotFound(true);
        return;
      }
      setResult(found);
    } catch (e) {
      setError(
        (e as { status?: number }).status === 429
          ? 'Too many tries. Please wait a few minutes and try again.'
          : 'We could not check right now. Please try again or message us on WhatsApp.',
      );
    } finally {
      setLoading(false);
    }
  };

  const content = (
    <>
        <form
          id="track"
          className={embedded ? 'panel' : 'box narrow'}
          onSubmit={(e) => void handleSubmit(e)}
        >
          {embedded ? (
            <h2 className="panel-title">Track booking</h2>
          ) : (
            <p className="note">
              Enter the reference you got when you booked or sent your request. Signed in? Your bookings are
              under <Link href="/account/">My account</Link>.
            </p>
          )}
          <div className={embedded ? 'fields track' : 'track-fields'}>
          <label>
            Reference
            <input
              name="ref"
              placeholder="TT-XXXXXX"
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              required
              value={refInput}
              onChange={(e) => setRefInput(e.target.value)}
            />
          </label>
          <label>
            Mobile number you used
            <input
              name="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="03xx xxxxxxx"
              required
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
            />
          </label>
          <button className="btn" type="submit" disabled={loading}>
            {loading ? 'Please wait…' : 'Check status'}
          </button>
          </div>
          {embedded ? (
            <p className="note track-help">
              You got your reference when you booked or sent your request. It starts with TT-. Have
              an account? See all your bookings in <Link href="/account/">My account</Link>.
            </p>
          ) : null}
        </form>

        <div id="result" ref={resultRef} className="stack" aria-live="polite">
          {result ? (
            <div className="box">
              <h2>{result.ref}</h2>
              <p>{STATUS_LABELS[result.status] || `Status: ${result.status}`}</p>
              <p>
                Sent{' '}
                {new Date(result.created_at).toLocaleDateString('en-GB', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })}
              </p>
            </div>
          ) : null}
        </div>

        <p ref={messageRef} id="message" className="error" role="alert">
          {error}
          {notFound ? (
            <>
              {' '}
              Still stuck?{' '}
              <a href={SITE.wa(`Hi, I cannot find my booking or request ${refInput.trim()}`)} target="_blank" rel="noopener">
                Message us on WhatsApp
              </a>
              .
            </>
          ) : null}
        </p>
    </>
  );

  if (embedded) return content;
  return (
    <section className="sec">
      <div className="wrap">
        <h1>Track your booking or request</h1>
        {content}
      </div>
    </section>
  );
}
