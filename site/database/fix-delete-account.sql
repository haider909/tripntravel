-- Fixes "Delete my account". The old function deleted rows from storage.objects, which
-- Supabase blocks. The website now removes the files first, through the Storage service.

create policy "delete own docs" on storage.objects
  for delete to authenticated
  using (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text);

create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not signed in'; end if;
  if public.is_admin() then raise exception 'Staff accounts are removed in Supabase'; end if;
  delete from documents where user_id = uid;
  delete from bookings where user_id = uid;
  delete from auth.users where id = uid;
end $$;
