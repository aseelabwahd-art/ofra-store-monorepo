-- ============================================================================
-- OFRA STORE: 04  unify policies table + create customers tables if missing
-- Safe to run more than once. Run AFTER 01, 02, 03 and after 00_schema_check.sql.
-- ============================================================================

-- 1) One policies table: public.policies (used by 01/02 SQL, Flutter app, admin and storefront)
do $$
begin
  if to_regclass('public.store_policies') is not null and to_regclass('public.policies') is null then
    alter table public.store_policies rename to policies;
    raise notice 'store_policies renamed to policies';
  elsif to_regclass('public.store_policies') is not null and to_regclass('public.policies') is not null then
    raise notice 'BOTH store_policies and policies exist. Rows were NOT merged: compare them, copy what you need into policies, then drop store_policies manually.';
  end if;
end $$;

create table if not exists public.policies (
  id uuid primary key default gen_random_uuid(),
  title_ar text not null default '',
  title_en text,
  content_ar text not null default '',
  content_en text,
  slug text,
  show_in_footer boolean not null default true,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

alter table public.policies add column if not exists title_en text;
alter table public.policies add column if not exists content_en text;
alter table public.policies add column if not exists slug text;
alter table public.policies add column if not exists show_in_footer boolean not null default true;
alter table public.policies add column if not exists sort_order integer not null default 0;
alter table public.policies add column if not exists is_active boolean not null default true;
alter table public.policies add column if not exists updated_at timestamptz not null default now();
alter table public.policies add column if not exists created_at timestamptz not null default now();

-- 2) Customers (read by admin/js/customers.js)
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  full_name text,
  email text,
  phone text,
  phones text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.customer_addresses (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references public.customers(id) on delete cascade,
  governorate text,
  city text,
  street text,
  full_address text,
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_customer_addresses_customer on public.customer_addresses(customer_id);

alter table public.customers enable row level security;
alter table public.customer_addresses enable row level security;

-- 3) Admin-only access to the new tables (needs public.is_ofra_admin() from 02)
do $$
begin
  if to_regprocedure('public.is_ofra_admin()') is not null then
    execute 'drop policy if exists "admin_all_customers" on public.customers';
    execute 'create policy "admin_all_customers" on public.customers for all to authenticated using (public.is_ofra_admin()) with check (public.is_ofra_admin())';
    execute 'drop policy if exists "admin_all_customer_addresses" on public.customer_addresses';
    execute 'create policy "admin_all_customer_addresses" on public.customer_addresses for all to authenticated using (public.is_ofra_admin()) with check (public.is_ofra_admin())';
  else
    raise notice 'public.is_ofra_admin() not found: run 02_rls_admin_hardening.sql first, then run this file again.';
  end if;
end $$;
