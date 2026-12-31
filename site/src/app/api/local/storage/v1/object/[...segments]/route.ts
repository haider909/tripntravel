import fs from 'node:fs/promises';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import sharp from 'sharp';
import { checkFileToken, getAuthFromRequest, signFileToken } from '@/lib/local-auth';
import { resolveUploadDir } from '@/lib/local-db';
import { can } from '@/lib/staff-roles';

const ALLOWED_BUCKETS = new Set(['documents', 'media', 'staff-chat']);

// documents and media hold customer papers and package pictures only; staff chat takes any file type
// (it is always served as a download, never rendered). Sizes match what the screens already allow.
const STRICT_EXTENSIONS = new Set(['.pdf', '.jpg', '.jpeg', '.png', '.webp', '.gif']);
const MAX_BYTES: Record<string, number> = {
  documents: 10 * 1024 * 1024,
  media: 10 * 1024 * 1024,
  'staff-chat': 50 * 1024 * 1024,
};

const MIME_BY_EXT: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

function safeJoin(root: string, ...parts: string[]): string | null {
  let cleaned: string[];
  try {
    cleaned = parts.map((p) => decodeURIComponent(p));
  } catch {
    return null;
  }
  if (cleaned.some((p) => !p || p === '.' || p === '..' || p.includes('..') || p.includes('/') || p.includes('\\'))) {
    return null;
  }
  const resolved = path.resolve(root, ...cleaned);
  if (!resolved.startsWith(path.resolve(root) + path.sep) && resolved !== path.resolve(root)) {
    return null;
  }
  return resolved;
}

function canAccessBucketPath(
  auth: ReturnType<typeof getAuthFromRequest>,
  bucket: string,
  objectParts: string[],
): boolean {
  if (bucket === 'media') return true;
  if (!auth) return false;
  if (bucket === 'staff-chat') return auth.isAdmin;
  if (objectParts[0] === auth.id || can(auth, 'bookings')) return true;
  // Those who only check payments open the receipts, not the passports and tickets.
  return can(auth, 'payments') && objectParts.length === 3 && objectParts[1] === 'receipts';
}

/**
 * The 600px copy of a package picture for phones (?w=600). Made the first time it is asked for and kept in
 * media-small, so pictures uploaded earlier have one too. Null when it cannot be made: the full picture is sent.
 */
async function smallPicture(uploadRoot: string, filePath: string): Promise<Buffer | null> {
  const mediaRoot = path.join(uploadRoot, 'media');
  const copy = `${path.join(uploadRoot, 'media-small', path.relative(mediaRoot, filePath))}.webp`;
  const kept = await fs.readFile(copy).catch(() => null);
  if (kept) return kept;
  try {
    const made = await sharp(await fs.readFile(filePath)).rotate().resize({ width: 600, withoutEnlargement: true }).webp({ quality: 78 }).toBuffer();
    await fs.mkdir(path.dirname(copy), { recursive: true });
    // Written under another name first, so a visitor never gets half a picture.
    const part = `${copy}.${process.pid}-${Date.now()}`;
    await fs.writeFile(part, made);
    await fs.rename(part, copy);
    return made;
  } catch {
    return null;
  }
}

const MAX_CUSTOMER_FILES = 150;

