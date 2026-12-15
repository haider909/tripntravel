import { IS_LOCAL_MODE, SITE } from './site';
import { cleanVideoAds, type VideoAd } from './video-ads';

/** The video ads staff added in the portal. Empty on the local test database. */
export async function fetchVideoAds(): Promise<VideoAd[]> {
  if (IS_LOCAL_MODE) return [];
  try {
    const res = await fetch(`${SITE.supabaseUrl}/rest/v1/site_content?select=value&key=eq.video_ads`, {
      headers: { apikey: SITE.supabaseKey },
      next: { revalidate: 60 },
    });
    if (!res.ok) return [];
    const rows = (await res.json()) as Array<{ value: unknown }>;
    return cleanVideoAds(rows[0]?.value);
  } catch {
    return [];
  }
}
