-- Emails the customer a receipt when a paid booking is confirmed.
-- Needs customer-alerts.sql, digest-and-newsletter.sql (send_mail) and the Resend mail setup first.
--
-- Which service sends the email:
--   Resend can only reach other people once you have verified your own domain there.
--   Brevo can reach other people after you verify one sender email address, so no domain is needed.
--   To use Brevo, run this yourself with your own values:
--     insert into mail_settings (key, value) values
--       ('brevo_api_key', 'PASTE-YOUR-KEY'), ('brevo_sender', 'your-verified-address@example.com')
--     on conflict (key) do update set value = excluded.value;

create or replace function public.post_mail(p_to text, p_subject text, p_html text)
returns void language plpgsql security definer set search_path = public as $$
declare v_brevo text; v_sender text; v_resend text; v_from text;
begin
  select trim(value) into v_brevo from mail_settings where key = 'brevo_api_key';
  select trim(value) into v_sender from mail_settings where key = 'brevo_sender';
  if coalesce(v_brevo, '') <> '' and coalesce(v_sender, '') <> '' then
    perform net.http_post(
      url := 'https://api.brevo.com/v3/smtp/email',
      headers := jsonb_build_object('Content-Type', 'application/json', 'api-key', v_brevo),
      body := jsonb_build_object('sender', jsonb_build_object('name', 'TripnTravel', 'email', v_sender),
        'to', jsonb_build_array(jsonb_build_object('email', p_to)), 'subject', p_subject, 'htmlContent', p_html));
    return;
  end if;
  select trim(value) into v_resend from mail_settings where key = 'resend_api_key';
  if coalesce(v_resend, '') = '' then return; end if;
  select nullif(trim(value), '') into v_from from mail_settings where key = 'mail_from';
  perform net.http_post(
    url := 'https://api.resend.com/emails',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_resend),
    body := jsonb_build_object('from', coalesce(v_from, 'TripnTravel <onboarding@resend.dev>'),
      'to', jsonb_build_array(p_to), 'subject', p_subject, 'html', p_html));
end $$;
-- Never callable from the website: it could send any email to anyone.
revoke all on function public.post_mail(text, text, text) from public, anon, authenticated;

create or replace function public.mail_ready()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from mail_settings where key = 'resend_api_key' and trim(value) <> '')
    or (exists (select 1 from mail_settings where key = 'brevo_api_key' and trim(value) <> '')
      and exists (select 1 from mail_settings where key = 'brevo_sender' and trim(value) <> ''))
$$;

-- Point the other emails (deliver_mail) at post_mail too, keeping their design as it is.
do $do$
declare v_def text; v_new text; a int; b int;
begin
  v_def := pg_get_functiondef('public.deliver_mail(jsonb)'::regprocedure);
  if position('post_mail' in v_def) > 0 then return; end if;
  -- Swap the Resend-only key check at the top...
  a := position('select trim(value) into v_key' in v_def);
  b := position('v_html := $tpl$' in v_def);
  if a = 0 or b <= a then raise exception 'deliver_mail looks different from expected; not changed'; end if;
  v_new := left(v_def, a - 1) || E'if not public.mail_ready() then return; end if;\n\n  ' || substr(v_def, b);
  -- ...and the Resend call at the bottom.
  a := position('perform net.http_post(' in v_new);
  b := position('end $function$' in v_new);
  if a = 0 or b <= a then raise exception 'deliver_mail looks different from expected; not changed'; end if;
  v_new := left(v_new, a - 1) || E'perform public.post_mail(p ->> ''to'', p ->> ''subject'', v_html);\n' || substr(v_new, b);
  execute v_new;
end $do$;

create or replace function public.trg_booking_receipt()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_to text; v_rows text := ''; v_html text; r record;
begin
  begin
    select email into v_to from auth.users where id = new.user_id;
    if not public.mail_ready() or v_to is null or v_to !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then return new; end if;

    for r in
      select label, value from (values
        (1, 'Name', new.lead_name),
        (2, 'Mobile', new.phone),
        (3, 'Travel date', to_char(nullif(new.travel_date::text, '')::date, 'DD Mon YYYY')),
        (4, 'Travellers', new.travellers::text),
        (5, 'Coupon', new.details ->> 'coupon'),
        (6, 'Paid by', new.payment_method),
        (7, 'Date', to_char(now() at time zone 'Asia/Karachi', 'DD Mon YYYY'))
      ) t(n, label, value)
      where coalesce(value, '') <> '' order by n
    loop
      v_rows := v_rows || '<tr><td style="padding:10px 0;border-bottom:1px solid #EEEBE2;color:#6B6B6B">' || r.label
        || '</td><td align="right" style="padding:10px 0;border-bottom:1px solid #EEEBE2;font-weight:700">'
        || replace(replace(replace(r.value, '&', '&amp;'), '<', '&lt;'), '>', '&gt;') || '</td></tr>';
    end loop;

    v_html := '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>'
      || '<body style="margin:0;padding:24px 12px;background:#F6F4EE;font-family:Arial,Helvetica,sans-serif;color:#161616">'
      || '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;margin:0 auto;background:#ffffff;border-radius:16px;border-top:6px solid #F5D000">'
      || '<tr><td style="padding:22px 28px 0"><table role="presentation" width="100%"><tr>'
      || '<td style="font-size:22px;font-weight:800">TripnTravel.pk</td>'
      || '<td align="right"><span style="background:#E3F5EA;color:#146C43;font-size:13px;font-weight:700;padding:6px 14px;border-radius:999px">&#10003; Paid</span></td>'
      || '</tr></table></td></tr>'
      || '<tr><td align="center" style="padding:22px 28px;border-bottom:2px dashed #DEDBD2">'
      || '<div style="font-size:11px;letter-spacing:1px;text-transform:uppercase;color:#6B6B6B;font-weight:700">Total paid</div>'
      || '<div style="font-size:34px;font-weight:800;padding:6px 0">PKR ' || to_char(new.amount, 'FM999,999,999') || '</div>'
      || '<div style="font-size:13px;color:#6B6B6B">Receipt ' || new.ref || '</div></td></tr>'
      || '<tr><td style="padding:18px 28px 4px;font-size:17px;font-weight:800">'
      || replace(replace(replace(new.product_title, '&', '&amp;'), '<', '&lt;'), '>', '&gt;') || '</td></tr>'
      || '<tr><td style="padding:0 28px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px">' || v_rows || '</table></td></tr>'
      || '<tr><td align="center" style="padding:20px 28px 26px;font-size:13px;line-height:1.7;color:#6B6B6B">'
      || 'Thank you for travelling with us. Keep this email as your proof of payment.<br>'
      || 'To save or share it as a picture, open My account on our website and press View receipt.<br>'
      || coalesce((select phone from business_settings), '+92 333 2990779') || '<br>Plot No. 68E, Block 2 P.E.C.H.S, Kashmir Road, Karachi'
      || '</td></tr></table></body></html>';

    perform public.post_mail(v_to, 'Your receipt ' || new.ref, v_html);
  exception when others then
    null; -- an email problem must never stop a staff update
  end;
  return new;
end $$;
revoke all on function public.trg_booking_receipt() from public, anon, authenticated;

drop trigger if exists booking_receipt_mail on public.bookings;
create trigger booking_receipt_mail after update of status on public.bookings
  for each row when (new.status = 'confirmed' and old.status is distinct from 'confirmed' and new.amount > 0)
  execute function public.trg_booking_receipt();