/** How many files a customer has uploaded (photos and receipts, not the tickets staff add). */
async function countCustomerFiles(dir: string): Promise<number> {
  let n = 0;
  for (const folder of ['avatar', 'receipts']) n += (await fs.readdir(path.join(dir, folder)).catch(() => [])).length;
  return n;
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ segments: string[] }> },
) {
  const { segments } = await context.params;
  const uploadRoot = resolveUploadDir();

  // /object/public/media/... or /object/authenticated/<bucket>/...
  const mode = segments[0];
  if (mode !== 'public' && mode !== 'authenticated' && mode !== 'sign') {
    return NextResponse.json({ message: 'Not found' }, { status: 404 });
  }
  const bucket = segments[1];
  const objectParts = segments.slice(2);
  if (!ALLOWED_BUCKETS.has(bucket) || !objectParts.length) {
    return NextResponse.json({ message: 'Not found' }, { status: 404 });
  }

  if (mode === 'sign') {
    // A signed link: the address itself proves it (only for the documents bucket).
    const exp = Number(req.nextUrl.searchParams.get('exp'));
    if (bucket !== 'documents' || !checkFileToken(`${bucket}/${objectParts.join('/')}`, exp, req.nextUrl.searchParams.get('token') || '')) {
      return NextResponse.json({ message: 'This link is not valid or has expired' }, { status: 403 });
    }
  } else if (mode === 'authenticated') {
    const auth = getAuthFromRequest(req);
    if (!canAccessBucketPath(auth, bucket, objectParts)) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: auth ? 403 : 401 });
    }
  } else if (bucket !== 'media') {
    return NextResponse.json({ message: 'Forbidden' }, { status: 403 });
  }

  const filePath = safeJoin(uploadRoot, bucket, ...objectParts);
  if (!filePath) return NextResponse.json({ message: 'Invalid path' }, { status: 400 });

  try {
    let ext = path.extname(filePath).toLowerCase();
    let data: Buffer | null = null;
    if (mode === 'public' && req.nextUrl.searchParams.get('w') === '600' && ['.webp', '.jpg', '.jpeg', '.png'].includes(ext)) {
      data = await smallPicture(uploadRoot, filePath);
      if (data) ext = '.webp';
    }
    data ??= await fs.readFile(filePath);
    const known = MIME_BY_EXT[ext];
    return new NextResponse(new Uint8Array(data), {
      status: 200,
      headers: {
        'Content-Type': known || 'application/octet-stream',
        'Cache-Control': mode === 'public' ? 'public, max-age=31536000' : 'private, no-store',
        'Referrer-Policy': 'no-referrer',
        'X-Content-Type-Options': 'nosniff',
        // Anything that is not a plain image or PDF is only ever offered as a download.
        ...(known ? {} : { 'Content-Disposition': 'attachment' }),
      },
    });
  } catch {
    return NextResponse.json({ message: 'File not found' }, { status: 404 });
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ segments: string[] }> },
) {
  const { segments } = await context.params;
  const auth = getAuthFromRequest(req);
  if (!auth) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });

  const uploadRoot = resolveUploadDir();

  // Make a signed link: POST /object/sign/<bucket>/<path...>
  if (segments[0] === 'sign' && segments.length >= 3) {
    const bucket = segments[1];
    const objectParts = segments.slice(2);
    if (bucket !== 'documents' || !canAccessBucketPath(auth, bucket, objectParts)) {
      return NextResponse.json({ message: 'Forbidden' }, { status: 403 });
    }
    const body = (await req.json().catch(() => ({}))) as { expiresIn?: number };
    const seconds = Math.min(Math.max(Number(body.expiresIn) || 3600, 60), 7 * 24 * 3600);
    const exp = Math.floor(Date.now() / 1000) + seconds;
    const key = `${bucket}/${objectParts.map((p) => decodeURIComponent(p)).join('/')}`;
    return NextResponse.json({
      signedURL: `/object/sign/${bucket}/${objectParts.join('/')}?exp=${exp}&token=${signFileToken(key, exp)}`,
    });
  }

  // List objects: POST /object/list/<bucket>
  if (segments[0] === 'list' && segments.length === 2) {
    const bucket = segments[1];
    if (!ALLOWED_BUCKETS.has(bucket)) {
      return NextResponse.json({ message: 'Bucket not found' }, { status: 404 });
    }
    const body = (await req.json().catch(() => ({}))) as { prefix?: string };
    const prefix = String(body.prefix || '');
    const prefixParts = prefix.split('/').filter(Boolean);
    // Files in direct messages are for the two people in them, so their names are never listed.
    if (bucket === 'staff-chat') return NextResponse.json({ message: 'Forbidden' }, { status: 403 });

    const mayList = bucket === 'documents' ? prefixParts[0] === auth.id || can(auth, 'bookings') : can(auth, 'packages');
    if (!mayList) {
      return NextResponse.json({ message: 'Forbidden' }, { status: 403 });
    }

    const dirPath = safeJoin(uploadRoot, bucket, ...prefixParts);
    if (!dirPath) return NextResponse.json({ message: 'Invalid prefix' }, { status: 400 });

    try {
      const entries = await fs.readdir(dirPath, { withFileTypes: true });
      return NextResponse.json(
        entries.map((entry) => ({
          id: entry.isDirectory() ? null : entry.name,
          name: entry.name,
        })),
      );
    } catch {
      return NextResponse.json([]);
    }
  }

  // Upload object: POST /object/<bucket>/<path...>
  const bucket = segments[0];
  const objectParts = segments.slice(1);
  if (!ALLOWED_BUCKETS.has(bucket) || !objectParts.length) {
    return NextResponse.json({ message: 'Invalid upload target' }, { status: 400 });
  }

  const allowed =
    bucket === 'staff-chat'
      ? auth.isAdmin
      : bucket === 'media'
        ? can(auth, 'packages')
        : objectParts[0] === auth.id || can(auth, 'bookings');
  if (!allowed) return NextResponse.json({ message: 'Forbidden' }, { status: 403 });

  // Customers add a profile photo or a receipt. Tickets come from staff only.
  if (!auth.isAdmin && (objectParts.length !== 3 || !['avatar', 'receipts'].includes(objectParts[1]))) {
    return NextResponse.json({ message: 'Forbidden' }, { status: 403 });
  }

  // In a customer's folder staff add tickets only. The receipts and the photo there are the customer's own.
  if (bucket === 'documents' && objectParts[0] !== auth.id && objectParts[1] !== 'tickets') {
    return NextResponse.json({ message: 'Forbidden' }, { status: 403 });
  }

  const filePath = safeJoin(uploadRoot, bucket, ...objectParts);
  if (!filePath) return NextResponse.json({ message: 'Invalid path' }, { status: 400 });

  const ext = path.extname(filePath).toLowerCase();
  if (bucket !== 'staff-chat' && !STRICT_EXTENSIONS.has(ext)) {
    return NextResponse.json(
      { message: 'Only PDF, JPG, PNG, WebP and GIF files can be uploaded here.' },
      { status: 415 },
    );
  }

  const maxBytes = MAX_BYTES[bucket];
  const declared = Number(req.headers.get('content-length') || 0);
  if (declared > maxBytes) {
    return NextResponse.json({ message: 'That file is too large.' }, { status: 413 });
  }
  const bytes = Buffer.from(await req.arrayBuffer());
  if (bytes.length > maxBytes) {
    return NextResponse.json({ message: 'That file is too large.' }, { status: 413 });
  }
  // Never keep half a file: what arrived must be as long as what was sent.
  if (declared && bytes.length < declared) {
    return NextResponse.json({ message: 'The file did not arrive complete. Please send it again.' }, { status: 400 });
  }
  if (!auth.isAdmin && (await countCustomerFiles(path.join(uploadRoot, 'documents', auth.id))) >= MAX_CUSTOMER_FILES) {
    return NextResponse.json({ message: 'You have too many files. Please message us.' }, { status: 400 });
  }
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  try {
    // A customer can never replace a file that is already there, such as a receipt they sent before.
    await fs.writeFile(filePath, bytes, { flag: auth.isAdmin ? 'w' : 'wx' });
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
    return NextResponse.json({ message: 'That file already exists.' }, { status: 409 });
  }
  return NextResponse.json({ Key: `${bucket}/${objectParts.join('/')}` }, { status: 200 });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ segments: string[] }> },
) {
  const { segments } = await context.params;
  if (segments.length !== 1 || !ALLOWED_BUCKETS.has(segments[0])) {
    return NextResponse.json({ message: 'Bucket not found' }, { status: 404 });
  }
  const bucket = segments[0];
  const auth = getAuthFromRequest(req);
  if (!auth) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });

  const body = (await req.json().catch(() => ({}))) as { prefixes?: string[] };
  const prefixes = Array.isArray(body.prefixes) ? body.prefixes : [];
  const uploadRoot = resolveUploadDir();

  for (const p of prefixes) {
    const parts = String(p).split('/').filter(Boolean);
    if (!parts.length) continue;
    if (!auth.isOwner && (bucket !== 'documents' || parts[0] !== auth.id)) {
      return NextResponse.json({ message: 'Forbidden' }, { status: 403 });
    }
    // Receipts and tickets are records of a booking: customers and staff can only remove their own profile photo.
    if (!auth.isOwner && (parts.length !== 3 || parts[1] !== 'avatar')) {
      return NextResponse.json({ message: 'Forbidden' }, { status: 403 });
    }
    const target = safeJoin(uploadRoot, bucket, ...parts);
    if (target) {
      // Single files only: never a whole folder.
      await fs.rm(target, { force: true }).catch(() => {});
      if (bucket === 'media') {
        const small = path.join(uploadRoot, 'media-small', path.relative(path.join(uploadRoot, 'media'), target));
        await fs.rm(`${small}.webp`, { force: true }).catch(() => {});
      }
    }
  }
  return NextResponse.json([]);
}
