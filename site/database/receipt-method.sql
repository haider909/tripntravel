-- A receipt can only be sent with one of the real ways to pay, not any text a browser makes up.
-- Run once in the Supabase SQL editor. It replaces one function and changes nothing else.

create or replace function public.submit_receipt(p_booking uuid, p_path text, p_method text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_method not in ('Bank transfer', 'JazzCash', 'Easypaisa', 'Raast') then
    raise exception 'Choose a way to pay from the list';
  end if;
  update bookings set receipt_path = p_path, payment_method = p_method, status = 'payment_review'
  where id = p_booking and user_id = auth.uid() and status = 'pending_payment'
    and p_path like auth.uid()::text || '/%';
  if not found then raise exception 'Booking cannot take a receipt'; end if;
end $$;
