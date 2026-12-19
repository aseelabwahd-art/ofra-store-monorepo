-- Add only missing presentation fields, retaining existing values.
begin;
alter table public.home_sections
  add column if not exists direction text check (direction in ('rtl','ltr')),
  add column if not exists show_banner boolean not null default true;
commit;

-- Inspect live permissions. The SQL Editor session is not an admin-panel JWT.
select c.relname, c.relrowsecurity, p.policyname, p.roles, p.cmd, p.qual, p.with_check,
  has_table_privilege('authenticated',c.oid,'UPDATE') as authenticated_update,
  has_table_privilege('authenticated',c.oid,'INSERT') as authenticated_insert
from pg_class c join pg_namespace n on n.oid=c.relnamespace
left join pg_policies p on p.schemaname=n.nspname and p.tablename=c.relname
where n.nspname='public' and c.relname in
('store_settings','home_sections','categories','brands','products','banners','policies')
order by c.relname,p.policyname;
select to_regprocedure('public.is_ofra_admin()') as admin_function;
