-- Emails the customer a receipt when a paid booking is confirmed.
-- Needs customer-alerts.sql and digest-and-newsletter.sql (send_mail) first.
create or replace function public.trg_booking_receipt()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_to text; v_msg text;
begin
  begin
    select email into v_to from auth.users where id = new.user_id;
    v_msg := concat_ws(E'\n',
      'Thank you for your payment. Here is your receipt.',
      '',
      'Booking: ' || new.product_title,
      'Name: ' || nullif(new.lead_name, ''),
      'Travel date: ' || to_char(nullif(new.travel_date::text, '')::date, 'DD Mon YYYY'),
      'Travellers: ' || new.travellers,
      'Paid by: ' || nullif(new.payment_method, ''),
      'Date: ' || to_char(now() at time zone 'Asia/Karachi', 'DD Mon YYYY'),
      '',
      'Total paid: PKR ' || to_char(new.amount, 'FM999,999,999'));
    perform public.send_mail(v_to, 'Your receipt ' || new.ref, 'Payment receipt', v_msg,
      'View or print receipt', 'https://tripntravel.pk/account/', new.ref, false,
      'Keep this email as your proof of payment.');
  exception when others then
    null; -- an email problem must never stop a staff update
  end;
  return new;
end $$;
revoke all on function public.trg_booking_receipt() from public, anon, authenticated;

drop trigger if exists booking_receipt_mail on public.bookings;
create trigger booking_receipt_mail after update of status on public.bookings
  for each row when (new.status = 'confirmed' and old.status is distinct from 'confirmed' and new.amount > 0)
  execute function public.trg_booking_receipt();
