-- Requires 12_staff_permissions.sql. Permissive policies combine with OR.
begin;
drop policy if exists admin_all_store_settings on public.store_settings;
drop policy if exists ofra_owner_update_settings on public.store_settings;
create policy ofra_owner_update_settings on public.store_settings
for update to authenticated
using ((select public.ofra_my_permissions()->>'role') = 'owner')
with check ((select public.ofra_my_permissions()->>'role') = 'owner');
commit;
