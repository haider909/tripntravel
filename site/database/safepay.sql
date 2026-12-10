-- Card payments through Safepay. Only the website's server (service role) touches this.
-- The server records each checkout it opens, and calls card_payment_paid only after
-- Safepay itself says that checkout was paid.

create table if not exists public.card_payments (
  tracker text primary key,
  booking_id uuid not null references public.bookings(id) on delete cascade,
  amount integer not null,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);

alter table public.card_payments enable row level security;
revoke all on public.card_payments from anon, authenticated;

create or replace function public.card_payment_paid(p_tracker text)
returns void language plpgsql security definer set search_path = public as $$
declare c card_payments; b bookings;
begin
  -- Marking once only, however many times Safepay tells us.
  update card_payments set paid_at = now() where tracker = p_tracker and paid_at is null returning * into c;
  if not found then return; end if;

  select * into b from bookings where id = c.booking_id for update;
  update bookings set
      status = case when status = 'pending_payment' then 'payment_review' else status end,
      payment_method = 'Card (Safepay)',
      details = jsonb_set(coalesce(details, '{}'::jsonb), '{lines}',
        coalesce(details -> 'lines', '[]'::jsonb)
          || to_jsonb(format('Paid PKR %s by card through Safepay (%s)', to_char(c.amount, 'FM999,999,999'), c.tracker)))
    where id = c.booking_id;

  -- Money arrived for a booking that was not waiting for it: staff must look.
  if b.status <> 'pending_payment' or b.amount <> c.amount then
    insert into staff_tasks (title, ref, priority, created_by)
    values ('Check card payment: ' || b.ref, b.ref, 'high', 'automatic');
  end if;
end $$;

revoke all on function public.card_payment_paid(text) from public, anon, authenticated;
grant execute on function public.card_payment_paid(text) to service_role;
