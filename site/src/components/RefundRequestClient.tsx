'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import { newRef, request } from '@/lib/supabase';
import { SITE } from '@/lib/site';
import { useRevealOnChange } from './useReveal';

const REASONS = [
  'Change of plans',
  'Duplicate payment',
  'Service not delivered',
  'Flight or trip cancelled',
  'Visa refused',
  'Other',
] as const;

export function RefundRequestClient() {
  const [bookingRef, setBookingRef] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [reason, setReason] = useState<string>(REASONS[0]);
  const [details, setDetails] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [doneRef, setDoneRef] = useState('');
  const messageRef = useRef<HTMLParagraphElement>(null);
  useRevealOnChange(messageRef, error);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const ref = bookingRef.trim().toUpperCase();
    if (!/^TT-[A-Z0-9]{6}$/.test(ref)) {
      setError('Enter your booking reference, like TT-ABC123.');
      return;
    }
    if (phone.replace(/\D/g, '').length < 10) {
      setError('Enter the mobile number you booked with (at least 10 digits).');
      return;
    }
    if (reason === 'Other' && details.trim().length < 5) {
      setError('Tell us a little more about the reason.');
      return;
    }
    setSending(true);
    const newReference = newRef();
    try {
      await request('/rest/v1/quote_requests', {
        method: 'POST',
        prefer: 'return=minimal',
        body: {
          ref: newReference,
          name: name.trim() || null,
          email: email.trim() || null,
          service: 'Refund',
          phone: phone.trim(),
          details: [
            `REFUND REQUEST for booking ${ref}`,
            `Reason: ${reason}`,
            details.trim() ? `Details: ${details.trim()}` : '',
          ]
            .filter(Boolean)
            .join('\n'),
        },
      });
      setDoneRef(newReference);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      setError(
        /^(Too many requests|Please press send again)/.test(msg)
          ? `Not sent. ${msg}.`
          : 'Not sent. Check your connection and try again, or message us on WhatsApp.',
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="sec refund-page">
      <div className="wrap">
        <h1>Request a refund</h1>
        <p className="lead">Tell us which booking and why. Our team will review it and contact you before anything is returned.</p>
        {doneRef ? (
          <div className="box done" role="status">
            <p>Refund request sent. Your reference</p>
            <p className="ref">{doneRef}</p>
            <p>
              Our team will contact you on the mobile number you gave. Refunds depend on the
              airline, hotel or visa rules and may include fees. We will confirm the amount before
              anything is returned.
            </p>
            <div className="actions">
              <Link className="btn" href="/track/">
                Track booking
              </Link>
              <Link className="btn ghost" href="/">
                Home
              </Link>
            </div>
          </div>
        ) : (
          <form className="box" onSubmit={(e) => void submit(e)}>
            <p className="note">
              Signed in? You can also request it from your booking under{' '}
              <Link href="/account/">My account</Link>.
            </p>
            <label>
              Booking reference
              <input
                name="booking"
                placeholder="TT-XXXXXX"
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
                required
                value={bookingRef}
                onChange={(e) => setBookingRef(e.target.value)}
              />
            </label>
            <div className="two">
            <label>
              Your name
              <input
                name="name"
                maxLength={80}
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <label>
              Mobile number you booked with
              <input
                name="phone"
                type="tel"
                required
                maxLength={30}
                autoComplete="tel"
                placeholder="03xx xxxxxxx"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </label>
            </div>
            <label>
              Email (we send updates here)
              <input
                name="email"
                type="email"
                maxLength={120}
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <label>
              Reason
              <select value={reason} onChange={(e) => setReason(e.target.value)}>
                {REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Details {reason === 'Other' ? '' : '(optional)'}
              <textarea
                name="details"
                rows={3}
                maxLength={500}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
              />
            </label>
            <p className="note">
              Refunds depend on the airline, hotel or visa rules and may include fees. We will
              confirm the amount before anything is returned.
            </p>
            <button className="btn" type="submit" disabled={sending}>
              {sending ? 'Sending…' : 'Send refund request'}
            </button>
          </form>
        )}
        <p ref={messageRef} id="message" className="error" role="alert">
          {error}
        </p>
        <p className="note">
          Prefer to talk?{' '}
          <a href={SITE.wa('Hi, I want to ask about a refund')} target="_blank" rel="noopener">
            Message us on WhatsApp
          </a>
          .
        </p>
      </div>
    </section>
  );
}
