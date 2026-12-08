-- Extra profile details a signed-in person can edit for themselves.
-- Only the listed keys are kept. No identity document numbers are stored.
alter table public.profiles
  add column if not exists details jsonb not null default '{}'::jsonb
  check (jsonb_typeof(details) = 'object' and pg_column_size(details) < 8000);

create or replace function public.update_my_profile_details(p_details jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Please sign in again'; end if;
  update profiles
  set details = (
    select coalesce(jsonb_object_agg(key, left(trim(value), 200)), '{}'::jsonb)
    from jsonb_each_text(p_details)
    where key in ('city', 'address', 'contact_by', 'language', 'emergency_name', 'emergency_phone')
      and trim(value) <> '')
  where id = auth.uid();
  if not found then raise exception 'Profile not found'; end if;
end $$;

revoke execute on function public.update_my_profile_details(jsonb) from public, anon;
grant execute on function public.update_my_profile_details(jsonb) to authenticated;
notify pgrst, 'reload schema';
