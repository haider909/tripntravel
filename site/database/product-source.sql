-- Where a package came from: 'poster_reader' when the staff poster reader saved it, empty when added by hand.
alter table public.products add column if not exists source text;
notify pgrst, 'reload schema';
