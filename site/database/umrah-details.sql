-- Umrah groups: how many seats are left and how far the hotel is from the Haram.
-- Both are optional and typed by staff in the package editor.
alter table public.products add column if not exists seats_left int check (seats_left between 0 and 999);
alter table public.products add column if not exists haram_distance text check (length(haram_distance) <= 60);
notify pgrst, 'reload schema';
