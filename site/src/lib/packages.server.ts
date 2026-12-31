import path from 'node:path';
import sharp from 'sharp';
import { getLocalDb, resolveUploadDir } from './local-db';
import { IS_LOCAL_MODE, SITE } from './site';
import type { PackageRecord, PackageType } from './packages';

const posterCache = new Map<string, { width: number; height: number } | null>();

async function readPosterSize(imageUrl: string | null): Promise<{ width: number; height: number } | null> {
  if (!imageUrl) return null;
  // Our own posters, or a picture staff uploaded (own-server mode).
  const uploaded = IS_LOCAL_MODE ? /^\/api\/local\/storage\/v1\/object\/public\/media\/(packages\/[\w-]+\.(?:webp|png|jpe?g))$/.exec(imageUrl)?.[1] : undefined;
  if (!uploaded && !/^\/posters\/[\w-]+\.webp$/.test(imageUrl)) return null;
  if (posterCache.has(imageUrl)) return posterCache.get(imageUrl) ?? null;
  try {
    const filePath = uploaded ? path.join(resolveUploadDir(), 'media', uploaded) : path.join(process.cwd(), 'public', imageUrl.slice(1));
    const meta = await sharp(filePath).metadata();
    const size = meta.width && meta.height ? { width: meta.width, height: meta.height } : null;
    posterCache.set(imageUrl, size);
    return size;
  } catch {
    posterCache.set(imageUrl, null);
    return null;
  }
}

function parseList(raw: string): string[] {
  try {
    return JSON.parse(raw) as string[];
  } catch {
    return [];
  }
}

/** Fetches active packages from the local SQLite database (or Supabase when configured). */
export async function fetchActivePackages(): Promise<PackageRecord[]> {
  try {
    let packages: PackageRecord[];

    if (IS_LOCAL_MODE) {
      const db = getLocalDb();
      const rows = db
        .prepare(
          'SELECT id, type, title, location, duration, price, old_price, departures, highlights, includes, image_url, seats_left, haram_distance, created_at, updated_at FROM products WHERE active = 1 ORDER BY price',
        )
        .all() as Array<{
        id: string;
        type: string;
        title: string;
        location: string;
        duration: string;
        price: number;
        old_price: number | null;
        departures: string;
        highlights: string;
        includes: string;
        image_url: string | null;
        seats_left: number | null;
        haram_distance: string | null;
        created_at: string;
        updated_at: string | null;
      }>;

      packages = rows.map((r) => ({
        id: r.id,
        type: r.type as PackageType,
        title: r.title,
        location: r.location,
        duration: r.duration,
        price: Number(r.price),
        departures: parseList(r.departures),
        highlights: parseList(r.highlights),
        includes: parseList(r.includes),
        image_url: r.image_url,
        old_price: r.old_price,
        seats_left: r.seats_left,
        haram_distance: r.haram_distance,
        created_at: r.created_at,
        updated_at: r.updated_at,
      }));
    } else {
      const res = await fetch(
        `${SITE.supabaseUrl}/rest/v1/products?select=id,type,title,location,duration,price,old_price,departures,highlights,includes,image_url,seats_left,haram_distance&active=eq.true&order=price`,
        {
          headers: { apikey: SITE.supabaseKey },
          next: { revalidate: 60 },
        },
      );
      if (!res.ok) return [];
      packages = (await res.json()) as PackageRecord[];
    }

    await Promise.all(
      packages.map(async (p) => {
        p.posterSize = await readPosterSize(p.image_url);
      }),
    );
    return packages;
  } catch {
    return [];
  }
}
