'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import type { NewsItem } from '@/lib/news';

const KEY = 'tt-news-seen';

/** iPad and computers only: a small card with the newest travel headline. Once closed, it stays closed until there is a newer one. */
export function LatestNews() {
  const [item, setItem] = useState<NewsItem | null>(null);
  // Shown only below the search box: it goes away when the visitor scrolls back up to it.
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 500);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (window.matchMedia('(max-width: 760px)').matches) return; // on a phone it would cover the page; the news is in the footer
    let active = true;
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
    return () => {
      active = false;
    };
  }, []);

  // It leaves by itself after 7 seconds on screen. Time behind the cookie banner, in another tab,
  // or with the pointer or keyboard on it does not count.
  useEffect(() => {
    if (!item || !scrolled) return;
    let seen = 0;
    const timer = window.setInterval(() => {
      const el = document.querySelector('.news-pop');
      if (!el || document.hidden || !el.getClientRects().length || el.matches(':hover, :focus-within')) return;
      seen += 500;
      if (seen < 7000) return;
      try {
        localStorage.setItem(KEY, item.url);
      } catch {
        // private browsing
      }
      setItem(null);
    }, 500);
    return () => window.clearInterval(timer);
  }, [item, scrolled]);

  if (!item || !scrolled) return null;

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
