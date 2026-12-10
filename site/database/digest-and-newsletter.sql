-- 1. Staff digest when every to-do is done, 2. newsletter with double opt-in (featured packages).
-- Needs customer-alerts.sql first (same mail connector and mail_settings table).
-- Until the connector URL is set in mail_settings, nothing is sent.

-- A shared sender for everything that is not a customer booking event.
create or replace function public.send_mail(
  p_to text, p_subject text, p_headline text, p_message text, p_btn text, p_url text,
  p_ref text, p_alert boolean default false, p_footer text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_url text; v_token text;
begin
  select value into v_url from public.mail_settings where key = 'customer_mail_url';
  select value into v_token from public.mail_settings where key = 'customer_mail_token';
  if v_url is null or v_url = '' then return; end if;
  if p_to is null or p_to !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then return; end if;
  begin
    perform net.http_post(
      url := v_url,
      headers := jsonb_build_object('Content-Type', 'application/json', 'X-Secret-Token', coalesce(v_token, '')),
      body := jsonb_build_object('to', p_to, 'event', 'custom', 'ref', p_ref, 'subject', p_subject,
        'headline', p_headline, 'message', p_message, 'button_text', p_btn, 'button_url', p_url,
        'label', case when p_alert then 'Important update' else 'TripnTravel update' end,
        'accent', case when p_alert then '#D64545' else '#F5D000' end,
        'accent_soft', case when p_alert then '#FDE3E3' else '#FFF3B0' end,
        'footer', coalesce(p_footer, 'You got this email because of a request or booking on tripntravel.pk.')));
  exception when others then
    null;
  end;
end $$;
revoke all on function public.send_mail(text, text, text, text, text, text, text, boolean, text) from public, anon, authenticated;

-- Customer emails also carry the footer line used by the template.
do $mig$
declare d text;
begin
  select pg_get_functiondef('public.email_customer(text,text,text,text,text)'::regprocedure) into d;
  if d not like '%''footer''%' then
    d := replace(d, '''accent_soft'', case when v_alert then ''#FDE3E3'' else ''#FFF3B0'' end)',
      '''accent_soft'', case when v_alert then ''#FDE3E3'' else ''#FFF3B0'' end, ''footer'', ''You got this email because of a request or booking on tripntravel.pk.'')');
    execute d;
  end if;
end $mig$;

-- 1. When the last open to-do is done, email every staff member a summary (at most once every 30 minutes).
create or replace function public.trg_tasks_digest()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_last timestamptz; v_has_url boolean; v_done int; v_body text := ''; r record; v_lines text;
begin
  if new.status <> 'done' or old.status = 'done' then return new; end if;
  if exists (select 1 from staff_tasks where status <> 'done') then return new; end if;

  select exists (select 1 from mail_settings where key = 'customer_mail_url' and value <> '') into v_has_url;
  if not v_has_url then return new; end if;
  select value::timestamptz into v_last from mail_settings where key = 'staff_digest_last';
  if v_last is not null and v_last > now() - interval '30 minutes' then return new; end if;

  select count(*) into v_done from staff_tasks where status = 'done';
  v_body := 'Every to-do is done. Nothing is waiting for the team right now.' || E'\n\n';

  select string_agg('- ' || title || coalesce(' (' || assignee || ')', ''), E'\n' order by created_at desc)
    into v_lines from (select title, assignee, created_at from staff_tasks where status = 'done' order by created_at desc limit 25) t;
  v_body := v_body || 'Done tasks (' || v_done || ', newest 25 shown):' || E'\n' || coalesce(v_lines, '-') || E'\n\n';

  select string_agg(to_char(created_at at time zone 'Asia/Karachi', 'DD Mon HH24:MI') || '  ' || actor || ': ' || action || coalesce(' (' || ref || ')', ''), E'\n' order by created_at desc)
    into v_lines from (select created_at, actor, action, ref from staff_activity where created_at > now() - interval '24 hours' order by created_at desc limit 30) a;
  v_body := v_body || 'Staff activity, last 24 hours:' || E'\n' || coalesce(v_lines, 'No activity logged.');

  update mail_settings set value = now()::text where key = 'staff_digest_last';
  if not found then insert into mail_settings values ('staff_digest_last', now()::text); end if;

  for r in select u.email from profiles p join auth.users u on u.id = p.id where p.is_admin loop
    perform public.send_mail(r.email, 'All to-dos are done', 'All to-dos are done', v_body,
      'Open the staff portal', 'https://tripntravel.pk/admin/', 'ALL DONE', false,
      'Sent to TripnTravel staff when the last open to-do is completed.');
  end loop;
  return new;
end $$;
revoke all on function public.trg_tasks_digest() from public, anon, authenticated;

drop trigger if exists staff_tasks_all_done on public.staff_tasks;
create trigger staff_tasks_all_done after update of status on public.staff_tasks
  for each row execute function public.trg_tasks_digest();

-- 2. Newsletter: people subscribe on the site, confirm by email, and get featured packages when staff send them.
create table if not exists public.newsletter_subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null check (length(email) <= 200),
  token uuid not null default gen_random_uuid(),
  confirmed boolean not null default false,
  active boolean not null default true,
  last_confirm_sent timestamptz,
  created_at timestamptz not null default now(),
  confirmed_at timestamptz
);
create unique index if not exists newsletter_email_unique on public.newsletter_subscribers (lower(email));
create unique index if not exists newsletter_token_unique on public.newsletter_subscribers (token);
alter table public.newsletter_subscribers enable row level security;
revoke all on public.newsletter_subscribers from anon, authenticated;

create or replace function public.subscribe_newsletter(p_email text)
returns void language plpgsql security definer set search_path = public as $$
declare v_email text := lower(trim(coalesce(p_email, ''))); r public.newsletter_subscribers;
begin
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email) > 200 then
    raise exception 'Enter a valid email address';
  end if;
  if (select count(*) from newsletter_subscribers where created_at > now() - interval '10 minutes') >= 60 then
    raise exception 'Too many requests. Please try again later';
  end if;
  select * into r from newsletter_subscribers where lower(email) = v_email;
  if not found then
    insert into newsletter_subscribers (email, last_confirm_sent) values (v_email, now()) returning * into r;
  elsif r.confirmed and r.active then
    return; -- already subscribed: say nothing, so nobody can probe who is on the list
  elsif r.last_confirm_sent is not null and r.last_confirm_sent > now() - interval '1 hour' then
    return;
  else
    update newsletter_subscribers set active = true, last_confirm_sent = now() where id = r.id;
  end if;
  perform public.send_mail(v_email, 'Confirm your TripnTravel subscription', 'One more step',
    'Tap the button to confirm that you want featured Umrah, tour and travel packages from TripnTravel by email. You can unsubscribe at any time.',
    'Confirm subscription', 'https://tripntravel.pk/newsletter/?c=' || r.token, 'SUBSCRIBE', false,
    'If you did not ask for this, ignore this email and nothing will be sent.');
