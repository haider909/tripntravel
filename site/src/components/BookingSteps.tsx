'use client';

import Link from 'next/link';
import { BOOKING_STEPS, WAYS } from '@/lib/content';
import { waysText } from '@/lib/pay-details';
import { SITE } from '@/lib/site';
import { usePayWays } from './PayWays';

export function BookingSteps() {
  const ways = waysText(usePayWays());
  return (
    <section className="sec ink">
      <div className="wrap">
        <h2>How booking works</h2>
        <ol className="steps">
          {BOOKING_STEPS.map((step) => (
            <li key={step.title}>
              <b>{step.title}</b>
              {step.text.replace(WAYS, ways)}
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
