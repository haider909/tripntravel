-- Run after safepay.sql and payment-and-mail-fixes.sql.
-- Card payments can come through PayPro too, so the booking names the right company.

create or replace function public.card_payment_paid(p_tracker text)
returns void language plpgsql security definer set search_path = public as $$
declare c card_payments; b bookings; v_by text;
begin
  -- Marking once only, however many times we are told.
  update card_payments set paid_at = now() where tracker = p_tracker and paid_at is null returning * into c;
  if not found then return; end if;

  -- PayPro's trackers start with pp_.
  v_by := case when c.tracker like 'pp\_%' then 'PayPro' else 'Safepay' end;

  select * into b from bookings where id = c.booking_id for update;
  update bookings set
      status = case when status = 'pending_payment' and amount = c.amount then 'payment_review' else status end,
      payment_method = format('Card (%s)', v_by),
      details = jsonb_set(coalesce(details, '{}'::jsonb), '{lines}',
        coalesce(details -> 'lines', '[]'::jsonb)
          || to_jsonb(format('Paid PKR %s by card through %s (%s)', to_char(c.amount, 'FM999,999,999'), v_by, c.tracker)))
    where id = c.booking_id;

  -- Money arrived for a booking that was not waiting for it, or the wrong amount: staff must look.
  if b.status <> 'pending_payment' or b.amount <> c.amount then
    insert into staff_tasks (title, ref, priority, created_by)
    values ('Check card payment: ' || b.ref, b.ref, 'high', 'automatic');
  end if;
end $$;
