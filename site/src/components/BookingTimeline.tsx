// Shows how far a booking has got. Cancelled bookings have no timeline.
const DONE_STEPS: Record<string, number> = {
  quote_requested: 1,
  pending_payment: 2,
  payment_review: 3,
  confirmed: 4,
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
