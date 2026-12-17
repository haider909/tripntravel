const FACTS = [
  ['Office in PECHS, Karachi', 'Visit us or talk on WhatsApp'],
  ['Pay after we confirm', 'Bank, Raast, JazzCash or Easypaisa'],
  ['Track your booking', 'With your reference and phone number'],
  ['Updates by email', 'Price, status and flight e-tickets'],
] as const;

export function TrustStrip() {
  return (
    <section className="trust" aria-label="Why you can trust us">
      <ul className="wrap">
        {FACTS.map(([title, text]) => (
          <li key={title}>
            <b>{title}</b>
            <span>{text}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
