-- Coupon codes: staff create them, customers type them at checkout, the database takes the discount off.
-- Needs booking-offers.sql and discounts.sql first.
create table if not exists public.coupons (
  code text primary key check (code ~ '^[A-Z0-9]{3,20}$'),
  percent int not null check (percent between 1 and 90),
  active boolean not null default true,
  expires_on date,
  created_at timestamptz not null default now()
);
alter table public.coupons enable row level security;
revoke all on public.coupons from anon, authenticated;
grant select, insert, update, delete on public.coupons to authenticated;
drop policy if exists coupons_staff on public.coupons;
create policy coupons_staff on public.coupons for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- The percent off for a code that works today, or null. Customers cannot list the codes.
create or replace function public.check_coupon(p_code text)
returns int language sql stable security definer set search_path = public as $$
  select percent from coupons
  where code = upper(trim(p_code)) and active
    and (expires_on is null or expires_on >= (now() at time zone 'Asia/Karachi')::date)
$$;
revoke all on function public.check_coupon(text) from public, anon;
grant execute on function public.check_coupon(text) to authenticated;

-- Runs after price_booking (triggers fire in name order), so the amount is already the real price.
create or replace function public.price_coupon()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_code text; v_percent int; v_off int; v_lines jsonb;
begin
  -- Only this function may write a "Coupon" line.
  if jsonb_typeof(new.details -> 'lines') = 'array' and not public.is_admin() then
    select coalesce(jsonb_agg(l order by n), '[]'::jsonb) into v_lines
      from jsonb_array_elements_text(new.details -> 'lines') with ordinality t(l, n)
      where l not like 'Coupon %';
    new.details := jsonb_set(new.details, '{lines}', v_lines);
  end if;
  v_code := upper(trim(coalesce(new.details ->> 'coupon', '')));
  if v_code = '' or new.status <> 'pending_payment' then
    new.details := new.details - 'coupon';
    return new;
  end if;
  v_percent := public.check_coupon(v_code);
  if v_percent is null then raise exception 'That coupon code is not valid'; end if;
  v_off := round(new.amount * v_percent / 100.0);
  new.amount := new.amount - v_off;
  new.details := jsonb_set(new.details || jsonb_build_object('coupon', v_code), '{lines}',
    coalesce(new.details -> 'lines', '[]'::jsonb)
      || to_jsonb(format('Coupon %s: PKR %s off (%s%%)', v_code, to_char(v_off, 'FM999,999,999'), v_percent)));
  return new;
end $$;
revoke all on function public.price_coupon() from public, anon, authenticated;

drop trigger if exists price_coupon on public.bookings;
create trigger price_coupon before insert on public.bookings
  for each row execute function public.price_coupon();
