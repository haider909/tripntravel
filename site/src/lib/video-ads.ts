/** A video ad shown on the home page. Staff paste an embed code or a link; only the safe parts are kept. */
export interface VideoAd {
  /** The clean embed address, made by {@link parseVideoEmbed}. */
  url: string;
  title: string;
}

export interface VideoEmbed {
  /** Address for the iframe. Always on facebook.com or youtube-nocookie.com. */
  src: string;
  /** Tall videos (reels, shorts) are shown narrow, the rest wide. A feed is a Facebook page's latest posts. */
  shape: 'tall' | 'wide' | 'feed';
  source: 'facebook' | 'youtube';
  width: number;
  height: number;
}

const FACEBOOK_HOSTS = new Set(['facebook.com', 'www.facebook.com', 'm.facebook.com', 'web.facebook.com', 'fb.watch']);
const YOUTUBE_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtube-nocookie.com', 'www.youtube-nocookie.com']);
const YOUTUBE_ID = /^[\w-]{11}$/;

export const MAX_VIDEO_ADS = 12;

function toUrl(text: string): URL | null {
  try {
    const url = new URL(text);
    return url.protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
}

// First parts of Facebook addresses that are not a page's own name.
const NOT_A_PAGE = new Set(['watch', 'reel', 'reels', 'share', 'videos', 'video', 'photo', 'photos', 'plugins', 'groups', 'events', 'marketplace', 'profile.php', 'login', 'people', 'story.php', 'permalink.php', 'hashtag', 'stories']);

/** A Facebook page's own address, such as facebook.com/tripntravel.pk, becomes a feed that always shows its latest posts. */
function facebookPageName(href: URL): string | null {
  if (href.hostname.toLowerCase() === 'fb.watch') return null;
  const parts = href.pathname.split('/').filter(Boolean);
  return parts.length === 1 && !NOT_A_PAGE.has(parts[0].toLowerCase()) && /^[\w.-]{3,80}$/.test(parts[0]) ? parts[0] : null;
}

function facebookFeedEmbed(name: string): VideoEmbed {
  const page = encodeURIComponent(`https://www.facebook.com/${name}`);
  return {
    src: `https://www.facebook.com/plugins/page.php?href=${page}&tabs=timeline&width=340&height=476&small_header=true&adapt_container_width=true&hide_cover=false&show_facepile=false`,
    shape: 'feed',
    source: 'facebook',
    width: 340,
    height: 476,
  };
}

function facebookEmbed(href: URL): VideoEmbed {
  const page = facebookPageName(href);
  if (page) return facebookFeedEmbed(page);
  const tall = /\/reels?\//.test(href.pathname);
  const [width, height] = tall ? [267, 476] : [476, 268];
  const cleanHref = `${href.origin}${href.pathname}${href.search}`;
  return {
    src: `https://www.facebook.com/plugins/video.php?height=${height}&href=${encodeURIComponent(cleanHref)}&show_text=false&width=${width}&t=0`,
    shape: tall ? 'tall' : 'wide',
    source: 'facebook',
    width,
    height,
  };
}

function youtubeEmbed(id: string, tall: boolean): VideoEmbed | null {
  if (!YOUTUBE_ID.test(id)) return null;
  const [width, height] = tall ? [267, 476] : [476, 268];
  return { src: `https://www.youtube-nocookie.com/embed/${id}`, shape: tall ? 'tall' : 'wide', source: 'youtube', width, height };
}

/**
 * Reads what staff paste: an iframe embed code, or a plain Facebook or YouTube link.
 * Returns null for anything else. The result is built from scratch, so pasted code can never run on the site.
 */
export function parseVideoEmbed(input: string): VideoEmbed | null {
  let text = input.trim();
  if (!text) return null;
  if (/<iframe/i.test(text)) {
    const src = text.match(/\ssrc\s*=\s*["']([^"']+)["']/i)?.[1];
    if (!src) return null;
    text = src.replace(/&amp;/gi, '&');
  }
  const url = toUrl(text);
  if (!url) return null;
  const host = url.hostname.toLowerCase();

  if (FACEBOOK_HOSTS.has(host)) {
    if (url.pathname.startsWith('/plugins/page.php')) {
      const inner = toUrl(url.searchParams.get('href') || '');
      const page = inner && FACEBOOK_HOSTS.has(inner.hostname.toLowerCase()) ? facebookPageName(inner) : null;
      return page ? facebookFeedEmbed(page) : null;
    }
    if (url.pathname.startsWith('/plugins/video.php')) {
      const inner = toUrl(url.searchParams.get('href') || '');
      return inner && FACEBOOK_HOSTS.has(inner.hostname.toLowerCase()) ? facebookEmbed(inner) : null;
    }
    const oneWord = url.pathname.split('/').filter(Boolean).length < 2 && host !== 'fb.watch';
    return oneWord && !facebookPageName(url) ? null : facebookEmbed(url);
  }

  if (host === 'youtu.be') return youtubeEmbed(url.pathname.slice(1), false);
  if (YOUTUBE_HOSTS.has(host)) {
    const [, kind, id] = url.pathname.split('/');
    if (kind === 'embed') return youtubeEmbed(id || '', false);
    if (kind === 'shorts') return youtubeEmbed(id || '', true);
    if (kind === 'watch') return youtubeEmbed(url.searchParams.get('v') || '', false);
  }
  return null;
}

/** Makes the saved list safe to show: drops anything unreadable and limits how many appear. */
export function cleanVideoAds(value: unknown): VideoAd[] {
  if (!Array.isArray(value)) return [];
  const ads: VideoAd[] = [];
  for (const item of value) {
    const row = item as { url?: unknown; title?: unknown } | null;
    const embed = typeof row?.url === 'string' ? parseVideoEmbed(row.url) : null;
    if (!embed) continue;
    if (ads.some((a) => a.url === embed.src)) continue;
    ads.push({ url: embed.src, title: typeof row?.title === 'string' ? row.title.trim().slice(0, 80) : '' });
  }
  return ads.slice(0, MAX_VIDEO_ADS);
}
