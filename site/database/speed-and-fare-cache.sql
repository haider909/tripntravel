-- Faster lookups, faster row security, and a flight-price cache shared by every server copy.

create index if not exists bookings_user_id_idx on public.bookings (user_id);
create index if not exists card_payments_booking_id_idx on public.card_payments (booking_id);
create index if not exists documents_user_id_idx on public.documents (user_id);
create index if not exists reviews_user_id_idx on public.reviews (user_id);

-- Same rules as before. "(select auth.uid())" is worked out once per query instead of once per row.
alter policy "customer reads own offer" on public.booking_offers
  using (exists (select 1 from public.bookings b where b.id = booking_offers.booking_id and b.user_id = (select auth.uid())));
alter policy "create own booking" on public.bookings
  with check (user_id = (select auth.uid()) and payment_method is null and receipt_path is null);
alter policy "own bookings" on public.bookings using (user_id = (select auth.uid()) or public.is_admin());
alter policy "add own documents" on public.documents with check (user_id = (select auth.uid()));
alter policy "own documents" on public.documents using (user_id = (select auth.uid()) or public.is_admin());
alter policy "own profile" on public.profiles using (id = (select auth.uid()) or public.is_admin());
alter policy "own reviews" on public.reviews using (user_id = (select auth.uid()));
alter policy "staff read chat" on public.staff_messages
  using (public.is_admin() and (room = 'team' or lower((select auth.jwt()) ->> 'email') = any (string_to_array(substr(room, 4), '|'))));
alter policy "staff send chat" on public.staff_messages
  with check (public.is_admin() and sender = lower((select auth.jwt()) ->> 'email')
    and (room = 'team' or lower((select auth.jwt()) ->> 'email') = any (string_to_array(substr(room, 4), '|'))));
alter policy "staff write own presence" on public.staff_presence
  using (public.is_admin() and email = lower((select auth.jwt()) ->> 'email'))
  with check (public.is_admin() and email = lower((select auth.jwt()) ->> 'email'));

-- Flight prices already looked up. Only the server (service key) can read or write it.
create table if not exists public.fare_cache (
  search text primary key,
  fares jsonb not null,
  fetched_at timestamptz not null default now()
);
create index if not exists fare_cache_fetched_at_idx on public.fare_cache (fetched_at);
alter table public.fare_cache enable row level security;
revoke all on public.fare_cache from anon, authenticated;
