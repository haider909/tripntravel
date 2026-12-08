-- Adds the visitor's name, email and chosen service to website requests (leads).
alter table public.quote_requests
  add column if not exists name text check (char_length(name) <= 100),
  add column if not exists email text check (char_length(email) <= 200),
  add column if not exists service text check (char_length(service) <= 40);
notify pgrst, 'reload schema';
