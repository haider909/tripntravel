-- Sends the website's emails from your own Gmail. No domain or phone check needed (about 100 a day).
-- Needs booking-receipt.sql first.
--   1. Put gmail-sender.gs in a new project at script.google.com, run "setup" and allow it.
--   2. Deploy it as a web app (Execute as: Me, Who has access: Anyone).
--   3. Run the SQL that "setup" printed, with the web app address pasted in.
-- Gmail is used when those two settings exist; otherwise Brevo or Resend as before.

create or replace function public.post_mail(p_to text, p_subject text, p_html text)
returns void language plpgsql security definer set search_path = public as $$
declare v_gmail text; v_secret text; v_brevo text; v_sender text; v_resend text; v_from text;
begin
  select trim(value) into v_gmail from mail_settings where key = 'gmail_url';
  select trim(value) into v_secret from mail_settings where key = 'gmail_secret';
  if v_gmail like 'https://script.google.com/%' and coalesce(v_secret, '') <> '' then
    perform net.http_post(
      url := v_gmail,
      headers := jsonb_build_object('Content-Type', 'application/json'),
      body := jsonb_build_object('secret', v_secret, 'to', p_to, 'subject', p_subject, 'html', p_html),
      timeout_milliseconds := 20000);
    return;
  end if;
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
    or (exists (select 1 from mail_settings where key = 'gmail_url' and trim(value) <> '')
      and exists (select 1 from mail_settings where key = 'gmail_secret' and trim(value) <> ''))
$$;
