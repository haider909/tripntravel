import { waysText } from '@/lib/pay-details';
import { savedPayWays } from '@/lib/pay-ways.server';

const PAY = 'Pay after we confirm';
const FACTS = [
  ['Office in PECHS, Karachi', 'Visit us or talk on WhatsApp'],
  [PAY, ''],
  ['Track your booking', 'With your reference and phone number'],
  ['Updates by email', 'Price, status and flight e-tickets'],
] as const;

export async function TrustStrip() {
  const ways = waysText(await savedPayWays());
  return (
    <section className="trust" aria-label="Why you can trust us">
      <ul className="wrap">
        {FACTS.map(([title, text]) => (
          <li key={title}>
            <b>{title}</b>
            <span>{title === PAY ? `By ${ways}` : text}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
