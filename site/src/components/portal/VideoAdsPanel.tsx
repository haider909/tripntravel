'use client';

import React, { useEffect, useState } from 'react';
import { cleanVideoAds, MAX_VIDEO_ADS, parseVideoEmbed, type VideoAd } from '@/lib/video-ads';
import { useConfirm } from '../useConfirm';
import { refreshSite } from './refreshSite';
import type { PortalTools } from './types';

const PATH = 'site_content?key=eq.video_ads';

/** Staff add video ads here by pasting a Facebook or YouTube embed code or link. They show on the home page. */
export function VideoAdsPanel({ tools }: { tools: PortalTools }) {
  const [ads, setAds] = useState<VideoAd[] | null>(null);
  const [rowExists, setRowExists] = useState(false);
  const [problem, setProblem] = useState('');
  const [confirm, confirmDialog] = useConfirm();

  useEffect(() => {
    let live = true;
    tools
      .db<Array<{ value: unknown }>>(`${PATH}&select=value`)
      .then((rows) => {
        if (!live) return;
        setRowExists(rows.length > 0);
        setAds(cleanVideoAds(rows[0]?.value));
      })
      .catch(() => live && setAds(null));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once
  }, []);

  // The local test database has no site content table.
  if (process.env.NEXT_PUBLIC_APP_MODE === 'local') return null;

  // Resolves true only when the change was saved, so the form is kept when saving fails.
  const save = async (next: VideoAd[], message: string) => {
    let saved = false;
    await tools.run(async () => {
      if (rowExists) await tools.change(PATH, 'PATCH', { value: next, updated_at: new Date().toISOString() });
      else await tools.change('site_content', 'POST', { key: 'video_ads', value: next });
      setRowExists(true);
      setAds(next);
      await refreshSite(tools);
      tools.saved(message);
      saved = true;
    });
    return saved;
  };

  const add = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    // Without the saved list, adding could overwrite the videos already there.
    if (!ads) return setProblem('The saved videos could not be loaded. Refresh the page and try again.');
    const embed = parseVideoEmbed(String(data.get('embed') || ''));
    if (!embed) return setProblem('We could not read that. Paste the embed code or the link of a Facebook or YouTube video.');
    if (ads.some((a) => a.url === embed.src)) return setProblem('That video is already added.');
    if (ads.length >= MAX_VIDEO_ADS) return setProblem(`You can show up to ${MAX_VIDEO_ADS} videos. Remove one first.`);
    setProblem('');
    const title = String(data.get('title') || '').trim().slice(0, 80);
    void save([...ads, { url: embed.src, title }], 'Video added. The website shows it within a minute or two.').then((ok) => ok && form.reset());
  };

  const remove = async (ad: VideoAd) => {
    if (!(await confirm('Remove this video from the website?', { confirmLabel: 'Remove', danger: true }))) return;
    if (ads) await save(ads.filter((a) => a.url !== ad.url), 'Video removed.');
  };

  return (
    <details className="box coupon-panel">
      <summary>Video ads{ads ? ` (${ads.length})` : ''}</summary>
      <form className="video-add" onSubmit={add}>
        <label>
          Embed code or link (a Facebook or YouTube video, or your Facebook page)
          <textarea name="embed" required rows={3} placeholder='Paste the whole "iframe" code, the link of a video, or your page link (facebook.com/yourpage) to show its newest posts (blank if Facebook does not allow your page to be embedded)' />
        </label>
        <label>
          Name (optional)
          <input name="title" maxLength={80} placeholder="Turkey group tour" />
        </label>
        <button type="submit" className="btn">
          + Add video
        </button>
      </form>
      {problem ? (
        <p className="error" role="alert">
          {problem}
        </p>
      ) : null}
      {ads?.length ? (
        <ul className="coupon-list">
          {ads.map((ad, i) => (
            <li key={ad.url}>
              <span>
                <b>{ad.title || `Video ${i + 1}`}</b>
              </span>
              <button type="button" className="btn ghost" onClick={() => void remove(ad)}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      ) : ads ? (
        <p className="note">No videos yet.</p>
      ) : null}
      {confirmDialog}
    </details>
  );
}
