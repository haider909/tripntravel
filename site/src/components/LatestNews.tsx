'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import type { NewsItem } from '@/lib/news';

const KEY = 'tt-news-seen';

/** A small card with the newest travel headline. Once closed, it stays closed until there is a newer one. */
export function LatestNews() {
  const [item, setItem] = useState<NewsItem | null>(null);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      fetch('/api/news/')
        .then((r) => r.json() as Promise<{ items?: NewsItem[] }>)
        .then(({ items }) => {
          const first = items?.[0];
          if (!active || !first) return;
          try {
            if (localStorage.getItem(KEY) === first.url) return;
          } catch {
            // private browsing
          }
          setItem(first);
        })
        .catch(() => {});
    }, 4000);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, []);

  if (!item) return null;

  const close = () => {
    try {
      localStorage.setItem(KEY, item.url);
    } catch {
      // private browsing
    }
    setItem(null);
  };

  return (
    <aside className="news-pop" aria-label="Latest news">
      <button type="button" aria-label="Close latest news" onClick={close}>
        ×
      </button>
      <span className="news-tag">In travel today</span>
      <b>{item.title}</b>
      <small>{item.source}</small>
      <Link href="/news/" onClick={close}>
        Read travel news →
      </Link>
    </aside>
  );
}
