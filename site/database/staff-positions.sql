-- A staff member's job title. It is a label only: access is still set by is_admin.
alter table public.profiles
  add column if not exists position text check (char_length(position) <= 60);
notify pgrst, 'reload schema';
