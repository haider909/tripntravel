-- Lets a signed-in person (customer or staff) edit their own name and phone.
-- There is deliberately no update policy on profiles: that would also allow
-- someone to give themselves staff access.
alter table public.profiles
  add column if not exists phone text check (char_length(phone) <= 30);

create or replace function public.update_my_profile(p_full_name text, p_phone text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Please sign in again'; end if;
  update profiles
  set full_name = nullif(left(trim(p_full_name), 100), ''),
      phone = nullif(left(trim(p_phone), 30), '')
  where id = auth.uid();
  if not found then raise exception 'Profile not found'; end if;
end $$;

revoke execute on function public.update_my_profile(text, text) from public, anon;
grant execute on function public.update_my_profile(text, text) to authenticated;
notify pgrst, 'reload schema';
