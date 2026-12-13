-- ============================================================================
-- STRICT ADMIN RLS & STORAGE HARDENING FOR OFRA STORE
-- Replace 'admin@ofrastore.com' with your real Supabase Admin account email.
-- ============================================================================

create or replace function public.is_ofra_admin()
returns boolean
language sql
stable
as $$
  select
    auth.role() = 'authenticated'
    and (
      lower(coalesce(auth.jwt() ->> 'email', '')) = 'admin@ofrastore.com'
      or coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin'
    );
$$;

drop policy if exists "authenticated_manage_store_settings" on public.store_settings;
drop policy if exists "authenticated_manage_categories" on public.categories;
drop policy if exists "authenticated_manage_brands" on public.brands;
drop policy if exists "authenticated_manage_banners" on public.banners;
drop policy if exists "authenticated_manage_home_sections" on public.home_sections;
drop policy if exists "authenticated_manage_products" on public.products;
drop policy if exists "authenticated_manage_coupons" on public.coupons;
drop policy if exists "authenticated_manage_policies" on public.policies;
drop policy if exists "authenticated_manage_orders" on public.orders;
drop policy if exists "authenticated_manage_order_items" on public.order_items;

drop policy if exists "public_read_orders" on public.orders;
drop policy if exists "public_read_order_items" on public.order_items;

drop policy if exists "admin_all_store_settings" on public.store_settings;
create policy "admin_all_store_settings" on public.store_settings
for all to authenticated using (public.is_ofra_admin()) with check (public.is_ofra_admin());

drop policy if exists "admin_all_categories" on public.categories;
create policy "admin_all_categories" on public.categories
for all to authenticated using (public.is_ofra_admin()) with check (public.is_ofra_admin());

drop policy if exists "admin_all_brands" on public.brands;
create policy "admin_all_brands" on public.brands
for all to authenticated using (public.is_ofra_admin()) with check (public.is_ofra_admin());

drop policy if exists "admin_all_banners" on public.banners;
create policy "admin_all_banners" on public.banners
for all to authenticated using (public.is_ofra_admin()) with check (public.is_ofra_admin());

drop policy if exists "admin_all_home_sections" on public.home_sections;
create policy "admin_all_home_sections" on public.home_sections
for all to authenticated using (public.is_ofra_admin()) with check (public.is_ofra_admin());

drop policy if exists "admin_all_products" on public.products;
create policy "admin_all_products" on public.products
for all to authenticated using (public.is_ofra_admin()) with check (public.is_ofra_admin());

drop policy if exists "admin_all_coupons" on public.coupons;
create policy "admin_all_coupons" on public.coupons
for all to authenticated using (public.is_ofra_admin()) with check (public.is_ofra_admin());

drop policy if exists "admin_all_policies" on public.policies;
create policy "admin_all_policies" on public.policies
for all to authenticated using (public.is_ofra_admin()) with check (public.is_ofra_admin());

drop policy if exists "admin_all_orders" on public.orders;
create policy "admin_all_orders" on public.orders
for all to authenticated using (public.is_ofra_admin()) with check (public.is_ofra_admin());

drop policy if exists "admin_all_order_items" on public.order_items;
create policy "admin_all_order_items" on public.order_items
for all to authenticated using (public.is_ofra_admin()) with check (public.is_ofra_admin());

drop policy if exists "public_upload_receipts_and_media" on storage.objects;
drop policy if exists "authenticated_update_store_media" on storage.objects;
drop policy if exists "authenticated_delete_store_media" on storage.objects;
drop policy if exists "public_upload_receipts_only" on storage.objects;

create policy "public_upload_receipts_only" on storage.objects
for insert
with check (
  bucket_id = 'store-media'
  and name like 'receipts/%'
);

drop policy if exists "admin_update_store_media" on storage.objects;
create policy "admin_update_store_media" on storage.objects
for update to authenticated
using (bucket_id = 'store-media' and public.is_ofra_admin())
with check (bucket_id = 'store-media' and public.is_ofra_admin());

drop policy if exists "admin_delete_store_media" on storage.objects;
create policy "admin_delete_store_media" on storage.objects
for delete to authenticated
using (bucket_id = 'store-media' and public.is_ofra_admin());
