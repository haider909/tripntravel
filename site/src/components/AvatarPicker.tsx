'use client';

import React, { useEffect, useRef, useState } from 'react';
import { deleteAvatars, fetchFileBlob, listAvatars, prepareAvatarBlob, uploadFile } from '@/lib/files';
import { initialsFor, plainError } from '@/lib/supabase';

const TYPES = ['image/jpeg', 'image/png', 'image/webp'];

interface AvatarPickerProps {
  userId: string;
  name?: string | null;
  email: string;
  extra?: string;
  getToken: () => Promise<string>;
}

export function AvatarPicker({ userId, name, email, extra, getToken }: AvatarPickerProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');

  useEffect(() => {
    let active = true;
    let currentUrl: string | null = null;

    (async () => {
      const token = await getToken();
      const [latest] = await listAvatars(token, userId);
      if (!latest || !active) return;
      const blob = await fetchFileBlob(token, latest);
      if (!active) return;
      currentUrl = URL.createObjectURL(blob);
      setPhotoUrl(currentUrl);
    })().catch(() => {
      // keep initials if photo cannot load
    });

    return () => {
      active = false;
      if (currentUrl) URL.revokeObjectURL(currentUrl);
    };
  }, [userId, getToken]);

  const changePhoto = async (picture: File | null) => {
    setStatus('Saving photo…');
    setBusy(true);
    try {
      const blob = picture ? await prepareAvatarBlob(picture) : null;
      const token = await getToken();
      const old = await listAvatars(token, userId);
      if (blob) {
        const ext = blob.type === 'image/webp' ? 'webp' : 'png';
        await uploadFile(token, `${userId}/avatar/${Date.now()}.${ext}`, blob);
      }
      if (old.length) await deleteAvatars(token, old);
      setPhotoUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return blob ? URL.createObjectURL(blob) : null;
      });
      setStatus(blob ? 'Photo saved.' : 'Photo removed.');
    } catch (e) {
      setStatus(plainError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="profile-head">
      <button
        type="button"
        className="avatar-pick"
        title="Change photo"
        aria-label="Change profile photo"
        disabled={busy}
        onClick={() => fileRef.current?.click()}
      >
        <span className="avatar">
          {photoUrl ? <img src={photoUrl} alt="Your profile photo" /> : initialsFor(name, email)}
        </span>
        <span className="avatar-edit" aria-hidden="true">
          ✎
        </span>
      </button>
      <div>
        <b>{name || 'Add your name'}</b>
        <span>{email}</span>
        {extra ? <span>{extra}</span> : null}
        {photoUrl ? (
          <button
            type="button"
            className="textlink mini"
            disabled={busy}
            onClick={() => changePhoto(null)}
          >
            Remove photo
          </button>
        ) : null}
        <span role="status">{status}</span>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept={TYPES.join(',')}
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void changePhoto(f);
          e.target.value = '';
        }}
      />
    </div>
  );
}
