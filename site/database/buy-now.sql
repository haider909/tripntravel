-- "Buy now": the price_booking trigger already prices a package order and sets it to
-- pending_payment. This shows the customer how to pay straight away, using the payment
-- details staff last sent. Until staff have sent them once, they are sent by hand.

create or replace function public.add_payment_details()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  begin
    insert into booking_offers (booking_id, payment_instructions)
    select new.id, o.payment_instructions from booking_offers o
      where o.payment_instructions <> ''
      order by o.updated_at desc limit 1
    on conflict (booking_id) do nothing;
  exception when others then
    null; -- a problem here must never stop a customer's order
  end;
  return new;
end $$;

revoke all on function public.add_payment_details() from public, anon, authenticated;

drop trigger if exists payment_details_on_order on public.bookings;
create trigger payment_details_on_order after insert on public.bookings
  for each row when (new.status = 'pending_payment') execute function public.add_payment_details();
