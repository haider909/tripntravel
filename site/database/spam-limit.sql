-- Limits spam on the public quote form. Only adds a function and a trigger.
-- Same mobile number: 3 requests in 10 minutes. Everyone together: 30 in 10 minutes.
create function public.limit_quote_requests()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  digits text := right(regexp_replace(coalesce(new.phone, ''), '\D', '', 'g'), 10);
begin
  if length(coalesce(new.details, '')) > 4000 or length(coalesce(new.phone, '')) > 30 or length(coalesce(new.company, '')) > 200 then
    raise exception 'That request is too long';
  end if;
  if public.is_admin() then return new; end if;
  new.created_at := now();
  if (select count(*) from quote_requests where created_at > now() - interval '10 minutes') >= 30
     or (digits <> '' and (select count(*) from quote_requests
           where created_at > now() - interval '10 minutes'
             and right(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), 10) = digits) >= 3) then
    raise exception 'Too many requests. Please try again later or message us on WhatsApp';
  end if;
  return new;
end $$;

create trigger limit_quote_requests before insert on public.quote_requests
  for each row execute function public.limit_quote_requests();
