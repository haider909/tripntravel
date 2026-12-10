-- Payment details staff save once in the portal. New "Book & pay" orders show them automatically.

create table if not exists public.payment_settings (
  id boolean primary key default true check (id),
  fields jsonb not null default '{}',
  details text not null default '' check (length(details) <= 600),
  updated_at timestamptz not null default now()
);
alter table public.payment_settings enable row level security;
drop policy if exists payment_settings_staff on public.payment_settings;
create policy payment_settings_staff on public.payment_settings
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.payment_settings from anon;
grant select, insert, update on public.payment_settings to authenticated;

create or replace function public.add_payment_details()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  how text;
begin
  begin
    select details into how from payment_settings where details <> '';
    if how is null then
      select o.payment_instructions into how from booking_offers o
        where o.payment_instructions <> '' order by o.updated_at desc limit 1;
    end if;
    if how is not null then
      insert into booking_offers (booking_id, payment_instructions)
      values (new.id, how) on conflict (booking_id) do nothing;
    end if;
  exception when others then
    null; -- a problem here must never stop a customer's order
  end;
  return new;
end $$;
revoke all on function public.add_payment_details() from public, anon, authenticated;

-- Only the owner can change payment details (migration: owner_only_payment_details).
alter table public.profiles add column if not exists is_owner boolean not null default false;
-- Make someone the owner:
--   update public.profiles set is_owner = true
--   where id = (select id from auth.users where email = 'OWNER EMAIL');

create or replace function public.is_owner()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and is_admin and is_owner);
$$;
revoke all on function public.is_owner() from public, anon;
grant execute on function public.is_owner() to authenticated;

drop policy if exists payment_settings_staff on public.payment_settings;
drop policy if exists payment_settings_read on public.payment_settings;
drop policy if exists payment_settings_add on public.payment_settings;
drop policy if exists payment_settings_change on public.payment_settings;
create policy payment_settings_read on public.payment_settings
  for select to authenticated using (public.is_admin());
create policy payment_settings_add on public.payment_settings
  for insert to authenticated with check (public.is_owner());
create policy payment_settings_change on public.payment_settings
  for update to authenticated using (public.is_owner()) with check (public.is_owner());

create or replace function public.keep_owner_payment_details()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  saved text;
begin
  if public.is_admin() and not public.is_owner() then
    select details into saved from payment_settings where details <> '';
    new.payment_instructions := coalesce(saved,
      case when tg_op = 'UPDATE' then old.payment_instructions end,
      (select o.payment_instructions from booking_offers o where o.booking_id = new.booking_id),
      '');
  end if;
  return new;
end $$;
revoke all on function public.keep_owner_payment_details() from public, anon, authenticated;
drop trigger if exists owner_payment_details on public.booking_offers;
create trigger owner_payment_details before insert or update on public.booking_offers
  for each row execute function public.keep_owner_payment_details();
