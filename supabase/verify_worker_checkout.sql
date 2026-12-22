-- Read-only checks after migrations 19 and 20. Expect true in each column.
select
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
  (select count(*)=2 from pg_trigger where tgrelid='public.orders'::regclass
    and tgname in ('ofra_bind_buyer','ofra_order_changed') and tgenabled in ('O','A')) as account_triggers;
