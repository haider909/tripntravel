import type { NewsItem } from '@/lib/news';
import { formatShortDate } from '@/lib/site';

export function NewsCards({ items }: { items: NewsItem[] }) {
  return (
    <div className="grid">
      {items.map((n) => (
        <article key={n.url} className="box news-card">
          <span className="news-tag">{n.source}</span>
          <h3>{n.title}</h3>
          <p className="note">{formatShortDate(n.date)}</p>
          <a className="more" href={n.url} target="_blank" rel="noopener noreferrer">
            Read the story
          </a>
        </article>
      ))}
    </div>
  );
}