end $$;

create or replace function public.confirm_newsletter(p_token uuid)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  update newsletter_subscribers set confirmed = true, active = true, confirmed_at = coalesce(confirmed_at, now()) where token = p_token;
  return found;
end $$;

create or replace function public.unsubscribe_newsletter(p_token uuid)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  -- Unconfirm too, so nobody can put this address back on the list without a new confirmation.
  update newsletter_subscribers set active = false, confirmed = false where token = p_token;
  return found;
end $$;

revoke all on function public.subscribe_newsletter(text), public.confirm_newsletter(uuid), public.unsubscribe_newsletter(uuid) from public;
grant execute on function public.subscribe_newsletter(text), public.confirm_newsletter(uuid), public.unsubscribe_newsletter(uuid) to anon, authenticated;

-- Staff only: how many people will get the next newsletter.
create or replace function public.newsletter_stats()
returns int language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Not allowed'; end if;
  return (select count(*) from newsletter_subscribers where confirmed and active);
end $$;

-- Staff only: email the chosen packages to every confirmed, active subscriber (at most 500).
create or replace function public.send_featured_newsletter(p_ids uuid[], p_intro text default null)
returns int language plpgsql security definer set search_path = public as $$
declare v_lines text; v_msg text; r record; v_n int := 0;
begin
  if not public.is_admin() then raise exception 'Not allowed'; end if;
  select string_agg('- ' || title || E'\n  ' || concat_ws(' | ', nullif(location, ''), nullif(duration, ''),
      'from PKR ' || to_char(price, 'FM999,999,999')), E'\n' order by title)
    into v_lines from products where id = any(p_ids) and active;
  if v_lines is null then raise exception 'Choose at least one active package'; end if;
  v_msg := coalesce(nullif(trim(p_intro), '') || E'\n\n', '') || v_lines;
  for r in select email, token from newsletter_subscribers where confirmed and active order by created_at limit 500 loop
    perform public.send_mail(r.email, 'Featured packages from TripnTravel', 'Featured packages', v_msg,
      'View these packages', 'https://tripntravel.pk/newsletter/?p=' || array_to_string(p_ids, ','), 'OFFERS', false,
      'You subscribed on tripntravel.pk. Unsubscribe: https://tripntravel.pk/newsletter/?u=' || r.token);
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

revoke all on function public.newsletter_stats(), public.send_featured_newsletter(uuid[], text) from public, anon;
grant execute on function public.newsletter_stats(), public.send_featured_newsletter(uuid[], text) to authenticated;
