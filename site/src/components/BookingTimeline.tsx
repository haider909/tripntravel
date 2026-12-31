// Shows how far a booking has got. Cancelled bookings have no timeline.
const DONE_STEPS: Record<string, number> = {
  quote_requested: 1,
  pending_payment: 2,
  payment_review: 3,
  confirmed: 4,
};

/** The step being worked on now, named so it does not read as already done. */
const NOW: Record<string, string> = {
  quote_requested: 'Getting your price',
  pending_payment: 'Your payment',
  payment_review: 'Checking payment',
};

export function BookingTimeline({
  status,
  hasTicket,
  isFlight,
}: {
  status: string;
  hasTicket: boolean;
  isFlight: boolean;
}) {
  const reached = DONE_STEPS[status];
  if (!reached) return null;
  const done = status === 'confirmed' && hasTicket ? 5 : reached;
  const steps = [
    'Request sent',
    'Price ready',
    'Payment sent',
    'Confirmed',
    isFlight ? 'E-ticket ready' : 'Documents ready',
  ];
  if (status === 'confirmed' && done < steps.length) steps[done] = isFlight ? 'Preparing e-ticket' : 'Preparing documents';
  else if (NOW[status]) steps[done] = NOW[status];

  return (
    <ol className="timeline" aria-label="Booking progress">
      {steps.map((label, i) => (
        <li
          key={label}
          className={i < done ? 'done' : undefined}
          aria-current={i === done ? 'step' : undefined}
        >
          <span aria-hidden="true">{i < done ? '✓' : i + 1}</span>
          {label}
          {i < done ? <span className="sr-only"> (done)</span> : null}
        </li>
      ))}
    </ol>
  );
}
