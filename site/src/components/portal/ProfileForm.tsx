'use client';

import { detailsFrom, memberSince, type ProfileDetails } from '@/lib/supabase';
import { AvatarPicker } from '../AvatarPicker';
import { ProfileDetailsFields } from '../ProfileDetailsFields';
import type { PortalTools } from './types';

export interface StaffProfile {
  full_name?: string;
  phone?: string;
  position?: string;
  details?: ProfileDetails;
  created_at?: string;
}

/** The signed-in person's own name, phone and details. */
export function ProfileForm({
  profile,
  userId,
  email,
  tools,
}: {
  profile: StaffProfile;
  userId: string;
  email: string;
  tools: PortalTools;
}) {
  return (
    <form
      className="box profile-card"
      onSubmit={(e) => {
        e.preventDefault();
        const v = new FormData(e.currentTarget);
        void tools.run(async () => {
          await tools.db('rpc/update_my_profile', {
            method: 'POST',
            body: {
              p_full_name: v.get('full_name'),
              p_phone: v.get('phone'),
            },
          });
          const rawDetails = Object.fromEntries(
            Array.from(v.entries()).map(([k, val]) => [k, String(val)]),
          );
          await tools.db('rpc/update_my_profile_details', {
            method: 'POST',
            body: { p_details: detailsFrom(rawDetails) },
          });
          tools.saved('Profile saved');
          await tools.redraw();
        });
      }}
    >
      <h3>My profile</h3>
      <AvatarPicker
        userId={userId}
        name={profile.full_name}
        email={email}
        extra={[
          profile.position || 'No position set',
          memberSince(profile.created_at),
        ]
          .filter(Boolean)
          .join(' · ')}
        getToken={tools.token}
      />
      <div className="two">
        <label>
          Full name
          <input
            name="full_name"
            maxLength={100}
            autoComplete="name"
            defaultValue={profile.full_name || ''}
          />
        </label>
        <label>
          Mobile / WhatsApp
          <input
            name="phone"
            type="tel"
            maxLength={30}
            autoComplete="tel"
            placeholder="03xx xxxxxxx"
            defaultValue={profile.phone || ''}
          />
        </label>
      </div>
      <ProfileDetailsFields details={profile.details} staff />
      <button className="btn" type="submit">
        Save profile
      </button>
    </form>
  );
}
