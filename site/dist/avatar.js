// Profile photos, kept in the person's own folder of the private "documents" bucket.
// Only that person and staff can read them. Deleting the account removes them too.
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
import { el, button, plainError } from './supabase.js';
import { upload, fetchFile } from './files.js';

const TYPES = ['image/jpeg', 'image/png', 'image/webp'];

async function storage(token, method, path, body) {
  const res = await fetch(`${SUPABASE_URL}/storage/v1/object/${path}`, {
    method,
    headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error('The photo could not be changed. Please try again.');
  return res.json();
}

// Photo paths, newest first (names are the time of upload).
async function list(token, userId) {
  const items = await storage(token, 'POST', 'list/documents', { prefix: `${userId}/avatar`, limit: 100 });
  return items.filter((i) => i.id).map((i) => i.name).sort().reverse().map((name) => `${userId}/avatar/${name}`);
}

// A square from the middle of the picture, small enough to load quickly.
async function square(file) {
  if (!TYPES.includes(file.type)) throw new Error('Use a JPG, PNG or WebP photo.');
  const image = await createImageBitmap(file).catch(() => { throw new Error('That photo could not be opened.'); });
  const side = Math.min(image.width, image.height);
  const canvas = Object.assign(document.createElement('canvas'), { width: 320, height: 320 });
  canvas.getContext('2d').drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 320, 320);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.85));
  if (!blob) throw new Error('That photo could not be prepared.');
  return blob;
}

// Turns the initials circle of a profile header into a photo picker.
// token() must give a fresh sign-in token.
export function addPhotoPicker(head, userId, token) {
  const circle = head.querySelector('.avatar');
  const initials = circle.textContent;
  const file = el('input', { type: 'file', accept: TYPES.join(','), hidden: true });
  const choose = el('button', { type: 'button', className: 'avatar-pick', title: 'Change photo', ariaLabel: 'Change profile photo', onclick: () => file.click() });
  circle.replaceWith(choose);
  choose.append(circle, el('span', { className: 'avatar-edit', ariaHidden: 'true' }, '✎'));
  circle.removeAttribute('aria-hidden');
  const status = el('span', { role: 'status' });
  const remove = button('Remove photo', () => change(null), 'textlink');
  remove.hidden = true;
  head.lastElementChild.append(remove, status);
  head.append(file);

  const show = (blob) => {
    if (!blob) {
      circle.replaceChildren(initials);
    } else {
      const img = el('img', { alt: 'Your profile photo' });
      img.onload = () => URL.revokeObjectURL(img.src);
      img.src = URL.createObjectURL(blob);
      circle.replaceChildren(img);
    }
    remove.hidden = !blob;
  };

  // picture is null to remove the photo.
  async function change(picture) {
    status.textContent = 'Saving photo…';
    choose.disabled = true;
    try {
      const blob = picture && await square(picture);
      const session = await token();
      const old = await list(session, userId);
      if (blob) await upload(session, `${userId}/avatar/${Date.now()}.${blob.type === 'image/webp' ? 'webp' : 'png'}`, blob);
      // The new photo is saved first, so a failure never leaves the person without one.
      if (old.length) await storage(session, 'DELETE', 'documents', { prefixes: old });
      show(blob);
      status.textContent = blob ? 'Photo saved.' : 'Photo removed.';
    } catch (e) {
      status.textContent = plainError(e);
    }
    choose.disabled = false;
  }
  file.onchange = () => { if (file.files[0]) change(file.files[0]); file.value = ''; };

  (async () => {
    const session = await token();
    const [latest] = await list(session, userId);
    if (latest) show(await fetchFile(session, latest));
  })().catch(() => {}); // the initials stay if the photo cannot be loaded

  return head;
}
