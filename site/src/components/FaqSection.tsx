import Link from 'next/link';
import type { FaqItem } from '@/lib/content';
import { requestLink } from '@/lib/site';
import { JsonLd } from './JsonLd';

const ACCOUNT_ANSWER =
  'If you booked while signed in, open My account. As a guest, use Track request with your reference and mobile number. You can also WhatsApp or call us.';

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

export function FaqSection({ items, id }: { items: FaqItem[]; id?: string }) {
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
                If you booked while signed in, open <Link href="/account/">My account</Link>. As a
                guest, use <Link href="/track/">Track request</Link> with your reference and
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
