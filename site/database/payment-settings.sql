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
