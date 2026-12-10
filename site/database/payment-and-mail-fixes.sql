-- Bug fixes: card payment amounts, buy-now checks, staff digest, unsubscribe,
-- account deletion and the "order placed" email.

-- A card payment only moves a booking on when it paid the current price.
create or replace function public.card_payment_paid(p_tracker text)
returns void language plpgsql security definer set search_path = public as $$
declare c card_payments; b bookings;
begin
  -- Marking once only, however many times Safepay tells us.
  update card_payments set paid_at = now() where tracker = p_tracker and paid_at is null returning * into c;
  if not found then return; end if;

  select * into b from bookings where id = c.booking_id for update;
  update bookings set
      status = case when status = 'pending_payment' and amount = c.amount then 'payment_review' else status end,
      payment_method = 'Card (Safepay)',
      details = jsonb_set(coalesce(details, '{}'::jsonb), '{lines}',
        coalesce(details -> 'lines', '[]'::jsonb)
          || to_jsonb(format('Paid PKR %s by card through Safepay (%s)', to_char(c.amount, 'FM999,999,999'), c.tracker)))
    where id = c.booking_id;

  -- Money arrived for a booking that was not waiting for it, or the wrong amount: staff must look.
  if b.status <> 'pending_payment' or b.amount <> c.amount then
    insert into staff_tasks (title, ref, priority, created_by)
    values ('Check card payment: ' || b.ref, b.ref, 'high', 'automatic');
  end if;
end $$;

-- The price cannot be changed once money has been paid towards the booking.
create or replace function public.choose_option(p_booking uuid, p_index int)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_price int;
begin
  perform 1 from bookings
    where id = p_booking and user_id = auth.uid() and status in ('quote_requested', 'pending_payment')
    for update;
  if not found then raise exception 'This booking cannot be changed'; end if;
  if exists (select 1 from card_payments where booking_id = p_booking and paid_at is not null) then
    raise exception 'This booking already has a card payment. Please message us to change it';
  end if;

  select (options -> p_index ->> 'price')::int into v_price from booking_offers where booking_id = p_booking;
  if v_price is null or v_price <= 0 or p_index < 0 then raise exception 'That option is not available'; end if;

  update bookings set amount = v_price, status = 'pending_payment' where id = p_booking;
  update booking_offers set chosen = p_index, updated_at = now() where booking_id = p_booking;
end $$;

-- Buying a package: the price, the date and the room are checked here, not trusted from the browser.
create or replace function public.price_booking()
returns trigger language plpgsql security definer set search_path = public as $$
declare p products; v_lines jsonb;
begin
  if new.product_type in ('flight', 'hotel', 'custom') then
    new.amount := 0; new.status := 'quote_requested';
  else
    select * into p from products where id = (new.details->>'product_id')::uuid and active;
    if p.id is null then raise exception 'Package not available'; end if;
    if coalesce(cardinality(p.departures), 0) > 0 and not public.is_admin() then
      if new.travel_date is null
        or not (new.travel_date::text = any(p.departures))
        or new.travel_date::date < (now() at time zone 'Asia/Karachi')::date then
        raise exception 'That departure date is not available';
      end if;
    end if;
    new.amount := p.price * greatest(new.travellers, 1); new.product_title := p.title; new.product_type := p.type;
    new.status := 'pending_payment';

    -- The online price is for a sharing room only.
    if p.type = 'umrah' and not public.is_admin() then
      select coalesce(jsonb_agg(l order by n), '[]'::jsonb) into v_lines
        from jsonb_array_elements_text(coalesce(new.details -> 'lines', '[]'::jsonb)) with ordinality t(l, n)
        where l not like 'Room:%';
      new.details := jsonb_set(new.details, '{lines}', v_lines || to_jsonb('Room: Sharing'::text));
    end if;
  end if;
  return new;
end $$;

-- Unsubscribing also retires the old link, so it cannot subscribe the address again.
create or replace function public.unsubscribe_newsletter(p_token uuid)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  update newsletter_subscribers set active = false, confirmed = false, token = gen_random_uuid()
    where token = p_token;
  return found;
end $$;

-- An account with a payment being checked, or a trip still to come, cannot be deleted.
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); v_email text;
begin
  if uid is null then raise exception 'not signed in'; end if;
  if public.is_admin() then raise exception 'Staff accounts are removed in Supabase'; end if;
  if exists (
    select 1 from bookings where user_id = uid and (
      status = 'payment_review'
      or (status = 'confirmed' and travel_date::date >= (now() at time zone 'Asia/Karachi')::date))
  ) then
    raise exception 'You have a booking in progress';
  end if;
  select lower(email) into v_email from auth.users where id = uid;
  delete from documents where user_id = uid;
  delete from bookings where user_id = uid;
  if v_email is not null then delete from quote_requests where lower(email) = v_email; end if;
  delete from auth.users where id = uid;
end $$;

-- The staff "all to-dos done" email still looked for the old mail service.
do $do$
declare def text; fixed text;
begin
  def := pg_get_functiondef('public.trg_tasks_digest()'::regprocedure);
  fixed := replace(def,
    $$select exists (select 1 from mail_settings where key = 'customer_mail_url' and value <> '') into v_has_url;$$,
    'v_has_url := public.mail_ready();');
  if fixed <> def then execute fixed; end if;
end $do$;

-- A bought package is waiting for payment, so its first email must not say nothing is charged.
do $do$
declare def text; fixed text;
begin
  def := pg_get_functiondef('public.email_customer(text,text,text,text,text)'::regprocedure);
  if position('order_placed' in def) = 0 then
    fixed := replace(def, $$when 'price_ready' then$$,
      $$when 'order_placed' then
      v_subject := 'Your order ' || p_ref; v_head := 'We have your order';
      v_msg := 'Thank you. Open My account to see how to pay. Your booking is confirmed once the payment is checked.';
    when 'price_ready' then$$);
    execute fixed;
  end if;

  def := pg_get_functiondef('public.trg_booking_customer_mail()'::regprocedure);
  fixed := replace(def,
    $$perform public.email_customer(v_to, 'received', new.ref);$$,
    $$perform public.email_customer(v_to, case when new.status = 'pending_payment' then 'order_placed' else 'received' end, new.ref);$$);
  if fixed <> def then execute fixed; end if;
end $do$;
