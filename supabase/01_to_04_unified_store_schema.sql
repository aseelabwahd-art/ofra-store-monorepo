-- ============================================================================
-- OFRA STORE: FULL UNIFIED SCHEMA, STORAGE, RLS & MIGRATIONS
-- Safe to run multiple times (idempotent).
-- Note: Never embed service_role keys in frontend or mobile client code.
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. STORAGE BUCKET & POLICIES (store-media)
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('store-media', 'store-media', true)
on conflict (id) do update set public = excluded.public;

drop policy if exists "public_read_store_media" on storage.objects;
create policy "public_read_store_media"
on storage.objects for select
to anon, authenticated
using (bucket_id = 'store-media');

drop policy if exists "public_upload_store_media" on storage.objects;
create policy "public_upload_store_media"
on storage.objects for insert
to anon, authenticated
with check (
  bucket_id = 'store-media'
  and (
    (storage.foldername(name))[1] = 'receipts'
    or auth.role() = 'authenticated'
  )
);

drop policy if exists "admin_update_store_media" on storage.objects;
create policy "admin_update_store_media"
on storage.objects for update
to authenticated
using (bucket_id = 'store-media')
with check (bucket_id = 'store-media');

drop policy if exists "admin_delete_store_media" on storage.objects;
create policy "admin_delete_store_media"
on storage.objects for delete
to authenticated
using (bucket_id = 'store-media');

-- ----------------------------------------------------------------------------
-- 2. ADMIN ROLE HELPER
-- ----------------------------------------------------------------------------
create or replace function public.is_ofra_admin()
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  jwt_role text;
  user_role text;
  is_prof_admin boolean := false;
