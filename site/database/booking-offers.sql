-- Adds flight options, payment instructions and e-ticket delivery to bookings.
-- Only adds new things; no existing table, rule or function is changed.

create table public.booking_offers (
  booking_id uuid primary key references public.bookings(id) on delete cascade,
  options jsonb not null default '[]'::jsonb check (jsonb_typeof(options) = 'array'),
  payment_instructions text not null default '',
  chosen int,
  ticket_path text,
  updated_at timestamptz not null default now()
);

alter table public.booking_offers enable row level security;
revoke all on public.booking_offers from anon;
grant select, insert, update, delete on public.booking_offers to authenticated;

create policy "staff manage offers" on public.booking_offers
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "customer reads own offer" on public.booking_offers
  for select to authenticated using (
    exists (select 1 from public.bookings b where b.id = booking_id and b.user_id = auth.uid())
  );

-- A customer picks one of the staff's options. The price comes from the stored option,
-- never from the browser.
create function public.choose_option(p_booking uuid, p_index int)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_price int;
begin
  perform 1 from bookings
    where id = p_booking and user_id = auth.uid() and status in ('quote_requested', 'pending_payment')
    for update;
  if not found then raise exception 'This booking cannot be changed'; end if;

  select (options -> p_index ->> 'price')::int into v_price from booking_offers where booking_id = p_booking;
  if v_price is null or v_price <= 0 or p_index < 0 then raise exception 'That option is not available'; end if;

  update bookings set amount = v_price, status = 'pending_payment' where id = p_booking;
  update booking_offers set chosen = p_index, updated_at = now() where booking_id = p_booking;
end $$;

revoke all on function public.choose_option(uuid, int) from public, anon;
grant execute on function public.choose_option(uuid, int) to authenticated;

-- Staff may put e-tickets in a customer's private folder. Customers can already read their own folder.
create policy "staff upload customer documents" on storage.objects
  for insert to authenticated with check (bucket_id = 'documents' and public.is_admin());
