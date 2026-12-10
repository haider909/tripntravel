-- The newsletter sends itself every Monday: 4 packages, most booked first, then soonest departure.
-- Needs digest-and-newsletter.sql first.
create extension if not exists pg_cron;

create or replace function public.newsletter_top()
returns table (id uuid, title text, location text, duration text, price int, next_departure text)
language sql stable security definer set search_path = public as $$
  select p.id, p.title, p.location, p.duration, p.price, d.next_departure
  from products p
  cross join lateral (
    select min(x) as next_departure from unnest(p.departures) x
    where x > to_char(now() at time zone 'Asia/Karachi', 'YYYY-MM-DD')
  ) d
  where p.active and d.next_departure is not null
  order by (select count(*) from bookings b where b.product_title = p.title
              and b.status <> 'cancelled' and b.created_at > now() - interval '30 days') desc,
           d.next_departure, p.title
  limit 4
$$;
revoke all on function public.newsletter_top() from public, anon, authenticated;

create or replace function public.newsletter_preview()
returns table (id uuid, title text, location text, duration text, price int, next_departure text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Not allowed'; end if;
  return query select * from public.newsletter_top();
end $$;
revoke all on function public.newsletter_preview() from public, anon;
grant execute on function public.newsletter_preview() to authenticated;

create or replace function public.send_auto_newsletter()
returns int language plpgsql security definer set search_path = public as $$
declare v_lines text; v_ids text; r record; v_n int := 0;
begin
  select string_agg('- ' || title || E'\n  ' || concat_ws(' | ', nullif(location, ''), nullif(duration, ''),
           'departs ' || to_char(next_departure::date, 'DD Mon YYYY'),
           'from PKR ' || to_char(price, 'FM999,999,999')), E'\n'),
         string_agg(id::text, ',')
    into v_lines, v_ids from public.newsletter_top();
  if v_lines is null then return 0; end if;
  for r in select email, token from newsletter_subscribers where confirmed and active order by created_at limit 500 loop
    perform public.send_mail(r.email, 'Trips leaving soon from TripnTravel', 'Popular trips leaving soon', v_lines,
      'View these packages', 'https://tripntravel.pk/newsletter/?p=' || v_ids, 'OFFERS', false,
      'You subscribed on tripntravel.pk. Unsubscribe: https://tripntravel.pk/newsletter/?u=' || r.token);
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;
revoke all on function public.send_auto_newsletter() from public, anon, authenticated;

drop function if exists public.send_featured_newsletter(uuid[], text);

-- Every Monday at 11:00 in Karachi (06:00 UTC).
select cron.schedule('weekly-newsletter', '0 6 * * 1', 'select public.send_auto_newsletter()');
