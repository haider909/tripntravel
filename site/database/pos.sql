-- Point of sale: walk-in sales taken by staff. Staff can read them; they can only be written
-- through the functions below, which work out the totals. A sale is never deleted, only voided.

create sequence if not exists public.pos_receipt_seq;

create table if not exists public.pos_sales (
  id uuid primary key default gen_random_uuid(),
  receipt_no text not null unique,
  customer_name text,
  customer_phone text,
  items jsonb not null,
  subtotal bigint not null,
  discount bigint not null default 0,
  total bigint not null,
  paid bigint not null default 0,
  -- [{ "amount": 5000, "method": "Cash", "at": "2026-12-10T09:00:00Z" }]
  payments jsonb not null default '[]',
  note text,
  sold_by text,
  voided boolean not null default false,
  void_reason text,
  created_at timestamptz not null default now()
);

alter table public.pos_sales enable row level security;
revoke all on public.pos_sales from anon, authenticated;
grant select on public.pos_sales to authenticated;
create policy "staff read sales" on public.pos_sales for select to authenticated using (public.is_admin());

create or replace function public.pos_create_sale(
  p_name text, p_phone text, p_items jsonb, p_discount bigint, p_paid bigint, p_method text, p_note text)
returns public.pos_sales language plpgsql security definer set search_path = public as $$
declare v_items jsonb; v_sub bigint; v_disc bigint := coalesce(p_discount, 0); v_paid bigint := coalesce(p_paid, 0); r public.pos_sales;
begin
  if not public.is_admin() then raise exception 'Not allowed'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 30 then
    raise exception 'Add between 1 and 30 items';
  end if;
  if exists (select 1 from jsonb_array_elements(p_items) i
      where length(trim(coalesce(i ->> 'title', ''))) = 0
         or coalesce((i ->> 'qty')::int, 0) not between 1 and 100
         or coalesce((i ->> 'price')::bigint, -1) not between 0 and 100000000) then
    raise exception 'Every item needs a name, a quantity and a price';
  end if;
  select jsonb_agg(jsonb_build_object('title', left(trim(i ->> 'title'), 150), 'qty', (i ->> 'qty')::int, 'price', (i ->> 'price')::bigint)),
         sum((i ->> 'qty')::int * (i ->> 'price')::bigint)
    into v_items, v_sub from jsonb_array_elements(p_items) i;
  if v_disc < 0 or v_disc > v_sub then raise exception 'The discount cannot be more than the subtotal'; end if;
  if v_paid < 0 or v_paid > v_sub - v_disc then raise exception 'The amount received cannot be more than the total'; end if;
  if p_method not in ('Cash', 'Card', 'Bank transfer', 'JazzCash', 'Easypaisa') then raise exception 'Choose how they paid'; end if;

  insert into pos_sales (receipt_no, customer_name, customer_phone, items, subtotal, discount, total, paid, payments, note, sold_by)
  values ('TT-S' || lpad(nextval('pos_receipt_seq')::text, 5, '0'),
    nullif(left(trim(coalesce(p_name, '')), 100), ''), nullif(left(trim(coalesce(p_phone, '')), 30), ''),
    v_items, v_sub, v_disc, v_sub - v_disc, v_paid,
    case when v_paid > 0 then jsonb_build_array(jsonb_build_object('amount', v_paid, 'method', p_method, 'at', now())) else '[]'::jsonb end,
    nullif(left(trim(coalesce(p_note, '')), 300), ''), auth.jwt() ->> 'email')
  returning * into r;
  return r;
end $$;

create or replace function public.pos_receive_payment(p_id uuid, p_amount bigint, p_method text)
returns public.pos_sales language plpgsql security definer set search_path = public as $$
declare r public.pos_sales;
begin
  if not public.is_admin() then raise exception 'Not allowed'; end if;
  if p_method not in ('Cash', 'Card', 'Bank transfer', 'JazzCash', 'Easypaisa') then raise exception 'Choose how they paid'; end if;
  update pos_sales set paid = paid + p_amount,
      payments = payments || jsonb_build_object('amount', p_amount, 'method', p_method, 'at', now())
    where id = p_id and not voided and p_amount > 0 and paid + p_amount <= total
    returning * into r;
  if not found then raise exception 'Enter an amount up to the balance'; end if;
  return r;
end $$;

create or replace function public.pos_void_sale(p_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Not allowed'; end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'Write why this sale is cancelled'; end if;
  update pos_sales set voided = true, void_reason = left(trim(p_reason), 200) where id = p_id and not voided;
  if not found then raise exception 'Sale not found'; end if;
end $$;

revoke all on function public.pos_create_sale(text, text, jsonb, bigint, bigint, text, text),
  public.pos_receive_payment(uuid, bigint, text), public.pos_void_sale(uuid, text) from public, anon;
grant execute on function public.pos_create_sale(text, text, jsonb, bigint, bigint, text, text),
  public.pos_receive_payment(uuid, bigint, text), public.pos_void_sale(uuid, text) to authenticated;
