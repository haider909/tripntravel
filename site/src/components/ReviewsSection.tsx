import Link from 'next/link';
import { IS_LOCAL_MODE, SITE } from '@/lib/site';

interface Review {
  id: string;
  name: string;
  product_title: string | null;
  rating: number;
  body: string;
  photo: string | null;
  show_photo: boolean;
  created_at: string;
}

// Approved reviews only. Until there is one, the home page invites travellers to write it.
async function fetchReviews(productTitle?: string): Promise<Review[]> {
  if (IS_LOCAL_MODE) {
    try {
      const { getLocalDb } = await import('@/lib/local-db');
      const rows = getLocalDb()
        .prepare(
          `SELECT id, name, product_title, rating, body, public_photo AS photo, show_photo, created_at FROM reviews
           WHERE approved = 1${productTitle ? ' AND product_title = ?' : ''} ORDER BY created_at DESC LIMIT 6`,
        )
        .all(...(productTitle ? [productTitle] : [])) as Array<Omit<Review, 'show_photo'> & { show_photo: number }>;
      return rows.map((r) => ({ ...r, show_photo: r.show_photo === 1 }));
    } catch {
      return [];
    }
  }
  const filter = productTitle ? `&product_title=eq.${encodeURIComponent(productTitle)}` : '';
  try {
    const res = await fetch(
      `${SITE.supabaseUrl}/rest/v1/reviews?select=id,name,product_title,rating,body,photo:public_photo,show_photo,created_at&approved=eq.true&order=created_at.desc&limit=6${filter}`,
      { headers: { apikey: SITE.supabaseKey }, next: { revalidate: 60 } },
    );
    return res.ok ? ((await res.json()) as Review[]) : [];
  } catch {
    return [];
  }
}

export function Stars({ rating }: { rating: number }) {
  return (
    <span className="stars" role="img" aria-label={`${rating} out of 5 stars`}>
      {'★'.repeat(rating)}
      <span className="off">{'★'.repeat(5 - rating)}</span>
    </span>
  );
}

export async function ReviewsSection({ productTitle }: { productTitle?: string }) {
  const reviews = await fetchReviews(productTitle);
  if (!reviews.length) {
    if (productTitle) return null;
    return (
      <section className="sec reviews center">
        <div className="wrap">
          <h2>What our travellers say</h2>
          <p>Travelled with us? Tell others how it went. Sign in and rate your confirmed booking.</p>
          <Link className="btn" href="/account/">
            Share your experience
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="sec reviews">
      <div className="wrap">
        <h2>What our travellers say</h2>
        <div className="review-grid">
          {reviews.map((r) => (
            <figure className="review-card" key={r.id}>
              {!r.show_photo ? null : r.photo ? (
                <img className="review-face" src={r.photo} alt="" width={40} height={40} />
              ) : (
                <span className="review-face" aria-hidden="true">
                  {r.name.trim().charAt(0).toUpperCase()}
                </span>
              )}
              <div className="review-comment">
                <div className="review-bubble">
                  <figcaption>
                    <b>{r.name}</b>
                    <Stars rating={r.rating} />
                  </figcaption>
                  <blockquote tabIndex={r.body.length > 160 ? 0 : undefined}>{r.body}</blockquote>
                </div>
                <p className="review-meta">
                  {!productTitle && r.product_title ? `${r.product_title} · ` : ''}
                  {new Date(r.created_at).toLocaleDateString('en-GB', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                    timeZone: 'Asia/Karachi',
                  })}
                </p>
              </div>
            </figure>
          ))}
        </div>
        {productTitle ? null : (
          <p className="review-add">
            <Link className="btn" href="/account/">
              Travelled with us? Write a review
            </Link>
          </p>
        )}
      </div>
    </section>
  );
}
