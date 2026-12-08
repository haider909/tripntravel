-- Staff list. Replace the placeholder names and emails, then run in Supabase > SQL Editor.
-- 1. First create each login: Authentication > Users > Add user.
-- 2. Delete any line you do not need. Every person listed gets FULL staff access.
-- Safe to run again after editing. Lines whose email has no login change nothing.
update public.profiles p
set full_name = s.full_name, position = s.position, is_admin = true
from (values
  ('manager@example.com',   'Manager Name',      'Manager'),
  ('sales@example.com',     'Sales Name',        'Sales'),
  ('ticketing@example.com', 'Ticketing Name',    'Ticketing'),
  ('visa@example.com',      'Visa Officer Name', 'Visa officer'),
  ('accounts@example.com',  'Accounts Name',     'Accounts')
) as s(email, full_name, position)
join auth.users u on lower(u.email) = lower(s.email)
where p.id = u.id
returning u.email, p.full_name, p.position;
