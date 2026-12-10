'use client';

import React, { useEffect, useState } from 'react';
import { asCustomer } from '@/lib/auth';

type State = 'loading' | 'can_write' | 'writing' | 'waiting' | 'published' | 'hidden';

// A small square copy of the photo, so it can be saved with the review.
async function smallPhoto(file: File): Promise<string> {
  const image = await createImageBitmap(file);
  const side = Math.min(image.width, image.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  // JPEG has no see-through areas; without this they turn black.
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, 128, 128);
  ctx.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 128, 128);
  return canvas.toDataURL('image/jpeg', 0.8);
}

export function ReviewForm({ bookingId }: { bookingId: string }) {
  const [state, setState] = useState<State>('loading');
  const [rating, setRating] = useState(0);
  const [body, setBody] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    asCustomer<Array<{ approved: boolean }>>(
      `/rest/v1/reviews?select=approved&booking_id=eq.${bookingId}`,
    )
      .then((rows) => {
        if (live) setState(!rows.length ? 'can_write' : rows[0].approved ? 'published' : 'waiting');
      })
      .catch(() => live && setState('hidden'));
    return () => {
      live = false;
    };
  }, [bookingId]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!rating) return setError('Choose 1 to 5 stars.');
    if (body.trim().length < 10) return setError('Write at least a short sentence.');
    setBusy(true);
    try {
      await asCustomer('/rest/v1/rpc/submit_review', {
        method: 'POST',
        body: { p_booking: bookingId, p_rating: rating, p_body: body.trim(), p_photo: photo },
      });
      setState('waiting');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Not sent. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  if (state === 'loading' || state === 'hidden') return null;
  if (state === 'published') return <p className="note">Your review is on our website. Thank you!</p>;
  if (state === 'waiting') {
    return (
      <p className="note" role="status">
        Thank you for your review. It will show on the website after our team checks it.
      </p>
    );
  }
  if (state === 'can_write') {
    return (
      <p>
        <button type="button" className="btn ghost" onClick={() => setState('writing')}>
          Rate your trip
        </button>
      </p>
    );
  }

  return (
    <form className="refund review-form" onSubmit={(e) => void send(e)}>
      <h4>Rate your trip</h4>
      <fieldset className="star-pick">
        <legend>Your rating</legend>
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className={n <= rating ? 'on' : undefined}>
            <input
              type="radio"
              name={`rating-${bookingId}`}
              value={n}
              checked={rating === n}
              onChange={() => setRating(n)}
              aria-label={`${n} star${n === 1 ? '' : 's'}`}
            />
            <span aria-hidden="true">★</span>
          </label>
        ))}
      </fieldset>
      <label>
        Your review
        <textarea rows={3} maxLength={600} value={body} onChange={(e) => setBody(e.target.value)} />
      </label>
      <label>
        Your photo (optional)
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => {
            const file = e.target.files?.[0];
            setError('');
            if (!file) return setPhoto(null);
            smallPhoto(file)
              .then(setPhoto)
              .catch(() => setError('That picture could not be read. Try another one.'));
          }}
        />
      </label>
      {photo ? <img className="review-face" src={photo} alt="Your photo" /> : null}
      <p className="note">We publish your first name, your review and your photo, if you add one.</p>
      <p className="error" role="alert">
        {error}
      </p>
      <div className="actions">
        <button type="button" className="btn ghost" onClick={() => setState('can_write')}>
          Cancel
        </button>
        <button type="submit" className="btn" disabled={busy}>
          {busy ? 'Sending…' : 'Send review'}
        </button>
      </div>
    </form>
  );
}
