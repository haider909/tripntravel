import { parseVideoEmbed, type VideoAd } from '@/lib/video-ads';

function VideoCard({ ad, index }: { ad: VideoAd; index: number }) {
  const embed = parseVideoEmbed(ad.url);
  if (!embed) return null;
  const title = ad.title || (embed.shape === 'feed' ? 'Our Facebook page' : `Video ${index + 1}`);

  return (
    <figure className="video-item">
      {/* The browser loads each frame only when it is near the screen, so the page stays fast. */}
      <div className={`video-card ${embed.shape}`}>
        <iframe
          src={embed.src}
          title={title}
          loading="lazy"
          allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share"
          allowFullScreen
        />
      </div>
      {ad.title ? <figcaption>{ad.title}</figcaption> : null}
    </figure>
  );
}

/** Video ads and the Facebook page feed that staff add in the portal. */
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
