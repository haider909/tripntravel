'use client';

import { useCardPayment } from '@/lib/card-pay';
import { BOOKING_STEPS } from '@/lib/content';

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
      </div>
    </section>
  );
}
