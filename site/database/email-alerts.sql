-- Tells a Krosyn connector about new work, so it can email the staff.
-- Sends only the type and reference: no names, phone numbers or documents.
-- Replace the two PASTE_ values in the Supabase SQL Editor. Do not save the real values in this file.
create extension if not exists pg_net;

create function public.notify_staff()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  begin
    perform net.http_post(
      url := 'PASTE_KROSYN_TRIGGER_URL',
      headers := jsonb_build_object('Content-Type', 'application/json', 'X-Secret-Token', 'PASTE_KROSYN_SECRET_TOKEN'),
      body := jsonb_build_object('type', tg_argv[0], 'ref', new.ref));
  exception when others then
    null; -- an alert problem must never stop a customer's request
  end;
  return new;
end $$;

create trigger notify_new_request after insert on public.quote_requests
  for each row execute function public.notify_staff('New request');

create trigger notify_new_booking after insert on public.bookings
  for each row execute function public.notify_staff('New booking');

create trigger notify_new_receipt after update on public.bookings
  for each row when (new.status = 'payment_review' and old.status is distinct from new.status)
  execute function public.notify_staff('Payment receipt');
