-- "How was our service?" goes to the customer 2 days after their trip ends, not when the booking is
-- confirmed. A job checks every day at 11am Karachi time (06:00 UTC). Needs pg_cron. Run once.

-- The last day of the trip: the return date from the booking, else departure + the package length,
-- else the departure date.
create or replace function public.trip_end_date(p_details jsonb, p_travel_date text)
returns date language plpgsql stable security definer set search_path = public as $$
declare v_line text; v_date text; v_days int; v_start date;
begin
  if jsonb_typeof(p_details -> 'lines') = 'array' then
    for v_line in select jsonb_array_elements_text(p_details -> 'lines') loop
      if v_line ~ '^Return: ' or v_line ~ '^(Holiday|Umrah): .* to ' then
        select m[1] into v_date
          from regexp_matches(v_line, '(\d{1,2} [A-Z][a-z]{2,8} \d{4})', 'g') with ordinality t(m, n)
          order by n desc limit 1;
        if v_date is not null then
          return to_date(replace(v_date, ' Sept ', ' Sep '), 'DD Mon YYYY');
        end if;
      end if;
    end loop;
  end if;
  v_start := nullif(p_travel_date, '')::date;
  if v_start is null then return null; end if;
  select substring(duration from '(\d+)\s*[Dd]ay')::int into v_days
    from products where id::text = p_details ->> 'product_id';
  return v_start + greatest(coalesce(v_days, 1) - 1, 0);
exception when others then
  return null;
end $$;

-- One row per booking that has been asked, so nobody is asked twice.
create table if not exists public.review_mails (
  booking_id uuid primary key references public.bookings (id) on delete cascade,
  sent_at timestamptz not null default now()
);
alter table public.review_mails enable row level security;
revoke all on public.review_mails from anon, authenticated;

-- Bookings confirmed before this change were already asked at confirmation.
insert into public.review_mails (booking_id)
  select id from public.bookings where status = 'confirmed' on conflict do nothing;

create or replace function public.send_due_review_mails()
returns void language plpgsql security definer set search_path = public as $$
declare r record; v_today date := (now() at time zone 'Asia/Karachi')::date;
begin
  if not public.mail_ready() then return; end if;
  for r in
    select b.id, b.ref, u.email
    from bookings b
    join auth.users u on u.id = b.user_id
    cross join lateral (select public.trip_end_date(b.details, b.travel_date::text) as ended) t
    where b.status = 'confirmed'
      and t.ended between v_today - 30 and v_today - 2
      and not exists (select 1 from reviews v where v.booking_id = b.id)
      and not exists (select 1 from review_mails s where s.booking_id = b.id)
  loop
    insert into review_mails (booking_id) values (r.id);
    perform public.email_customer(r.email, 'review_request', r.ref);
  end loop;
end $$;

revoke all on function public.trip_end_date(jsonb, text) from public, anon, authenticated;
revoke all on function public.send_due_review_mails() from public, anon, authenticated;

-- Stop asking at the moment of confirmation.
do $mig$
declare old_def text; new_def text;
begin
  old_def := pg_get_functiondef('public.trg_booking_customer_mail()'::regprocedure);
  new_def := regexp_replace(old_def,
    $re$\s*if not exists \(select 1 from reviews where booking_id = new\.id\) then\s*perform public\.email_customer\(v_to, 'review_request', new\.ref\);\s*end if;$re$, '');
  if new_def = old_def or new_def like '%review_request%' then
    raise exception 'trg_booking_customer_mail: nothing to patch';
  end if;
  execute new_def;
end $mig$;

select cron.schedule('review-after-trip', '0 6 * * *', 'select public.send_due_review_mails()');
