// World travel headlines from the GDELT Project's free news search (no key needed).
// Only the headline, the publisher and a link are shown; the story stays on the publisher's site.
import type { NewsItem } from './news';

const PUBLISHERS = ['dawn.com', 'tribune.com.pk', 'thenews.com.pk', 'gulfnews.com', 'arabnews.com', 'aljazeera.com', 'thenationalnews.com', 'bbc.com'];
const TOPICS = '(visa OR airline OR flights OR airport OR tourism OR umrah OR passport)';
const QUERY = `${TOPICS} (${PUBLISHERS.map((d) => `domain:${d}`).join(' OR ')}) sourcelang:english`;

interface Article {
  url?: string;
  title?: string;
  domain?: string;
  seendate?: string;
}

// If the service is busy, the last list it gave is shown instead.
let lastGood: NewsItem[] = [];

export async function fetchTravelNews(): Promise<NewsItem[]> {
  const params = new URLSearchParams({
    query: QUERY,
    mode: 'artlist',
    format: 'json',
    maxrecords: '30',
    sort: 'datedesc',
    timespan: '1week',
  });
  try {
    const res = await fetch(`https://api.gdeltproject.org/api/v2/doc/doc?${params}`, {
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(6000),
    });
    const data = (await res.json()) as { articles?: Article[] };
    const seen = new Set<string>();
    const items: NewsItem[] = [];
    for (const a of data.articles ?? []) {
      // GDELT puts spaces before punctuation in headlines.
      const title = (a.title ?? '').replace(/\s+([,.:;!?%])/g, '$1').trim();
      const key = title.toLowerCase();
      if (!title || seen.has(key) || !a.url?.startsWith('https://') || !a.seendate) continue;
      seen.add(key);
      const d = a.seendate;
      items.push({ title, url: a.url, source: a.domain ?? '', date: `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}` });
      if (items.length === 9) break;
    }
    if (items.length) lastGood = items;
  } catch {
    // Keep whatever we had.
  }
  return lastGood;
}
