// Package pictures: shrunk in the browser, then stored in the public "media" bucket.
import { SUPABASE_URL } from './config.js';
import { upload } from './files.js';

const TYPES = ['image/jpeg', 'image/png', 'image/webp'];

// Returns the picture's public address. token() gives a fresh staff sign-in.
export async function uploadPicture(token, file) {
  if (!TYPES.includes(file.type)) throw new Error('Use a JPG, PNG or WebP picture.');
  // Phone photos are large; 1200 pixels wide is plenty for a card.
  const image = await createImageBitmap(file).catch(() => { throw new Error('That picture could not be opened.'); });
  const scale = Math.min(1, 1200 / image.width);
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(image.width * scale), height: Math.round(image.height * scale) });
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  const small = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.82));
  if (!small) throw new Error('That picture could not be prepared.');
  if (small.size > 5 * 1024 * 1024) throw new Error('That picture is too large.');
  // Some browsers cannot make WebP and give PNG instead.
  const path = `packages/${crypto.randomUUID()}.${small.type === 'image/webp' ? 'webp' : 'png'}`;
  await upload(await token(), path, small, 'media');
  return `${SUPABASE_URL}/storage/v1/object/public/media/${path}`;
}
