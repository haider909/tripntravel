// Private files in Supabase Storage: receipts and e-tickets ("documents") and chat attachments ("staff-chat").
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

const TYPES = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const MAX = 5 * 1024 * 1024;

// Paths come from the database, so refuse anything that could point outside the bucket.
const safe = (path) => {
  const parts = String(path).split('/');
  if (parts.some((p) => !p || p === '.' || p === '..')) throw new Error('That file path is not valid.');
  return parts.map(encodeURIComponent).join('/');
};

export function checkFile(file) {
  if (!file) throw new Error('Choose a file first.');
  if (!TYPES[file.type]) throw new Error('Use a PDF, JPG, PNG or WebP file.');
  if (file.size > MAX) throw new Error('The file must be 5 MB or smaller.');
  return TYPES[file.type];
}

export async function upload(token, path, file, bucket = 'documents') {
  const res = await fetch(`${SUPABASE_URL}/storage/v1/object/${bucket}/${safe(path)}`, {
    method: 'POST',
    headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + token, 'Content-Type': file.type || 'application/octet-stream' },
    body: file,
  });
  if (!res.ok) throw new Error('The file could not be uploaded.');
}

// Removes everything in a customer's own folder (used when they delete their account).
export async function removeAll(token, userId) {
  const call = async (method, path, body) => {
    const res = await fetch(`${SUPABASE_URL}/storage/v1/object/${path}`, {
      method,
      headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error('Your files could not be removed.');
    return res.json();
  };
  const files = [];
  const walk = async (prefix) => {
    for (const item of await call('POST', 'list/documents', { prefix, limit: 1000 })) {
      if (item.id) files.push(`${prefix}/${item.name}`);
      else await walk(`${prefix}/${item.name}`); // a folder
    }
  };
  await walk(userId);
  if (files.length) await call('DELETE', 'documents', { prefixes: files });
}

export async function fetchFile(token, path, bucket = 'documents') {
  const res = await fetch(`${SUPABASE_URL}/storage/v1/object/authenticated/${bucket}/${safe(path)}`, {
    headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + token },
  });
  if (!res.ok) throw new Error('The file could not be downloaded.');
  return res.blob();
}

// Always saves the file to disk; it is never opened as a page on this website.
export async function download(token, path, bucket = 'documents', name = path.split('/').pop()) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(await fetchFile(token, path, bucket));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}