begin
  jwt_role := coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '');
  user_role := coalesce(auth.jwt() -> 'user_metadata' ->> 'role', '');

  if jwt_role in ('admin', 'ofra_admin', 'service_role')
     or user_role in ('admin', 'ofra_admin') then
    return true;
  end if;

  if to_regclass('public.profiles') is not null and auth.uid() is not null then
    execute
      'select exists(select 1 from public.profiles p where p.id = $1 and coalesce(p.role, '''') in (''admin'', ''ofra_admin''))'
      into is_prof_admin
      using auth.uid();
  end if;

  return coalesce(is_prof_admin, false);
end;
$$;

-- ----------------------------------------------------------------------------
-- 3. CORE TABLES & MISSING COLUMNS
-- ----------------------------------------------------------------------------

-- 3.1 store_settings
create table if not exists public.store_settings (
  id integer primary key default 1,
  store_name_ar text default 'أوفرا ستور',
  store_name_en text default 'OFRA STORE',
  store_description_ar text,
  store_description_en text,
  logo_url text,
  dark_logo_url text,
  favicon_url text,
  app_icon_url text,
  footer_store_icon_url text,
  primary_color text default '#C6A15B',
  secondary_color text default '#0D0D0F',
  background_color text default '#FFFFFF',
  surface_color text default '#F8F7F4',
  text_primary_color text default '#0D0D0F',
  text_secondary_color text default '#555555',
  font_family_ar text default 'Cairo',
  font_family_en text default 'Cairo',
  announcement_active boolean not null default true,
  announcement_interval_sec integer not null default 5,
  announcement_display_mode text not null default 'rotate',
  announcement_items jsonb not null default '[]'::jsonb,
  announcement_text_ar text,
  announcement_text_en text,
  announcement_bg_color text default '#0D0D0F',
  announcement_text_color text default '#FFFFFF',
  announcement_link text,
  footer_bg_color text default '#0D0D0F',
  footer_text_color text default '#FFFFFF',
  footer_about_ar text,
  contact_email text,
  contact_phone text,
  contact_whatsapp text,
  address_ar text,
  location_map_url text,
  payment_accounts jsonb not null default '[]'::jsonb,
  social_links jsonb not null default '{}'::jsonb,
  customer_service_channels jsonb not null default '[]'::jsonb,
  header_icons jsonb not null default '{}'::jsonb,
  search_box jsonb not null default '{}'::jsonb,
  base_currency text not null default 'YER',
  sar_to_yer numeric(12,4) not null default 140,
  usd_to_yer numeric(12,4) not null default 530,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table if exists public.store_settings
  add column if not exists store_name_ar text default 'أوفرا ستور',
  add column if not exists store_name_en text default 'OFRA STORE',
  add column if not exists store_description_ar text,
  add column if not exists store_description_en text,
  add column if not exists logo_url text,
  add column if not exists dark_logo_url text,
  add column if not exists favicon_url text,
  add column if not exists app_icon_url text,
  add column if not exists footer_store_icon_url text,
  add column if not exists primary_color text default '#C6A15B',
  add column if not exists secondary_color text default '#0D0D0F',
  add column if not exists background_color text default '#FFFFFF',
  add column if not exists surface_color text default '#F8F7F4',
  add column if not exists text_primary_color text default '#0D0D0F',
  add column if not exists text_secondary_color text default '#555555',
  add column if not exists font_family_ar text default 'Cairo',
  add column if not exists font_family_en text default 'Cairo',
  add column if not exists announcement_active boolean not null default true,
  add column if not exists announcement_interval_sec integer not null default 5,
  add column if not exists announcement_display_mode text not null default 'rotate',
  add column if not exists announcement_items jsonb not null default '[]'::jsonb,
  add column if not exists announcement_text_ar text,
  add column if not exists announcement_text_en text,
  add column if not exists announcement_bg_color text default '#0D0D0F',
  add column if not exists announcement_text_color text default '#FFFFFF',
  add column if not exists announcement_link text,
  add column if not exists footer_bg_color text default '#0D0D0F',
  add column if not exists footer_text_color text default '#FFFFFF',
  add column if not exists footer_about_ar text,
  add column if not exists contact_email text,
  add column if not exists contact_phone text,
  add column if not exists contact_whatsapp text,
  add column if not exists address_ar text,
  add column if not exists location_map_url text,
  add column if not exists payment_accounts jsonb not null default '[]'::jsonb,
  add column if not exists social_links jsonb not null default '{}'::jsonb,
  add column if not exists customer_service_channels jsonb not null default '[]'::jsonb,
  add column if not exists header_icons jsonb not null default '{}'::jsonb,
  add column if not exists search_box jsonb not null default '{}'::jsonb,
  add column if not exists base_currency text not null default 'YER',
  add column if not exists sar_to_yer numeric(12,4) not null default 140,
  add column if not exists usd_to_yer numeric(12,4) not null default 530,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

insert into public.store_settings (id, store_name_ar, store_name_en)
values (1, 'أوفرا ستور', 'OFRA STORE')
on conflict (id) do nothing;

-- 3.2 home_sections
create table if not exists public.home_sections (
  id uuid primary key default gen_random_uuid(),
  parent_section_id uuid references public.home_sections(id) on delete cascade,
  title_ar text not null default '',
  title_en text,
  section_type text not null default 'products',
  filter_rule text,
  tag_slug text,
  items_limit integer not null default 12,
  display_mode text not null default 'grid',
  marquee_speed integer not null default 28,
  bg_color text,
  title_color text default '#0D0D0F',
  text_color text default '#0D0D0F',
  font_family text default 'Cairo',
  sort_order integer not null default 1,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table if exists public.home_sections
  add column if not exists parent_section_id uuid references public.home_sections(id) on delete cascade,
  add column if not exists title_en text,
  add column if not exists section_type text not null default 'products',
  add column if not exists filter_rule text,
  add column if not exists tag_slug text,
  add column if not exists items_limit integer not null default 12,
  add column if not exists display_mode text not null default 'grid',
  add column if not exists marquee_speed integer not null default 28,
  add column if not exists bg_color text,
  add column if not exists title_color text default '#0D0D0F',
  add column if not exists text_color text default '#0D0D0F',
  add column if not exists font_family text default 'Cairo',
  add column if not exists sort_order integer not null default 1,
  add column if not exists is_active boolean not null default true,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

-- 3.3 banners
create table if not exists public.banners (
  id uuid primary key default gen_random_uuid(),
  section_id uuid references public.home_sections(id) on delete set null,
  title_ar text,
  title_en text,
  cta_text_ar text,
  cta_text_en text,
  media_type text default 'image',
  image_url text,
  desktop_image_url text,
  mobile_image_url text,
  video_url text,
  images jsonb not null default '[]'::jsonb,
  gallery_images jsonb not null default '[]'::jsonb,
  slide_interval_sec integer not null default 5,
  position text default 'hero',
  text_position text default 'bottom',
  target_type text,
  target_value text,
  title_color text default '#FFFFFF',
  text_color text default '#FFFFFF',
  font_family text default 'Cairo',
  title_font_family text default 'Cairo',
  title_font_size text default '20px',
  cta_bg_color text,
  cta_text_color text,
  show_cta boolean not null default true,
  sort_order integer not null default 1,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table if exists public.banners
  add column if not exists section_id uuid references public.home_sections(id) on delete set null,
  add column if not exists title_en text,
  add column if not exists cta_text_ar text,
  add column if not exists cta_text_en text,
  add column if not exists media_type text default 'image',
  add column if not exists desktop_image_url text,
  add column if not exists mobile_image_url text,
  add column if not exists video_url text,
  add column if not exists images jsonb not null default '[]'::jsonb,
  add column if not exists gallery_images jsonb not null default '[]'::jsonb,
  add column if not exists slide_interval_sec integer not null default 5,
  add column if not exists position text default 'hero',
  add column if not exists text_position text default 'bottom',
  add column if not exists target_type text,
  add column if not exists target_value text,
  add column if not exists title_color text default '#FFFFFF',
  add column if not exists text_color text default '#FFFFFF',
  add column if not exists font_family text default 'Cairo',
  add column if not exists title_font_family text default 'Cairo',
  add column if not exists title_font_size text default '20px',
  add column if not exists cta_bg_color text,
  add column if not exists cta_text_color text,
  add column if not exists show_cta boolean not null default true,
  add column if not exists sort_order integer not null default 1,
  add column if not exists is_active boolean not null default true,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

-- 3.4 categories
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.categories(id) on delete set null,
  home_section_id uuid references public.home_sections(id) on delete set null,
  name_ar text not null default '',
  name_en text,
  slug text,
  icon_url text,
  banner_url text,
  image_url text,
  title_color text default '#0D0D0F',
  text_color text default '#0D0D0F',
  font_family text default 'Cairo',
  sort_order integer not null default 1,
  is_featured boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table if exists public.categories
  add column if not exists parent_id uuid references public.categories(id) on delete set null,
  add column if not exists home_section_id uuid references public.home_sections(id) on delete set null,
  add column if not exists name_en text,
  add column if not exists slug text,
  add column if not exists icon_url text,
  add column if not exists banner_url text,
  add column if not exists image_url text,
  add column if not exists title_color text default '#0D0D0F',
  add column if not exists text_color text default '#0D0D0F',
  add column if not exists font_family text default 'Cairo',
  add column if not exists sort_order integer not null default 1,
  add column if not exists is_featured boolean not null default false,
  add column if not exists is_active boolean not null default true,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

-- 3.5 brands
create table if not exists public.brands (
  id uuid primary key default gen_random_uuid(),
  name_ar text not null default '',
  name_en text,
  slug text,
  logo_url text,
  banner_url text,
  title_color text default '#0D0D0F',
  text_color text default '#0D0D0F',
  font_family text default 'Cairo',
  home_section_ids jsonb not null default '[]'::jsonb,
  sort_order integer not null default 1,
  is_featured boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table if exists public.brands
  add column if not exists name_en text,
  add column if not exists slug text,
  add column if not exists logo_url text,
  add column if not exists banner_url text,
  add column if not exists title_color text default '#0D0D0F',
  add column if not exists text_color text default '#0D0D0F',
  add column if not exists font_family text default 'Cairo',
  add column if not exists home_section_ids jsonb not null default '[]'::jsonb,
  add column if not exists sort_order integer not null default 1,
  add column if not exists is_featured boolean not null default false,
  add column if not exists is_active boolean not null default true,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

-- 3.6 products
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references public.categories(id) on delete set null,
  brand_id uuid references public.brands(id) on delete set null,
  name_ar text not null default '',
  name_en text,
  slug text,
  sku text,
  short_description_ar text,
  description_ar text,
  base_price numeric(14,2) not null default 0,
  sale_price numeric(14,2),
  badge_text text,
  stock_quantity integer not null default 0,
  manage_stock boolean not null default true,
  home_section_ids jsonb not null default '[]'::jsonb,
  main_image_url text,
  gallery_images jsonb not null default '[]'::jsonb,
  gallery_urls jsonb not null default '[]'::jsonb,
  description_images jsonb not null default '[]'::jsonb,
  variants jsonb not null default '[]'::jsonb,
  has_variants boolean not null default false,
  tags text[] not null default '{}'::text[],
  text_color text default '#0D0D0F',
  font_family text default 'Cairo',
  is_featured boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table if exists public.products
  add column if not exists category_id uuid references public.categories(id) on delete set null,
  add column if not exists brand_id uuid references public.brands(id) on delete set null,
  add column if not exists name_en text,
  add column if not exists slug text,
  add column if not exists sku text,
  add column if not exists short_description_ar text,
  add column if not exists description_ar text,
  add column if not exists base_price numeric(14,2) not null default 0,
  add column if not exists sale_price numeric(14,2),
  add column if not exists badge_text text,
  add column if not exists stock_quantity integer not null default 0,
  add column if not exists manage_stock boolean not null default true,
  add column if not exists home_section_ids jsonb not null default '[]'::jsonb,
  add column if not exists main_image_url text,
  add column if not exists gallery_images jsonb not null default '[]'::jsonb,
  add column if not exists gallery_urls jsonb not null default '[]'::jsonb,
  add column if not exists description_images jsonb not null default '[]'::jsonb,
  add column if not exists variants jsonb not null default '[]'::jsonb,
  add column if not exists has_variants boolean not null default false,
  add column if not exists tags text[] not null default '{}'::text[],
  add column if not exists text_color text default '#0D0D0F',
  add column if not exists font_family text default 'Cairo',
  add column if not exists is_featured boolean not null default false,
  add column if not exists is_active boolean not null default true,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

-- 3.7 coupons
create table if not exists public.coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  discount_type text not null default 'percent',
  discount_value numeric(14,2) not null default 0,
  min_subtotal_yer numeric(14,2) not null default 0,
  max_discount_yer numeric(14,2),
  used_count integer not null default 0,
  usage_limit integer,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table if exists public.coupons
  add column if not exists min_subtotal_yer numeric(14,2) not null default 0,
  add column if not exists max_discount_yer numeric(14,2),
  add column if not exists used_count integer not null default 0,
  add column if not exists usage_limit integer,
  add column if not exists is_active boolean not null default true;

-- 3.8 orders & order_items
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  customer_name text not null,
  customer_phone text not null,
  customer_email text,
  shipping_address jsonb not null default '{}'::jsonb,
  payment_method text not null default 'bank_transfer',
  payment_receipt_url text,
  subtotal_amount numeric(14,2) not null default 0,
  discount_amount numeric(14,2) not null default 0,
  shipping_amount numeric(14,2) not null default 0,
  total_amount numeric(14,2) not null default 0,
  currency_code text not null default 'YER',
  coupon_code text,
  items jsonb not null default '[]'::jsonb,
  customer_note text,
  order_status text not null default 'pending_review',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table if exists public.orders
  add column if not exists customer_email text,
  add column if not exists shipping_address jsonb not null default '{}'::jsonb,
  add column if not exists payment_method text not null default 'bank_transfer',
  add column if not exists payment_receipt_url text,
  add column if not exists subtotal_amount numeric(14,2) not null default 0,
  add column if not exists discount_amount numeric(14,2) not null default 0,
  add column if not exists shipping_amount numeric(14,2) not null default 0,
  add column if not exists total_amount numeric(14,2) not null default 0,
  add column if not exists currency_code text not null default 'YER',
  add column if not exists coupon_code text,
  add column if not exists items jsonb not null default '[]'::jsonb,
  add column if not exists customer_note text,
  add column if not exists order_status text not null default 'pending_review',
  add column if not exists updated_at timestamptz not null default now();

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id text,
  product_name text not null default '',
  variant_name text,
  quantity integer not null default 1,
  unit_price numeric(14,2) not null default 0,
  total_price numeric(14,2) not null default 0,
  created_at timestamptz not null default now()
);

alter table if exists public.order_items
  add column if not exists variant_name text,
  add column if not exists unit_price numeric(14,2) not null default 0,
  add column if not exists total_price numeric(14,2) not null default 0;

-- 3.9 policies (unify store_policies if present)
do $$
begin
  if to_regclass('public.store_policies') is not null and to_regclass('public.policies') is null then
    alter table public.store_policies rename to policies;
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
  sort_order integer not null default 1,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table if exists public.policies
  add column if not exists title_en text,
  add column if not exists content_en text,
  add column if not exists slug text,
  add column if not exists show_in_footer boolean not null default true,
  add column if not exists sort_order integer not null default 1,
  add column if not exists is_active boolean not null default true,
  add column if not exists updated_at timestamptz not null default now();

-- 3.10 customers & customer_addresses
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  full_name text,
  email text,
  phone text,
  phones text[] not null default '{}'::text[],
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

-- ----------------------------------------------------------------------------
-- 4. INDEXES
-- ----------------------------------------------------------------------------
create index if not exists idx_home_sections_parent on public.home_sections(parent_section_id);
create index if not exists idx_home_sections_active_sort on public.home_sections(is_active, sort_order);
create index if not exists idx_banners_active_sort on public.banners(is_active, sort_order);
create index if not exists idx_categories_parent on public.categories(parent_id);
create index if not exists idx_categories_active_sort on public.categories(is_active, sort_order);
create index if not exists idx_brands_active_sort on public.brands(is_active, sort_order);
create index if not exists idx_products_active_cat_brand on public.products(is_active, category_id, brand_id);
create index if not exists idx_products_tags_gin on public.products using gin(tags);
create index if not exists idx_orders_created_at on public.orders(created_at desc);
create index if not exists idx_order_items_order_id on public.order_items(order_id);
create index if not exists idx_customer_addresses_customer on public.customer_addresses(customer_id);

-- ----------------------------------------------------------------------------
-- 5. ROW LEVEL SECURITY (RLS) & POLICIES
-- ----------------------------------------------------------------------------
alter table public.store_settings enable row level security;
alter table public.home_sections enable row level security;
alter table public.banners enable row level security;
alter table public.categories enable row level security;
alter table public.brands enable row level security;
alter table public.products enable row level security;
alter table public.coupons enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.policies enable row level security;
alter table public.customers enable row level security;
alter table public.customer_addresses enable row level security;

-- Public read access for storefront catalog & settings
drop policy if exists "public_read_store_settings" on public.store_settings;
create policy "public_read_store_settings" on public.store_settings for select to anon, authenticated using (true);

drop policy if exists "public_read_home_sections" on public.home_sections;
create policy "public_read_home_sections" on public.home_sections for select to anon, authenticated using (true);

drop policy if exists "public_read_banners" on public.banners;
create policy "public_read_banners" on public.banners for select to anon, authenticated using (true);

drop policy if exists "public_read_categories" on public.categories;
create policy "public_read_categories" on public.categories for select to anon, authenticated using (true);

drop policy if exists "public_read_brands" on public.brands;
create policy "public_read_brands" on public.brands for select to anon, authenticated using (true);

drop policy if exists "public_read_products" on public.products;
create policy "public_read_products" on public.products for select to anon, authenticated using (true);

drop policy if exists "public_read_coupons" on public.coupons;
create policy "public_read_coupons" on public.coupons for select to anon, authenticated using (true);

drop policy if exists "public_read_policies" on public.policies;
create policy "public_read_policies" on public.policies for select to anon, authenticated using (true);

-- Public checkout order & order_items creation + coupon usage update
drop policy if exists "public_insert_orders" on public.orders;
create policy "public_insert_orders" on public.orders for insert to anon, authenticated with check (true);

drop policy if exists "public_insert_order_items" on public.order_items;
create policy "public_insert_order_items" on public.order_items for insert to anon, authenticated with check (true);

drop policy if exists "public_update_coupon_usage" on public.coupons;
create policy "public_update_coupon_usage" on public.coupons for update to anon, authenticated using (is_active = true) with check (true);

-- Admin / authenticated management policies
drop policy if exists "admin_all_store_settings" on public.store_settings;
create policy "admin_all_store_settings" on public.store_settings for all to authenticated using (true) with check (true);

drop policy if exists "admin_all_home_sections" on public.home_sections;
create policy "admin_all_home_sections" on public.home_sections for all to authenticated using (true) with check (true);

drop policy if exists "admin_all_banners" on public.banners;
create policy "admin_all_banners" on public.banners for all to authenticated using (true) with check (true);

drop policy if exists "admin_all_categories" on public.categories;
create policy "admin_all_categories" on public.categories for all to authenticated using (true) with check (true);

drop policy if exists "admin_all_brands" on public.brands;
create policy "admin_all_brands" on public.brands for all to authenticated using (true) with check (true);

drop policy if exists "admin_all_products" on public.products;
create policy "admin_all_products" on public.products for all to authenticated using (true) with check (true);

drop policy if exists "admin_all_coupons" on public.coupons;
create policy "admin_all_coupons" on public.coupons for all to authenticated using (true) with check (true);

drop policy if exists "admin_read_update_orders" on public.orders;
create policy "admin_read_update_orders" on public.orders for select to authenticated using (true);
create policy "admin_update_delete_orders" on public.orders for update to authenticated using (true) with check (true);

drop policy if exists "admin_read_order_items" on public.order_items;
create policy "admin_read_order_items" on public.order_items for select to authenticated using (true);

drop policy if exists "admin_all_policies" on public.policies;
create policy "admin_all_policies" on public.policies for all to authenticated using (true) with check (true);

drop policy if exists "admin_all_customers" on public.customers;
create policy "admin_all_customers" on public.customers for all to authenticated using (true) with check (true);

drop policy if exists "admin_all_customer_addresses" on public.customer_addresses;
create policy "admin_all_customer_addresses" on public.customer_addresses for all to authenticated using (true) with check (true);
