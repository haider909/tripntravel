-- Umrah groups: how many seats are left and how far the hotel is from the Haram.
-- Both are optional and typed by staff in the package editor.
alter table public.products add column if not exists seats_left int check (seats_left between 0 and 999);
alter table public.products add column if not exists haram_distance text check (length(haram_distance) <= 60);
notify pgrst, 'reload schema';

-- Nobody can buy more seats than are left. Staff can still add a booking themselves.
create or replace function public.price_booking()
returns trigger language plpgsql security definer set search_path to 'public' as $function$
declare p products; v_lines jsonb;
begin
  if new.product_type in ('flight', 'hotel', 'custom') then
    new.amount := 0; new.status := 'quote_requested';
  else
    select * into p from products where id = (new.details->>'product_id')::uuid and active;
    if p.id is null then raise exception 'Package not available'; end if;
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
