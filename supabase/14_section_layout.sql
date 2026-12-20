-- Additive only. Existing links and display_mode are preserved.
begin;
alter table public.home_sections add column if not exists element_layout jsonb;
notify pgrst, 'reload schema';
commit;
