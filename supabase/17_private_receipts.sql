-- Existing installations after 12_staff_permissions.sql. See RECEIPTS_AR.md.
begin;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('payment-receipts', 'payment-receipts', false, 5242880,
        array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "public_read_store_media" on storage.objects;
create policy "public_read_store_media" on storage.objects
for select to anon, authenticated using (bucket_id = 'store-media' and name not like 'receipts/%');

drop policy if exists "public_upload_receipts_only" on storage.objects;
drop policy if exists "public_upload_store_media" on storage.objects;
drop policy if exists "admin_upload_store_media" on storage.objects;
create policy "admin_upload_store_media" on storage.objects
for insert to authenticated with check (
  bucket_id = 'store-media' and name not like 'receipts/%' and public.is_ofra_admin()
);

-- Storage enforces MIME and size at bucket level, including raw REST uploads.
-- INSERT preflight can run before object metadata is populated.
create policy "public_upload_receipts_only" on storage.objects
for insert to anon, authenticated with check (
  bucket_id = 'payment-receipts'
  and name ~* '^receipts/[^/[:cntrl:]]{1,128}[.](jpe?g|png|webp)$'
);

drop policy if exists "admin_update_store_media" on storage.objects;
create policy "admin_update_store_media" on storage.objects
for update to authenticated
using (bucket_id = 'store-media' and name not like 'receipts/%' and public.is_ofra_admin())
with check (bucket_id = 'store-media' and name not like 'receipts/%' and public.is_ofra_admin());

-- ofra_my_permissions checks the confirmed Auth user and current membership.
drop policy if exists "staff_read_payment_receipts" on storage.objects;
create policy "staff_read_payment_receipts" on storage.objects
for select to authenticated using (
  -- Allow staff to sign legacy receipts while the Storage move is in progress.
  bucket_id in ('payment-receipts','store-media')
  and name ~* '^receipts/[^/[:cntrl:]]{1,128}[.](jpe?g|png|webp)$'
  and ((select public.ofra_my_permissions())->'permissions') ? 'orders.read'
);

commit;
