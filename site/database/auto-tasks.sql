-- Creates a staff task for each new enquiry, new booking and payment receipt.
create or replace function public.add_staff_task()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  kind text := tg_argv[0];
  what text;
begin
  begin
    if kind = 'enquiry' then
      what := 'Contact customer';
    elsif kind = 'receipt' then
      what := 'Check payment';
    elsif new.status = 'quote_requested' then
      what := 'Send price';
    else
      what := 'Send bank details';
    end if;
    insert into staff_tasks (title, ref, priority, created_by)
    values (what || ': ' || coalesce(new.ref, 'no reference'), coalesce(new.ref, ''),
            case when kind = 'receipt' then 'high' else 'normal' end, 'automatic');
  exception when others then
    null; -- a task problem must never stop a customer's request
  end;
  return new;
end $$;

revoke execute on function public.add_staff_task() from public, anon, authenticated;

drop trigger if exists task_new_request on public.quote_requests;
create trigger task_new_request after insert on public.quote_requests
  for each row execute function public.add_staff_task('enquiry');

drop trigger if exists task_new_booking on public.bookings;
create trigger task_new_booking after insert on public.bookings
  for each row execute function public.add_staff_task('booking');

drop trigger if exists task_new_receipt on public.bookings;
create trigger task_new_receipt after update on public.bookings
  for each row when (new.status = 'payment_review' and old.status is distinct from new.status)
  execute function public.add_staff_task('receipt');

-- Tasks for work already waiting. Safe to run again: no duplicates.
insert into public.staff_tasks (title, ref, priority, created_by)
select case b.status when 'quote_requested' then 'Send price' when 'payment_review' then 'Check payment' else 'Send bank details' end || ': ' || b.ref,
       b.ref, case when b.status = 'payment_review' then 'high' else 'normal' end, 'automatic'
from public.bookings b
where b.status in ('quote_requested', 'payment_review')
  and not exists (select 1 from public.staff_tasks t where t.ref = b.ref);

insert into public.staff_tasks (title, ref, created_by)
select 'Contact customer: ' || q.ref, q.ref, 'automatic'
from public.quote_requests q
where q.status = 'new' and q.ref is not null
  and not exists (select 1 from public.staff_tasks t where t.ref = q.ref);
