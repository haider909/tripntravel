-- The business phone number, changed by the owner in the staff portal.
-- Run after payment-settings.sql and resend-mail.sql.
create table if not exists public.business_settings (
  id boolean primary key default true check (id),
  phone text not null check (phone ~ '^\+92 [0-9]{3} [0-9]{7}$'),
  updated_at timestamptz not null default now()
);
alter table public.business_settings enable row level security;
create policy business_settings_read on public.business_settings for select to anon, authenticated using (true);
create policy business_settings_add on public.business_settings for insert to authenticated with check (public.is_owner());
create policy business_settings_change on public.business_settings for update to authenticated using (public.is_owner()) with check (public.is_owner());
grant select on public.business_settings to anon, authenticated;
grant insert, update on public.business_settings to authenticated;

-- Emails show the saved number too.
do $mig$
declare d text;
begin
  d := pg_get_functiondef('public.deliver_mail(jsonb)'::regprocedure);
  if d like '%business_settings%' then return; end if;
  if d not like '%perform net.http_post(%' then raise exception 'deliver_mail not as expected'; end if;
  d := replace(d, 'perform net.http_post(',
    'select replace(replace(v_html, ''+92 333 2990779'', b.phone), ''923332990779'', regexp_replace(b.phone, ''\D'', '''', ''g''))
    into v_html from (select coalesce((select phone from business_settings), ''+92 333 2990779'') as phone) b;

  perform net.http_post(');
  execute d;
end $mig$;
