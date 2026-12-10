-- Emails customers about their requests and bookings through a Krosyn connector.
-- Needs pg_net (already on if email-alerts.sql was run). Nothing secret is stored in this file:
-- after running it, add the connector URL and token once (see the end of this file).
-- Until the URL is set, no email is sent and nothing else changes.
-- Each email links to https://tripntravel.pk/notice/?e=<event>&ref=<ref> (a themed landing page).
-- The e-ticket link is a 7 day signed link created by the staff portal when the ticket is uploaded.
-- A mail problem must never stop a customer's request or a staff update, so every send is wrapped.

create table if not exists public.mail_settings (key text primary key, value text not null);
alter table public.mail_settings enable row level security;
revoke all on public.mail_settings from anon, authenticated;

create or replace function public.email_customer(
  p_to text, p_event text, p_ref text, p_note text default null, p_link text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_subject text; v_head text; v_msg text; v_btn text := 'Open My account';
  v_url text := 'https://tripntravel.pk/notice/?e=' || p_event || '&ref=' || p_ref;
  v_alert boolean; v_mail_url text; v_mail_token text;
begin
  select value into v_mail_url from public.mail_settings where key = 'customer_mail_url';
  select value into v_mail_token from public.mail_settings where key = 'customer_mail_token';
  if v_mail_url is null or v_mail_url = '' then return; end if;
  if p_to is null or p_to !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then return; end if;
  case p_event
    when 'received' then
      v_subject := 'We have your request ' || p_ref; v_head := 'We have your request';
      v_msg := 'Thank you. Our team is checking availability and will come back to you with the details. Nothing is charged until you confirm.';
    when 'price_ready' then
      v_subject := 'Your price is ready ' || p_ref; v_head := 'Your price is ready';
      v_msg := 'We have added the options for your booking. Open My account to compare them, choose one and pay by bank transfer.';
    when 'payment_received' then
      v_subject := 'We got your payment receipt ' || p_ref; v_head := 'We are checking your payment';
      v_msg := 'Your receipt is with our team. We will confirm your booking as soon as the payment is checked.';
    when 'confirmed' then
      v_subject := 'Booking confirmed ' || p_ref; v_head := 'Your booking is confirmed';
      v_msg := case when p_link is null
        then 'Everything is booked. We will email you again as soon as your e-ticket is ready. It will also appear in My account.'
        else 'Everything is booked. Your e-ticket is ready. Open it to download or print it. The link works for 7 days, and you can always download it again in My account.' end;
      if p_link is not null then v_btn := 'View your e-ticket'; v_url := p_link; end if;
    when 'ticket_ready' then
      v_subject := 'Your e-ticket is ready ' || p_ref; v_head := 'Your e-ticket is ready';
      v_msg := 'Open it to download or print it. The link works for 7 days, and you can always download it again in My account.';
      if p_link is not null then v_btn := 'View your e-ticket'; v_url := p_link; end if;
    when 'cancelled' then
      v_subject := 'Booking cancelled ' || p_ref; v_head := 'Your booking was cancelled';
      v_msg := 'This booking is now cancelled. If you did not expect this, please message us right away.';
    when 'refund_received' then
      v_subject := 'We have your refund request ' || p_ref; v_head := 'We have your refund request';
      v_msg := 'Our team will review it and contact you before anything is returned. Refunds depend on airline, hotel or visa rules and can include fees.';
      v_btn := 'Track your request';
    when 'refund_done' then
      v_subject := 'Your refund has been processed ' || p_ref; v_head := 'Your refund has been processed';
      v_msg := 'We have sent your refund. Bank transfers usually show up within a few working days.';
      v_btn := 'Track your request';
    when 'refund_declined' then
      v_subject := 'About your refund request ' || p_ref; v_head := 'About your refund request';
      v_msg := 'We could not approve this refund request as sent. Message us and we will explain and look at other options.';
      v_btn := 'Track your request';
    when 'flight_delayed', 'flight_cancelled', 'flight_changed' then
      v_subject := case p_event when 'flight_delayed' then 'Flight delayed ' when 'flight_cancelled' then 'Flight cancelled ' else 'Flight schedule changed ' end || p_ref;
      v_head := case p_event when 'flight_delayed' then 'Your flight is delayed' when 'flight_cancelled' then 'Your flight was cancelled' else 'Your flight schedule changed' end;
      v_msg := coalesce(p_note, 'The details are in My account.');
    else return;
  end case;

  v_alert := p_event in ('cancelled','refund_declined','flight_delayed','flight_cancelled','flight_changed');
  begin
    perform net.http_post(
      url := v_mail_url,
      headers := jsonb_build_object('Content-Type', 'application/json', 'X-Secret-Token', coalesce(v_mail_token, '')),
      body := jsonb_build_object('to', p_to, 'event', p_event, 'ref', p_ref, 'subject', v_subject,
        'headline', v_head, 'message', v_msg, 'button_text', v_btn, 'button_url', v_url,
        'label', case when v_alert then 'Important update' else 'TripnTravel update' end,
        'accent', case when v_alert then '#D64545' else '#F5D000' end,
        'accent_soft', case when v_alert then '#FDE3E3' else '#FFF3B0' end));
  exception when others then
    null;
  end;
end $$;

revoke all on function public.email_customer(text, text, text, text, text) from public, anon, authenticated;

-- Bookings: received, confirmed, cancelled, receipt, flight notices.
create or replace function public.trg_booking_customer_mail()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_to text; v_link text;
begin
  select email into v_to from auth.users where id = new.user_id;
  v_link := coalesce(new.details -> 'ticket_link' ->> 'page', new.details -> 'ticket_link' ->> 'url');
  if tg_op = 'INSERT' then
    perform public.email_customer(v_to, 'received', new.ref);
  else
    if new.status is distinct from old.status then
      if new.status = 'payment_review' then perform public.email_customer(v_to, 'payment_received', new.ref);
      elsif new.status = 'confirmed' then
        perform public.email_customer(v_to, 'confirmed', new.ref, null, v_link);
      elsif new.status = 'cancelled' then perform public.email_customer(v_to, 'cancelled', new.ref);
      end if;
    -- Ticket added or replaced after the booking was already confirmed.
    elsif new.status = 'confirmed' and v_link is not null
      and (new.details -> 'ticket_link') is distinct from (old.details -> 'ticket_link') then
      perform public.email_customer(v_to, 'ticket_ready', new.ref, null, v_link);
    end if;
    if (new.details -> 'notice') is not null and (new.details -> 'notice') is distinct from (old.details -> 'notice') then
      perform public.email_customer(v_to, new.details -> 'notice' ->> 'kind', new.ref, new.details -> 'notice' ->> 'message');
    end if;
  end if;
  return new;
end $$;

create trigger customer_mail_booking_new after insert on public.bookings
  for each row execute function public.trg_booking_customer_mail();
create trigger customer_mail_booking_update after update on public.bookings
  for each row execute function public.trg_booking_customer_mail();

-- Staff sent flight options or a price: "price ready".
create or replace function public.trg_offer_customer_mail()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_to text; v_ref text;
begin
  if jsonb_array_length(new.options) > 0 and new.chosen is null
     and (tg_op = 'INSERT' or new.options is distinct from old.options) then
    select u.email, b.ref into v_to, v_ref from bookings b join auth.users u on u.id = b.user_id where b.id = new.booking_id;
    perform public.email_customer(v_to, 'price_ready', v_ref);
  end if;
  return new;
end $$;

create trigger customer_mail_offer after insert or update on public.booking_offers
  for each row execute function public.trg_offer_customer_mail();

-- Requests (guests and refunds): only when the customer left an email.
create or replace function public.trg_request_customer_mail()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform public.email_customer(new.email, case when new.service = 'Refund' then 'refund_received' else 'received' end, new.ref);
  elsif new.service = 'Refund' and new.status is distinct from old.status then
    if new.status = 'completed' then perform public.email_customer(new.email, 'refund_done', new.ref);
    elsif new.status = 'cancelled' then perform public.email_customer(new.email, 'refund_declined', new.ref);
    end if;
  end if;
  return new;
end $$;

create trigger customer_mail_request_new after insert on public.quote_requests
  for each row execute function public.trg_request_customer_mail();
create trigger customer_mail_request_update after update on public.quote_requests
  for each row execute function public.trg_request_customer_mail();

-- Trigger functions are internal only.
revoke all on function public.trg_booking_customer_mail() from public, anon, authenticated;
revoke all on function public.trg_offer_customer_mail() from public, anon, authenticated;
revoke all on function public.trg_request_customer_mail() from public, anon, authenticated;

-- Turn emails on (run once in the SQL Editor with the real values; never save them in this file):
-- insert into public.mail_settings values ('customer_mail_url', 'PASTE_KROSYN_CUSTOMER_URL'), ('customer_mail_token', 'PASTE_KROSYN_SECRET_TOKEN')
--   on conflict (key) do update set value = excluded.value;
