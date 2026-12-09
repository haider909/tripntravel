import { BOOKING_STEPS } from '@/lib/content';

export function BookingSteps() {
  return (
    <section className="sec ink">
      <div className="wrap">
        <h2>How booking works</h2>
        <ol className="steps">
          {BOOKING_STEPS.map((step) => (
            <li key={step.title}>
              <b>{step.title}</b>
              {step.text}
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
