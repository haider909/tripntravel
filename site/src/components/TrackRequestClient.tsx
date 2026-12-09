'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { request } from '@/lib/supabase';

const STATUS_LABELS: Record<string, string> = {
  new: 'Received. We will contact you with the fare.',
  quoted: 'Price sent. Check your WhatsApp or phone.',
  paid: 'Payment received.',
  completed: 'Completed.',
  cancelled: 'Cancelled. Message us if this is unexpected.',
};

interface TrackResult {
  ref: string;
  status: string;
  created_at: string;
}

export function TrackRequestClient() {
  const [refInput, setRefInput] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<TrackResult | null>(null);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setResult(null);
    setError('');
    setLoading(true);
    try {
      const rows = await request<TrackResult[]>('/rest/v1/rpc/track_request', {
        method: 'POST',
        body: { p_ref: refInput, p_phone: phoneInput },
      });
      const found = rows[0];
      if (!found) {
        setError('No request found with that reference and mobile number.');
        return;
      }
      setResult(found);
    } catch {
      setError('We could not check right now. Please try again or message us on WhatsApp.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="sec">
      <div className="wrap">
        <h1>Track your request</h1>
        <form id="track" className="box narrow" onSubmit={(e) => void handleSubmit(e)}>
          <p className="note">
            Enter the reference you got when you sent your request. Signed in? Your bookings are
            under <Link href="/account/">My account</Link>.
          </p>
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
        </form>

        <div id="result" className="stack">
          {result ? (
            <div className="box">
              <h2>{result.ref}</h2>
              <p>{STATUS_LABELS[result.status] || `Status: ${result.status}`}</p>
              <p>Sent {new Date(result.created_at).toLocaleDateString()}</p>
            </div>
          ) : null}
        </div>

        <p id="message" className="error" role="alert">
          {error}
        </p>
      </div>
    </section>
  );
}
