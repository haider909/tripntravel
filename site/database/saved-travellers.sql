-- Family members a customer books for often, with the passport expiry date so they can be reminded.
-- No passport or identity numbers are stored.
create table if not exists public.saved_travellers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(trim(name)) between 2 and 80),
  passport_expiry date,
  created_at timestamptz not null default now()
);
create index if not exists saved_travellers_user_id_idx on public.saved_travellers (user_id);

alter table public.saved_travellers enable row level security;
revoke all on public.saved_travellers from anon, authenticated;
grant select, insert, delete on public.saved_travellers to authenticated;

drop policy if exists "own travellers" on public.saved_travellers;
create policy "own travellers" on public.saved_travellers for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Twenty is plenty for a family, and stops the table being filled up.
create or replace function public.limit_saved_travellers()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from saved_travellers where user_id = new.user_id) >= 20 then
    raise exception 'You can save up to 20 travellers';
  end if;
  return new;
end $$;
revoke all on function public.limit_saved_travellers() from public, anon, authenticated;

drop trigger if exists limit_saved_travellers on public.saved_travellers;
create trigger limit_saved_travellers before insert on public.saved_travellers
  for each row execute function public.limit_saved_travellers();
notify pgrst, 'reload schema';
