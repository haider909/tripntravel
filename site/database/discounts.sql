-- Package discounts. price stays what the customer pays (so every total is already right);
-- old_price is the regular price while a discount is on.
alter table public.products add column if not exists old_price int check (old_price is null or old_price > price);
