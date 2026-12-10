-- Optional customer photo on reviews, a staff task for each new review,
-- and an email asking for a review when a booking is confirmed.
-- Run after reviews.sql and the customer email setup.

alter table public.reviews add column if not exists photo text
  check (photo is null or (photo ~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$' and length(photo) <= 40000));
grant select (photo) on public.reviews to anon, authenticated;
grant update (photo) on public.reviews to authenticated;

drop function if exists public.submit_review(uuid, int, text);
create or replace function public.submit_review(p_booking uuid, p_rating int, p_body text, p_photo text default null)
returns void language plpgsql security definer set search_path = public as $$
declare b public.bookings; v_body text := trim(coalesce(p_body, '')); v_name text;
begin
  select * into b from bookings where id = p_booking and user_id = auth.uid() and status = 'confirmed';
  if not found then raise exception 'You can review a booking after it is confirmed'; end if;
  if p_rating is null or p_rating not between 1 and 5 then raise exception 'Choose 1 to 5 stars'; end if;
  if length(v_body) not between 10 and 600 then raise exception 'Write between 10 and 600 characters'; end if;
  -- Only the first name is published.
  v_name := coalesce(nullif(split_part(trim(coalesce(b.lead_name, '')), ' ', 1), ''), 'Customer');
  insert into reviews (user_id, booking_id, name, product_title, rating, body, photo)
    values (auth.uid(), b.id, left(v_name, 40), b.product_title, p_rating, v_body, p_photo);
  begin
    insert into staff_tasks (title, ref, priority, created_by)
      values ('Publish or hide review: ' || b.ref, b.ref, 'normal', 'automatic');
  exception when others then null;
  end;
exception when unique_violation then
  raise exception 'You have already reviewed this booking';
end $$;
revoke all on function public.submit_review(uuid, int, text, text) from public, anon;
grant execute on function public.submit_review(uuid, int, text, text) to authenticated;

-- Adds the "review_request" email and sends it when a booking is confirmed. Safe to run twice.
do $do$
declare f text;
begin
  select pg_get_functiondef('public.email_customer(text,text,text,text,text)'::regprocedure) into f;
  if f not like '%review_request%' then
    execute regexp_replace(f, '(\n\s*else return;)', E'\n    when ''review_request'' then\n      v_subject := ''How was our service? '' || p_ref; v_head := ''Tell us how it went'';\n      v_msg := ''Thank you for booking with us. Open My account, find this booking and press Rate your trip. You can add your photo too.'';\n      v_btn := ''Write a review''; v_url := ''https://tripntravel.pk/account/'';\\1');
  end if;
  select pg_get_functiondef('public.trg_booking_customer_mail()'::regprocedure) into f;
  if f not like '%review_request%' then
    execute replace(f, $a$perform public.email_customer(v_to, 'confirmed', new.ref, null, v_link);$a$,
      $a$perform public.email_customer(v_to, 'confirmed', new.ref, null, v_link);
        perform public.email_customer(v_to, 'review_request', new.ref);$a$);
  end if;
end $do$;

-- Staff only publish or hide a review; they cannot change what the customer wrote.
revoke update (name, rating, body, photo) on public.reviews from authenticated;

-- Staff can hide a customer's photo and still publish the review.
alter table public.reviews add column if not exists show_photo boolean not null default true;
alter table public.reviews add column if not exists public_photo text generated always as (case when show_photo then photo end) stored;
grant select (show_photo) on public.reviews to authenticated;
grant update (show_photo) on public.reviews to authenticated;
grant select (public_photo) on public.reviews to anon, authenticated;
revoke select (photo) on public.reviews from anon;
grant select (show_photo) on public.reviews to anon;

-- Do not ask again if the customer already reviewed this booking.
do $do$
declare f text;
begin
  select pg_get_functiondef('public.trg_booking_customer_mail()'::regprocedure) into f;
  if f not like '%from reviews where booking_id = new.id%' then
    execute replace(f, $a$perform public.email_customer(v_to, 'review_request', new.ref);$a$,
      $a$if not exists (select 1 from reviews where booking_id = new.id) then
          perform public.email_customer(v_to, 'review_request', new.ref);
        end if;$a$);
  end if;
end $do$;
