-- The e-ticket email carries the ticket itself: the file is attached (Resend fetches it from the
-- 7 day signed link) and the button opens the file directly, so it works before the website is online.
-- The logo in every email loads from the public GitHub copy for the same reason.
-- Patches the functions already in the database. Stops without changing anything if one of them
-- does not look as expected. Run once.
do $mig$
declare
  old_def text; new_def text;
begin
  -- 1. Booking emails use the file link first, the ticket web page second.
  old_def := pg_get_functiondef('public.trg_booking_customer_mail()'::regprocedure);
  new_def := replace(old_def,
    $a$coalesce(new.details -> 'ticket_link' ->> 'page', new.details -> 'ticket_link' ->> 'url')$a$,
    $b$coalesce(new.details -> 'ticket_link' ->> 'url', new.details -> 'ticket_link' ->> 'page')$b$);
  if new_def = old_def then raise exception 'trg_booking_customer_mail: nothing to patch'; end if;
  execute new_def;

  -- 2. Note the file to attach, for this one email only, and only a signed link from our own storage.
  old_def := pg_get_functiondef('public.email_customer(text,text,text,text,text)'::regprocedure);
  new_def := replace(old_def,
    $a$    perform public.deliver_mail($a$,
    $b$    perform set_config('tt.mail_attach', case
      when p_event in ('confirmed', 'ticket_ready')
        and p_link like 'https://cjaezuvibjehyokogiwk.supabase.co/storage/v1/object/sign/%'
      then p_link else '' end, true);
    perform public.deliver_mail($b$);
  new_def := replace(new_def,
    $a$  exception when others then
    null;$a$,
    $b$    perform set_config('tt.mail_attach', '', true);
  exception when others then
    null;$b$);
  if new_def not like '%tt.mail_attach%case%' or new_def not like $c$%tt.mail_attach', '', true%$c$ then
    raise exception 'email_customer: nothing to patch';
  end if;
  execute new_def;

  -- 3. Resend: add the attachment when one was noted.
  old_def := pg_get_functiondef('public.post_mail(text,text,text)'::regprocedure);
  new_def := replace(old_def,
    $a$'to', jsonb_build_array(p_to), 'subject', p_subject, 'html', p_html));$a$,
    $b$'to', jsonb_build_array(p_to), 'subject', p_subject, 'html', p_html)
      || case when coalesce(current_setting('tt.mail_attach', true), '') = '' then '{}'::jsonb
         else jsonb_build_object('attachments', jsonb_build_array(jsonb_build_object(
           'path', current_setting('tt.mail_attach', true),
           'filename', 'e-ticket.' || coalesce(lower(substring(split_part(current_setting('tt.mail_attach', true), '?', 1) from '\.([A-Za-z0-9]+)$')), 'pdf'))))
         end,
    timeout_milliseconds := 20000);$b$);
  if new_def = old_def then raise exception 'post_mail: nothing to patch'; end if;
  execute new_def;

  -- 4. Logo.
  old_def := pg_get_functiondef('public.deliver_mail(jsonb)'::regprocedure);
  new_def := replace(old_def,
    'https://tripntravel.pk/img/logo-email.png',
    'https://raw.githubusercontent.com/haider909/tripntravel/main/site/public/img/logo-email.png');
  if new_def = old_def then raise exception 'deliver_mail: nothing to patch'; end if;
  execute new_def;
end $mig$;
