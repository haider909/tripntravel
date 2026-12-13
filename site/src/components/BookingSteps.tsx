'use client';

import Link from 'next/link';
import { useCardPayment } from '@/lib/card-pay';
import { BOOKING_STEPS } from '@/lib/content';
import { SITE } from '@/lib/site';

export function BookingSteps() {
  const cards = useCardPayment().enabled;
  return (
    <section className="sec ink">
      <div className="wrap">
        <h2>How booking works</h2>
        <ol className="steps">
          {BOOKING_STEPS.map((step) => (
            <li key={step.title}>
              <b>{step.title}</b>
              {cards && 'cardText' in step ? step.cardText : step.text}
            </li>
          ))}
        </ol>
        {/* The next thing to do, right where the reader finishes. */}
        <p className="steps-actions">
          <Link className="btn" href="/request/">
            Send a request
          </Link>
          <a className="btn ghost light" href={SITE.wa('Salam TripnTravel. I would like a price.')} target="_blank" rel="noopener">
            Ask on WhatsApp
          </a>
        </p>
      </div>
    </section>
  );
}
