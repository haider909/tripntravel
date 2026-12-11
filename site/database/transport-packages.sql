-- Transport as a kind of package (cars, vans, airport pickups).
alter table public.products drop constraint if exists products_type_check;
alter table public.products add constraint products_type_check
  check (type in ('umrah', 'tour', 'hotel', 'visa', 'insurance', 'transport'));

-- Hotel and transport prices depend on dates and the trip, so they are always quoted first.
create or replace function public.price_booking()
returns trigger language plpgsql security definer set search_path to 'public' as $function$
declare p products; v_lines jsonb;
begin
  if new.product_type in ('flight', 'hotel', 'transport', 'custom') then
    new.amount := 0; new.status := 'quote_requested';
  else
    select * into p from products where id = (new.details->>'product_id')::uuid and active;
    if p.id is null then raise exception 'Package not available'; end if;
    if p.type in ('hotel', 'transport') and not public.is_admin() then
      new.amount := 0; new.status := 'quote_requested'; new.product_title := p.title; new.product_type := p.type;
      return new;
    end if;
    if coalesce(cardinality(p.departures), 0) > 0 and not public.is_admin() then
      if new.travel_date is null
        or not (new.travel_date::text = any(p.departures))
        or new.travel_date::date < (now() at time zone 'Asia/Karachi')::date then
        raise exception 'That departure date is not available';
      end if;
    end if;
    if p.seats_left is not null and greatest(new.travellers, 1) > p.seats_left and not public.is_admin() then
      if p.seats_left = 0 then raise exception 'This group is fully booked'; end if;
      raise exception 'Only % % left in this group', p.seats_left, case when p.seats_left = 1 then 'seat' else 'seats' end;
    end if;
    new.amount := p.price * greatest(new.travellers, 1); new.product_title := p.title; new.product_type := p.type;
    new.status := 'pending_payment';
    if p.type = 'umrah' and not public.is_admin() then
      select coalesce(jsonb_agg(l order by n), '[]'::jsonb) into v_lines
        from jsonb_array_elements_text(coalesce(new.details -> 'lines', '[]'::jsonb)) with ordinality t(l, n)
        where l not like 'Room:%';
      new.details := jsonb_set(new.details, '{lines}', v_lines || to_jsonb('Room: Sharing'::text));
    end if;
  end if;
  return new;
end $function$;
