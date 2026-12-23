-- Read-only checks after migrations 19, 20, and 22 through 27. Expect true in each column.
select
  exists (
    select from information_schema.columns
    where table_schema='public' and table_name='order_items' and column_name='product_name'
  ) as order_items_product_name_present,
  exists (
    select from information_schema.columns
    where table_schema='public' and table_name='order_items'
      and column_name='product_id' and udt_name='uuid'
  ) as order_items_product_id_uuid,
  exists (
    select from information_schema.columns
    where table_schema='public' and table_name='order_items'
      and column_name='product_name_ar' and udt_name='text'
  ) as order_items_product_name_ar_present,
  not exists (
    select from (values ('anon'),('authenticated')) roles(r)
    cross join (values ('public.orders'),('public.order_items'),('ofra_staff.members')) objects(t)
    where has_table_privilege(r,t,'SELECT,INSERT,UPDATE,DELETE')
  ) as browser_table_access_blocked,
  not exists (
    select from pg_policies
    where (schemaname,tablename) in (('public','orders'),('public','order_items'),('ofra_staff','members'))
      and permissive='PERMISSIVE' and roles && array['anon','authenticated','public']::name[]
  ) as no_browser_allow_all,
  not has_function_privilege('anon','public.ofra_submit_order(jsonb,uuid)','execute')
    and not has_function_privilege('authenticated','public.ofra_submit_order(jsonb,uuid)','execute')
    and has_function_privilege('service_role','public.ofra_submit_order(jsonb,uuid)','execute')
    and not has_table_privilege('service_role','public.orders','INSERT')
    and not has_table_privilege('service_role','public.order_items','INSERT') as worker_only,
  has_function_privilege('authenticated','public.ofra_my_account()','execute')
    and has_function_privilege('authenticated','public.ofra_admin_orders(text,uuid,text,jsonb,integer)','execute')
    and not has_function_privilege('anon','public.ofra_my_account()','execute')
    and not has_function_privilege('anon','public.ofra_admin_orders(text,uuid,text,jsonb,integer)','execute')
    as session_rpcs,
  position('shipping_zone_required' in pg_get_functiondef(
    'public.ofra_submit_order(jsonb,uuid)'::regprocedure
  )) > 0 as shipping_zone_validation,
  position('as t(product_id uuid,' in pg_get_functiondef(
    'public.ofra_submit_order(jsonb,uuid)'::regprocedure
  )) > 0 as checkout_product_id_uuid,
  position('custom_area_name' in pg_get_functiondef(
    'public.ofra_submit_order(jsonb,uuid)'::regprocedure
  )) > 0 as custom_area_checkout,
  position('product_name_ar' in pg_get_functiondef(
    'public.ofra_submit_order(jsonb,uuid)'::regprocedure
  )) > 0 as checkout_product_name_ar,
  position('btrim(label)=nullif(btrim(item->>' in pg_get_functiondef(
    'public.ofra_submit_order(jsonb,uuid)'::regprocedure
  )) > 0 as checkout_variant_name_fallback,
  position('image/gif' in pg_get_functiondef(
    'public.ofra_submit_order(jsonb,uuid)'::regprocedure
  )) > 0 as checkout_gif_receipts,
  position('jsonb_array_elements(coalesce(product.variants' in pg_get_functiondef(
    'public.ofra_submit_order(jsonb,uuid)'::regprocedure
  )) > 0 as checkout_stale_variant_id_fallback,
  (select count(*)=2 from pg_trigger where tgrelid='public.orders'::regclass
    and tgname in ('ofra_bind_buyer','ofra_order_changed') and tgenabled in ('O','A')) as account_triggers;
