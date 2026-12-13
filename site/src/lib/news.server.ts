// Travel headlines from publishers' own RSS feeds (no key needed).
// Only the headline, the publisher and a link are shown; the story stays on the publisher's site.
import type { NewsItem } from './news';

/** `general` feeds carry all kinds of news, so only their travel headlines are kept. */
const FEEDS = [
  { source: 'Travel Daily News', url: 'https://www.traveldailynews.com/feed/', general: false },
  { source: 'Simple Flying', url: 'https://simpleflying.com/feed/', general: false },
  { source: 'Gulf News', url: 'https://gulfnews.com/feed', general: true },
  { source: 'Dawn', url: 'https://www.dawn.com/feeds/world', general: true },
];
const TRAVEL = /\b(visas?|airlines?|flights?|airports?|touris[mt]s?|travell?ers?|umrah|hajj|passports?)\b/i;

/** Headlines that would put a customer off travelling are left out. */
const UPSETTING =
  /\b(crash\w*|abort\w*|emergency|accident|dead|deaths?|dies|died|kill\w*|injur\w*|attack\w*|war|missiles?|drones?|bomb\w*|blasts?|fire|hijack\w*|shoot\w*|shot|terror\w*|strikes?|protests?|arrest\w*|outbreak|disaster|collision|collide\w*|mayday)\b/i;

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

const decode = (text: string) =>
  text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#(x?)([0-9a-f]+);/gi, (all, hex, n) => {
      const code = Number.parseInt(n, hex ? 16 : 10);
      return code <= 0x10ffff ? String.fromCodePoint(code) : all;
    })
    .replace(/&(amp|lt|gt|quot|apos);/g, (_, name: string) => ENTITIES[name])
    .trim();

const tag = (xml: string, name: string) => decode(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`).exec(xml)?.[1] ?? '');

async function readFeed({ source, url, general }: (typeof FEEDS)[number]): Promise<Array<NewsItem & { time: number }>> {
  try {
    const res = await fetch(url, { next: { revalidate: 3600 }, signal: AbortSignal.timeout(6000) });
    if (!res.ok) return [];
    return (await res.text())
      .split(/<item[\s>]/)
      .slice(1)
      .flatMap((item) => {
        const title = tag(item, 'title');
        const link = tag(item, 'link');
        const time = Date.parse(tag(item, 'pubDate'));
        if (!title || !link.startsWith('https://') || Number.isNaN(time) || (general && !TRAVEL.test(title)) || UPSETTING.test(title)) return [];
        return [{ title, url: link, source, time, date: new Date(time).toISOString().slice(0, 10) }];
      })
      .slice(0, 4); // so one busy website does not fill the whole list
  } catch {
    return [];
  }
}

export async function fetchTravelNews(): Promise<NewsItem[]> {
  const all = (await Promise.all(FEEDS.map(readFeed))).flat();
  return all
    .sort((a, b) => b.time - a.time)
    .slice(0, 9)
    .map(({ title, url, source, date }) => ({ title, url, source, date }));
}
