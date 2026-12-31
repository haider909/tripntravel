import Link from 'next/link';
import { WAYS, type FaqItem } from '@/lib/content';
import { waysText } from '@/lib/pay-details';
import { savedPayWays } from '@/lib/pay-ways.server';
import { requestLink } from '@/lib/site';
import { JsonLd } from './JsonLd';

const ACCOUNT_ANSWER =
  'Open My account to see your bookings. You can also use Track booking with your reference and mobile number, or WhatsApp or call us.';

function faqJson(items: FaqItem[]) {
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: { '@type': 'Answer', text: item.hasAccountLinks ? ACCOUNT_ANSWER : item.a },
    })),
  }).replace(/</g, '\\u003c');
}

export async function FaqSection({ items: questions, id }: { items: FaqItem[]; id?: string }) {
  const ways = waysText(await savedPayWays());
  const items = questions.map((item) => ({ ...item, a: item.a.replace(WAYS, ways) }));
  return (
    <section className="sec faq" id={id}>
      <div className="wrap">
        <JsonLd json={faqJson(items)} />
        <h2>Questions people ask us</h2>
        {items.map((item) => (
          <details key={item.q}>
            <summary>{item.q}</summary>
            {item.hasAccountLinks ? (
              <p>
                Open <Link href="/account/">My account</Link> to see your bookings. You can also use <Link href="/track/">Track booking</Link> with your reference and
                mobile number. You can also WhatsApp or call us.
              </p>
            ) : (
              <p>{item.a}</p>
            )}
          </details>
        ))}
        <p className="faq-more">
          Still have a question?{' '}
          <Link className="btn ghost" href={requestLink('Question. What would you like to know?')}>
            Ask us
          </Link>
        </p>
      </div>
    </section>
  );
}
