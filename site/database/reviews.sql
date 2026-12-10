-- Customer reviews. Only a customer with a confirmed booking can write one (once per booking),
-- and it shows on the website only after staff approve it.

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  booking_id uuid not null unique references public.bookings(id) on delete cascade,
  name text not null,
  product_title text,
  rating int not null check (rating between 1 and 5),
  body text not null check (length(body) between 10 and 600),
  approved boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.reviews enable row level security;

revoke all on public.reviews from anon, authenticated;
grant select (id, name, product_title, rating, body, approved, created_at) on public.reviews to anon;
grant select (id, booking_id, name, product_title, rating, body, approved, created_at) on public.reviews to authenticated;
grant update (approved) on public.reviews to authenticated;
grant delete on public.reviews to authenticated;

create policy "approved reviews are public" on public.reviews
  for select using (approved);
create policy "own reviews" on public.reviews
  for select to authenticated using (user_id = auth.uid());
create policy "staff read reviews" on public.reviews
  for select to authenticated using (public.is_admin());
create policy "staff approve reviews" on public.reviews
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "staff delete reviews" on public.reviews
  for delete to authenticated using (public.is_admin());

create or replace function public.submit_review(p_booking uuid, p_rating int, p_body text)
returns void language plpgsql security definer set search_path = public as $$
declare b public.bookings; v_body text := trim(coalesce(p_body, '')); v_name text;
begin
  select * into b from bookings where id = p_booking and user_id = auth.uid() and status = 'confirmed';
  if not found then raise exception 'You can review a booking after it is confirmed'; end if;
  if p_rating is null or p_rating not between 1 and 5 then raise exception 'Choose 1 to 5 stars'; end if;
  if length(v_body) not between 10 and 600 then raise exception 'Write between 10 and 600 characters'; end if;
  -- Only the first name is published.
  v_name := coalesce(nullif(split_part(trim(coalesce(b.lead_name, '')), ' ', 1), ''), 'Customer');
  insert into reviews (user_id, booking_id, name, product_title, rating, body)
    values (auth.uid(), b.id, left(v_name, 40), b.product_title, p_rating, v_body);
exception when unique_violation then
  raise exception 'You have already reviewed this booking';
end $$;

revoke all on function public.submit_review(uuid, int, text) from public, anon;
grant execute on function public.submit_review(uuid, int, text) to authenticated;

-- Staff can correct a review (name, stars, text).
grant update (name, rating, body) on public.reviews to authenticated;
