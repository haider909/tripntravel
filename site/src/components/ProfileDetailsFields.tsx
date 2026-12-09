import type { ProfileDetails } from '@/lib/supabase';

interface ProfileDetailsFieldsProps {
  details?: ProfileDetails;
  staff?: boolean;
}

export function ProfileDetailsFields({ details = {}, staff = false }: ProfileDetailsFieldsProps) {
  return (
    <div className="two">
      <label>
        City
        <input
          name="city"
          defaultValue={details.city || ''}
          maxLength={200}
          autoComplete="address-level2"
          placeholder="Karachi"
        />
      </label>
      <label>
        Address (optional)
        <input
          name="address"
          defaultValue={details.address || ''}
          maxLength={200}
          autoComplete="street-address"
        />
      </label>
      {staff ? (
        <>
          <label>
            Emergency contact name
            <input
              name="emergency_name"
              defaultValue={details.emergency_name || ''}
              maxLength={200}
            />
          </label>
          <label>
            Emergency contact number
            <input
              name="emergency_phone"
              type="tel"
              defaultValue={details.emergency_phone || ''}
              maxLength={30}
            />
          </label>
        </>
      ) : (
        <>
          <label>
            How should we contact you?
            <select name="contact_by" defaultValue={details.contact_by || ''}>
              <option value="">No preference</option>
              <option value="WhatsApp">WhatsApp</option>
              <option value="Phone call">Phone call</option>
              <option value="Email">Email</option>
            </select>
          </label>
          <label>
            Preferred language
            <select name="language" defaultValue={details.language || ''}>
              <option value="">No preference</option>
              <option value="English">English</option>
              <option value="Urdu">Urdu</option>
            </select>
          </label>
        </>
      )}
    </div>
  );
}
