import Link from 'next/link';
import type { FaqItem } from '@/lib/content';
import { requestLink } from '@/lib/site';

export function FaqSection({ items, id }: { items: FaqItem[]; id?: string }) {
  return (
    <section className="sec faq" id={id}>
      <div className="wrap">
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
