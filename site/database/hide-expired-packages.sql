-- Hides a package once every one of its departure dates has passed (Pakistan time).
-- Packages with no dates are never touched. Staff can still switch a package back on.
create or replace function public.hide_expired_packages()
returns integer
language plpgsql
security definer
set search_path to 'public'
as $function$
declare n integer;
begin
  update public.products p
     set active = false
   where p.active
     and cardinality(p.departures) > 0
     and not exists (
       select 1 from unnest(p.departures) d
        where d >= to_char((now() at time zone 'Asia/Karachi')::date, 'YYYY-MM-DD')
     );
  get diagnostics n = row_count;
  return n;
end;
$function$;

revoke all on function public.hide_expired_packages() from public, anon, authenticated;

create extension if not exists pg_cron;
-- Every day at 00:05 Pakistan time (19:05 UTC).
select cron.schedule('hide-expired-packages', '5 19 * * *', 'select public.hide_expired_packages()');
