-- Point the links in emails at the live site while it runs on tripntravel.vercel.app.
-- tripntravel.pk still serves the old website, which has no /notice/, /account/ or /newsletter/ and a different /admin/.
-- When the site moves to tripntravel.pk, swap v_from and v_to and run this again.
-- Safe to run twice: functions that no longer contain v_from are skipped.
do $$
declare
  v_from text := 'https://tripntravel.pk';
  v_to   text := 'https://tripntravel.vercel.app';
  r record;
  v_old text;
  v_new text;
  v_path text;
begin
  for r in
    select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('deliver_mail', 'email_customer', 'notify_staff', 'send_auto_newsletter', 'subscribe_newsletter', 'trg_tasks_digest')
  loop
    v_old := pg_get_functiondef(r.oid);
    v_new := v_old;
    foreach v_path in array array['/notice/', '/account/', '/admin/', '/newsletter/'] loop
      v_new := replace(v_new, v_from || v_path, v_to || v_path);
    end loop;
    -- The logo at the top of every email links to the home page.
    v_new := replace(v_new, 'href="' || v_from || '/"', 'href="' || v_to || '/"');
    if v_new <> v_old then
      execute v_new;
    end if;
  end loop;
end $$;
