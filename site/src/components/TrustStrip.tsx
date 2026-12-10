const FACTS = [
  ['Since 2024', 'A travel agency based in Karachi'],
  ['Office in PECHS', 'Visit us or talk on WhatsApp'],
  ['Pay after we confirm', 'Nothing is charged until you say yes'],
  ['English or Urdu', 'Book in the language you prefer'],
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
