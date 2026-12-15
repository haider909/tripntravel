'use client';

import { useState } from 'react';
import { parseVideoEmbed, type VideoAd } from '@/lib/video-ads';

function VideoCard({ ad, index }: { ad: VideoAd; index: number }) {
  const [playing, setPlaying] = useState(false);
  const embed = parseVideoEmbed(ad.url);
  if (!embed) return null;
  const title = ad.title || (embed.shape === 'feed' ? 'Our Facebook page' : `Video ${index + 1}`);

  return (
    <div className={`video-card ${embed.shape}`}>
      {playing ? (
        <iframe
          src={embed.src}
          title={title}
          loading="lazy"
          allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share"
          allowFullScreen
        />
      ) : (
        <button type="button" className="video-play" onClick={() => setPlaying(true)} aria-label={`${embed.shape === 'feed' ? 'Open' : 'Play video:'} ${title}`}>
          <svg viewBox="0 0 24 24" width="44" height="44" aria-hidden="true">
            <circle cx="12" cy="12" r="12" fill="currentColor" opacity=".2" />
            <path d="M9.5 7.5v9l7.5-4.5z" fill="currentColor" />
          </svg>
          <span>{embed.shape === 'feed' ? `${title}: tap to open` : title}</span>
        </button>
      )}
    </div>
  );
}

/** Short video ads from staff. Each video loads only when the visitor taps it, so the page stays fast. */
export function VideoAds({ ads }: { ads: VideoAd[] }) {
  if (!ads.length) return null;
  return (
    <section className="sec videos" aria-labelledby="videos-h">
      <div className="wrap">
        <h2 id="videos-h">Watch our offers</h2>
        <p>Short videos and the latest posts from our Facebook page.</p>
        <div className="video-row">
          {ads.map((ad, i) => (
            <VideoCard key={ad.url} ad={ad} index={i} />
          ))}
        </div>
      </div>
    </section>
  );
}
