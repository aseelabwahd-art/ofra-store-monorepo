-- Read-only production check. Run in the SQL Editor after 18_trusted_admin.sql.
-- No account identifiers or receipt names are returned.
with fn as (
  select pg_get_functiondef('public.is_ofra_admin()'::regprocedure) as body
), policies as (
  select * from pg_policies where schemaname='public'
)
select
  body like '%public.ofra_my_permissions()%'
    and body like '%''owner'',''manager''%'
    and body !~* 'metadata|auth[.]jwt|profiles|@' as trusted_admin,
  not has_function_privilege('anon','public.is_ofra_admin()', 'execute')
    and has_function_privilege('authenticated','public.is_ofra_admin()', 'execute')
    as admin_grants_ok,
  (select count(*) from ofra_staff.members m join auth.users u on u.id=m.user_id
    where m.role='owner' and u.email_confirmed_at is not null
      and lower(u.email)=m.email) as active_owners,
  (select count(*) from policies where tablename='store_settings'
    and cmd in ('UPDATE','ALL') and permissive='PERMISSIVE'
    and roles && array['authenticated','public']::name[]
  ) = 1 and exists (select from policies where tablename='store_settings'
    and policyname='ofra_owner_update_settings' and cmd='UPDATE'
    and qual like '%ofra_my_permissions%owner%' and with_check like '%ofra_my_permissions%owner%')
    as owner_settings_only,
  not exists (select from policies where policyname in
    ('admin_all_orders','admin_all_order_items','public_update_coupon_usage'))
    as old_policies_removed,
  (to_regprocedure('public.ofra_submit_order(jsonb,uuid)') is not null
    or exists (select from pg_trigger where tgrelid='public.orders'::regclass
      and tgname='ofra_count_checkout_coupon' and tgenabled in ('O','A'))) as coupon_accounting,
  exists (select from storage.buckets where id='payment-receipts' and not public
    and file_size_limit=5242880) as private_receipt_bucket,
  exists (select from pg_policies where schemaname='storage' and tablename='objects'
    and policyname='staff_read_payment_receipts' and qual like '%orders.read%') as receipt_policy,
  (select count(*) from storage.objects where bucket_id='store-media'
    and name like 'receipts/%') as remaining_public_receipts
from fn;
