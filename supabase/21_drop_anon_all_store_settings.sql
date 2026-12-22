drop policy if exists ofra_anon_all_store_settings on public.store_settings;

-- Rollback for staging tests only; this restores broad access and must not be
-- used in production without explicit security review.
-- create policy ofra_anon_all_store_settings on public.store_settings
-- for all to anon, authenticated
-- using (true)
-- with check (true);
