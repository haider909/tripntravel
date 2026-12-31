import { IS_LOCAL_MODE, localApiUrl, SITE } from './site';

const STORAGE_BASE = IS_LOCAL_MODE
  ? '/api/local/storage/v1/object'
  : `${SITE.supabaseUrl}/storage/v1/object`;

function storageUrl(rel: string): string {
  const clean = rel.startsWith('/') ? rel : `/${rel}`;
  return IS_LOCAL_MODE ? localApiUrl(STORAGE_BASE, clean) : `${STORAGE_BASE}${clean}`;
}

const DOC_TYPES: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_DOC_BYTES = 5 * 1024 * 1024;

function safePath(path: string): string {
  const parts = String(path).split('/');
  if (parts.some((p) => !p || p === '.' || p === '..')) {
    throw new Error('That file path is not valid.');
  }
  return parts.map(encodeURIComponent).join('/');
}

export function checkFile(file: File | null | undefined): string {
  if (!file) throw new Error('Choose a file first.');
  // Some computers do not say what kind of file it is; then its name does.
  const named = file.type ? '' : /\.(pdf|jpe?g|png|webp)$/i.exec(file.name)?.[1].toLowerCase().replace('jpeg', 'jpg');
  const ext = DOC_TYPES[file.type] || named;
  if (!ext) throw new Error('Use a PDF, JPG, PNG or WebP file.');
  if (!file.size) throw new Error('That file is empty. Choose it again.');
  if (file.size > MAX_DOC_BYTES) throw new Error('The file must be 5 MB or smaller.');
  return ext;
}

export async function uploadFile(
  token: string,
  path: string,
  file: Blob | File,
  bucket = 'documents',
): Promise<void> {
  const res = await fetch(storageUrl(`/${bucket}/${safePath(path)}`), {
    method: 'POST',
    headers: {
      apikey: SITE.supabaseKey,
      Authorization: 'Bearer ' + token,
      'Content-Type': file.type || 'application/octet-stream',
    },
    body: file,
  });
  if (!res.ok) throw new Error('The file could not be uploaded.');
}

// A link that works without signing in, for 7 days, so the e-ticket can be emailed.
export async function signedFileUrl(
  token: string,
  path: string,
  seconds = 7 * 24 * 3600,
  bucket = 'documents',
): Promise<string> {
  const res = await fetch(storageUrl(`/sign/${bucket}/${safePath(path)}`), {
    method: 'POST',
    headers: {
      apikey: SITE.supabaseKey,
      Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ expiresIn: seconds }),
  });
  if (!res.ok) return '';
  const { signedURL } = (await res.json()) as { signedURL?: string };
  if (!signedURL) return '';
  return IS_LOCAL_MODE ? `${window.location.origin}/api/local/storage/v1${signedURL}` : `${SITE.supabaseUrl}/storage/v1${signedURL}`;
}

async function storageJson<T = unknown>(
  token: string,
  method: string,
  path: string,
  body: unknown,
  errorMessage: string,
): Promise<T> {
  const res = await fetch(storageUrl(`/${path}`), {
    method,
    headers: {
      apikey: SITE.supabaseKey,
      Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(errorMessage);
  return (await res.json()) as T;
}

export async function removeAllCustomerFiles(token: string, userId: string): Promise<void> {
  const files: string[] = [];
  const walk = async (prefix: string): Promise<void> => {
    const items = await storageJson<Array<{ id?: string | null; name: string }>>(
      token,
      'POST',
      'list/documents',
      { prefix, limit: 1000 },
      'Your files could not be removed.',
    );
    for (const item of items) {
      if (item.id) files.push(`${prefix}/${item.name}`);
      else await walk(`${prefix}/${item.name}`);
    }
  };
  await walk(userId);
  if (files.length) {
    await storageJson(
      token,
      'DELETE',
      'documents',
      { prefixes: files },
      'Your files could not be removed.',
    );
  }
}

export async function fetchFileBlob(
  token: string,
  path: string,
  bucket = 'documents',
): Promise<Blob> {
  const res = await fetch(
    storageUrl(`/authenticated/${bucket}/${safePath(path)}`),
    {
      headers: { apikey: SITE.supabaseKey, Authorization: 'Bearer ' + token },
    },
  );
  if (!res.ok) throw new Error('The file could not be downloaded.');
  return res.blob();
}

export async function downloadFile(
  token: string,
  path: string,
  bucket = 'documents',
  name = path.split('/').pop() || 'file',
): Promise<void> {
  const blob = await fetchFileBlob(token, path, bucket);
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}

export async function listAvatars(token: string, userId: string): Promise<string[]> {
  const items = await storageJson<Array<{ id?: string | null; name: string }>>(
    token,
    'POST',
    'list/documents',
    { prefix: `${userId}/avatar`, limit: 100 },
    'The photo could not be changed. Please try again.',
  );
  return items
    .filter((i) => Boolean(i.id))
    .map((i) => i.name)
    .sort()
    .reverse()
    .map((name) => `${userId}/avatar/${name}`);
}

export async function deleteAvatars(token: string, prefixes: string[]): Promise<void> {
  await storageJson(
    token,
    'DELETE',
    'documents',
    { prefixes },
    'The photo could not be changed. Please try again.',
  );
}

export async function prepareAvatarBlob(file: File): Promise<Blob> {
  if (!IMAGE_TYPES.includes(file.type)) throw new Error('Use a JPG, PNG or WebP photo.');
  const image = await createImageBitmap(file).catch(() => {
    throw new Error('That photo could not be opened.');
  });
  const side = Math.min(image.width, image.height);
  const canvas = Object.assign(document.createElement('canvas'), { width: 320, height: 320 });
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('That photo could not be prepared.');
  ctx.drawImage(
    image,
    (image.width - side) / 2,
    (image.height - side) / 2,
    side,
    side,
    0,
    0,
    320,
    320,
  );
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.85));
  if (!blob) throw new Error('That photo could not be prepared.');
  return blob;
}

export async function uploadPackagePicture(token: () => Promise<string>, file: File): Promise<string> {
  if (!IMAGE_TYPES.includes(file.type)) throw new Error('Use a JPG, PNG or WebP picture.');
  const image = await createImageBitmap(file).catch(() => {
    throw new Error('That picture could not be opened.');
  });
  const scale = Math.min(1, 1200 / image.width);
  const canvas = Object.assign(document.createElement('canvas'), {
    width: Math.round(image.width * scale),
    height: Math.round(image.height * scale),
  });
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('That picture could not be prepared.');
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const small = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.82));
  if (!small) throw new Error('That picture could not be prepared.');
  if (small.size > MAX_DOC_BYTES) throw new Error('That picture is too large.');
  const path = `packages/${crypto.randomUUID()}.${small.type === 'image/webp' ? 'webp' : 'png'}`;
  await uploadFile(await token(), path, small, 'media');
  return storageUrl(`/public/media/${path}`);
}
