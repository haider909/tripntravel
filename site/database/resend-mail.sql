-- Sends customer emails straight through Resend (no Krosyn connector needed).
-- Run after customer-alerts.sql and digest-and-newsletter.sql. Nothing secret is in this file:
-- add the Resend key once (see the end). Until then, no email is sent and nothing else changes.

create or replace function public.mail_ready()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from mail_settings where key = 'resend_api_key' and trim(value) <> '')
$$;

-- p holds the same fields the emails already used: to, subject, headline, message, button_text, ...
-- The design is email/customer-notification.html.
create or replace function public.deliver_mail(p jsonb)
returns void language plpgsql security definer set search_path = public as $fn$
declare v_key text; v_from text; v_html text; k text;
begin
  select trim(value) into v_key from mail_settings where key = 'resend_api_key';
  if coalesce(v_key, '') = '' then return; end if;
  select nullif(trim(value), '') into v_from from mail_settings where key = 'mail_from';

  v_html := $tpl$<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only">
<title>{{subject}}</title>
</head>
<body style="margin:0;padding:0;background:#F6F4EE;font-family:Arial,Helvetica,sans-serif;color:#161616">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">{{message}}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F6F4EE;padding:28px 12px">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;background:#ffffff;border-radius:18px;overflow:hidden;border:1px solid #E4E1D8">
<tr><td align="center" style="padding:26px 24px 20px;background:#ffffff">
<a href="https://tripntravel.pk/"><img src="https://tripntravel.pk/img/logo-email.png" width="210" alt="TripnTravel.pk - Travel Smart, Travel with Us" style="display:block;border:0;height:auto;max-width:210px"></a>
</td></tr>
<tr><td style="height:6px;line-height:6px;font-size:0;background:{{accent}}">&nbsp;</td></tr>
<tr><td align="center" style="padding:34px 32px 8px">
<span style="display:inline-block;background:{{accent_soft}};color:#161616;font-size:12px;font-weight:700;letter-spacing:1px;text-transform:uppercase;padding:6px 14px;border-radius:999px">{{label}}</span>
<h1 style="margin:18px 0 12px;font-size:30px;line-height:1.2;color:#161616">{{headline}}</h1>
<p style="margin:0 auto;max-width:440px;font-size:16px;line-height:1.6;color:#5E5E5E;white-space:pre-line">{{message}}</p>
</td></tr>
<tr><td align="center" style="padding:22px 32px 6px">
<table role="presentation" cellpadding="0" cellspacing="0" style="background:#F6F4EE;border-radius:12px"><tr><td style="padding:12px 22px;text-align:center">
<div style="font-size:11px;letter-spacing:1px;text-transform:uppercase;color:#8A8A8A">Reference</div>
<div style="font-size:20px;font-weight:800;letter-spacing:2px;color:#161616">{{ref}}</div>
</td></tr></table>
</td></tr>
<tr><td align="center" style="padding:20px 32px 10px">
<a href="{{button_url}}" style="display:inline-block;background:#F5D000;color:#161616;font-weight:800;font-size:16px;text-decoration:none;padding:15px 34px;border-radius:12px">{{button_text}}</a>
</td></tr>
<tr><td align="center" style="padding:8px 32px 32px;font-size:12px;color:#8A8A8A;line-height:1.5">
Button not working? Copy this link:<br><a href="{{button_url}}" style="color:#8A8A8A;word-break:break-all">{{button_url}}</a>
</td></tr>
<tr><td align="center" style="background:#161616;padding:22px 28px;font-size:13px;line-height:1.7;color:#D8D8D8">
<b style="color:#F5D000">Need help?</b><br>
<a href="https://wa.me/923332990779" style="color:#ffffff;font-weight:700">WhatsApp</a> &nbsp;|&nbsp; <a href="tel:+923332990779" style="color:#ffffff;font-weight:700">+92 333 2990779</a><br>
<span style="color:#9A9A9A">Plot No. 68E, Block 2 P.E.C.H.S, Kashmir Road, Karachi</span>
</td></tr>
</table>
<p style="margin:16px 0 0;font-size:12px;color:#8A8A8A">{{footer}}</p>
</td></tr>
</table>
</body>
</html>$tpl$;
  foreach k in array array['subject','message','accent_soft','accent','label','headline','ref','button_url','button_text','footer'] loop
    v_html := replace(v_html, '{{' || k || '}}',
      replace(replace(replace(replace(coalesce(p ->> k, ''), '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), '"', '&quot;'));
  end loop;

  perform net.http_post(
    url := 'https://api.resend.com/emails',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_key),
    body := jsonb_build_object('from', coalesce(v_from, 'TripnTravel <onboarding@resend.dev>'),
      'to', jsonb_build_array(p ->> 'to'), 'subject', p ->> 'subject', 'html', v_html));
end $fn$;

revoke all on function public.mail_ready() from public, anon, authenticated;
revoke all on function public.deliver_mail(jsonb) from public, anon, authenticated;

-- Point the two existing senders at it.
do $mig$
declare f text; d text;
begin
  foreach f in array array['public.email_customer(text,text,text,text,text)',
      'public.send_mail(text,text,text,text,text,text,text,boolean,text)'] loop
    d := pg_get_functiondef(f::regprocedure);
    if d like '%deliver_mail%' then continue; end if;
    d := regexp_replace(d, 'if v_(mail_)?url is null or v_(mail_)?url = '''' then return; end if;',
      'if not public.mail_ready() then return; end if;');
    d := regexp_replace(d, 'perform net\.http_post\(.*?body := ', 'perform public.deliver_mail(');
    if d not like '%deliver_mail(%' or d not like '%mail_ready()%' then
      raise exception 'Could not update %', f;
    end if;
    execute d;
  end loop;
end $mig$;

-- Turn emails on (run once in the SQL Editor with the real key; never save it in this file):
-- insert into public.mail_settings values ('resend_api_key', 'PASTE_RESEND_KEY')
--   on conflict (key) do update set value = excluded.value;
-- After tripntravel.pk is verified in Resend, set who the emails come from:
-- insert into public.mail_settings values ('mail_from', 'TripnTravel <info@tripntravel.pk>')
--   on conflict (key) do update set value = excluded.value;

-- Staff alerts (new booking, request, payment receipt) also go through Resend.
-- This replaces the Krosyn call in email-alerts.sql; its triggers stay as they are.
create or replace function public.notify_staff()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_to text; v_ref text := coalesce(new.ref, 'no reference');
begin
  begin
    for v_to in select trim(a) from mail_settings m, unnest(string_to_array(m.value, ',')) a
        where m.key = 'staff_alert_to' loop
      perform public.send_mail(v_to, 'TripnTravel: ' || tg_argv[0] || ' ' || v_ref, tg_argv[0] || ' received',
        'Please open the staff portal to see the details and reply to the customer.',
        'Open the staff portal', 'https://tripntravel.pk/admin/', v_ref, false,
        'Staff alert from tripntravel.pk.');
    end loop;
  exception when others then
    null; -- an alert problem must never stop a customer's request
  end;
  return new;
end $$;

revoke all on function public.notify_staff() from public, anon, authenticated;

-- Who gets staff alerts (several addresses can be separated by commas):
-- insert into public.mail_settings values ('staff_alert_to', 'staff@example.com')
--   on conflict (key) do update set value = excluded.value;
