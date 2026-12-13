-- ============================================================================
-- OFRA STORE (أوفرا ستور) - FULL SUPABASE SCHEMA, MIGRATIONS, RLS & STORAGE
-- Safe to run multiple times in Supabase SQL Editor.
-- ============================================================================

create extension if not exists "pgcrypto";

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table if not exists public.store_settings (
  id uuid primary key default gen_random_uuid(),
  store_name_ar text not null default 'أوفرا ستور',
  store_name_en text not null default 'OFRA STORE',
  logo_url text,
  header_icons jsonb not null default '{
    "menu": {"mode": "icon", "color": "#FFFFFF", "image_url": null},
    "language": {"mode": "icon", "color": "#D4AF37", "image_url": null},
    "home": {"mode": "icon", "color": "#FFFFFF", "image_url": null},
    "currency": {"mode": "icon", "color": "#D4AF37", "image_url": null},
    "account": {"mode": "icon", "color": "#FFFFFF", "image_url": null},
    "cart": {"mode": "icon", "color": "#D4AF37", "image_url": null},
    "search": {"mode": "icon", "color": "#D4AF37", "image_url": null},
    "search_box": {
      "bg_color": "#FFFFFF",
      "text_color": "#0D0D0F",
      "placeholder_color": "#6E6D73",
      "border_color": "#C6A15B",
      "font_family": "inherit",
      "icon_url": null
    }
  }'::jsonb,
  sar_rate numeric(12, 4) not null default 140.0,
  usd_rate numeric(12, 4) not null default 530.0,
  sanaa_shipping_yer numeric(12, 2) not null default 1500.0,
  governorates_shipping_yer numeric(12, 2) not null default 3500.0,
  announcements jsonb not null default '[]'::jsonb,
  payment_accounts jsonb not null default '[]'::jsonb,
  default_text_color text not null default '#0D0D0F',
  default_font_family text not null default 'inherit',
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

alter table public.store_settings add column if not exists store_name_ar text not null default 'أوفرا ستور';
alter table public.store_settings add column if not exists store_name_en text not null default 'OFRA STORE';
alter table public.store_settings add column if not exists logo_url text;
alter table public.store_settings add column if not exists header_icons jsonb not null default '{}'::jsonb;
alter table public.store_settings add column if not exists sar_rate numeric(12, 4) not null default 140.0;
alter table public.store_settings add column if not exists usd_rate numeric(12, 4) not null default 530.0;
alter table public.store_settings add column if not exists sanaa_shipping_yer numeric(12, 2) not null default 1500.0;
alter table public.store_settings add column if not exists governorates_shipping_yer numeric(12, 2) not null default 3500.0;
alter table public.store_settings add column if not exists announcements jsonb not null default '[]'::jsonb;
alter table public.store_settings add column if not exists payment_accounts jsonb not null default '[]'::jsonb;
alter table public.store_settings add column if not exists default_text_color text not null default '#0D0D0F';
alter table public.store_settings add column if not exists default_font_family text not null default 'inherit';
alter table public.store_settings add column if not exists updated_at timestamptz not null default now();
alter table public.store_settings add column if not exists created_at timestamptz not null default now();

drop trigger if exists trg_store_settings_updated_at on public.store_settings;
create trigger trg_store_settings_updated_at
before update on public.store_settings
for each row execute function public.set_updated_at();

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.categories(id) on delete set null,
  name_ar text not null,
  name_en text,
  slug text unique,
  image_url text,
  text_color text not null default '#0D0D0F',
  font_family text not null default 'inherit',
  sort_order integer not null default 0,
  is_active boolean not null default true,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

alter table public.categories add column if not exists parent_id uuid references public.categories(id) on delete set null;
alter table public.categories add column if not exists name_en text;
alter table public.categories add column if not exists slug text;
alter table public.categories add column if not exists image_url text;
alter table public.categories add column if not exists text_color text not null default '#0D0D0F';
alter table public.categories add column if not exists font_family text not null default 'inherit';
alter table public.categories add column if not exists sort_order integer not null default 0;
alter table public.categories add column if not exists is_active boolean not null default true;
alter table public.categories add column if not exists updated_at timestamptz not null default now();
alter table public.categories add column if not exists created_at timestamptz not null default now();

create index if not exists idx_categories_parent_id on public.categories(parent_id);
create index if not exists idx_categories_active_sort on public.categories(is_active, sort_order);

drop trigger if exists trg_categories_updated_at on public.categories;
create trigger trg_categories_updated_at
before update on public.categories
for each row execute function public.set_updated_at();

create table if not exists public.brands (
  id uuid primary key default gen_random_uuid(),
  name_ar text not null,
  name_en text,
  slug text unique,
  logo_url text,
  text_color text not null default '#0D0D0F',
  font_family text not null default 'inherit',
  sort_order integer not null default 0,
  is_active boolean not null default true,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

alter table public.brands add column if not exists text_color text not null default '#0D0D0F';
alter table public.brands add column if not exists font_family text not null default 'inherit';
alter table public.brands add column if not exists sort_order integer not null default 0;
alter table public.brands add column if not exists is_active boolean not null default true;
alter table public.brands add column if not exists updated_at timestamptz not null default now();

drop trigger if exists trg_brands_updated_at on public.brands;
create trigger trg_brands_updated_at
before update on public.brands
for each row execute function public.set_updated_at();

create table if not exists public.banners (
  id uuid primary key default gen_random_uuid(),
  title_ar text,
  title_en text,
  subtitle_ar text,
  subtitle_en text,
  image_url text not null,
  link_url text,
  text_color text not null default '#FFFFFF',
  font_family text not null default 'inherit',
  sort_order integer not null default 0,
  is_active boolean not null default true,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

alter table public.banners add column if not exists title_en text;
alter table public.banners add column if not exists subtitle_ar text;
alter table public.banners add column if not exists subtitle_en text;
alter table public.banners add column if not exists link_url text;
alter table public.banners add column if not exists text_color text not null default '#FFFFFF';
alter table public.banners add column if not exists font_family text not null default 'inherit';
alter table public.banners add column if not exists sort_order integer not null default 0;
alter table public.banners add column if not exists is_active boolean not null default true;
alter table public.banners add column if not exists updated_at timestamptz not null default now();

create index if not exists idx_banners_active_sort on public.banners(is_active, sort_order);

drop trigger if exists trg_banners_updated_at on public.banners;
create trigger trg_banners_updated_at
before update on public.banners
for each row execute function public.set_updated_at();

create table if not exists public.home_sections (
  id uuid primary key default gen_random_uuid(),
  title_ar text not null,
  title_en text,
  section_type text not null default 'products',
  filter_rule jsonb not null default '{}'::jsonb,
  category_id uuid references public.categories(id) on delete set null,
  brand_id uuid references public.brands(id) on delete set null,
  text_color text not null default '#0D0D0F',
  font_family text not null default 'inherit',
  sort_order integer not null default 0,
  is_active boolean not null default true,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

alter table public.home_sections add column if not exists title_en text;
alter table public.home_sections add column if not exists section_type text not null default 'products';
alter table public.home_sections add column if not exists filter_rule jsonb not null default '{}'::jsonb;
alter table public.home_sections add column if not exists category_id uuid references public.categories(id) on delete set null;
alter table public.home_sections add column if not exists brand_id uuid references public.brands(id) on delete set null;
alter table public.home_sections add column if not exists text_color text not null default '#0D0D0F';
alter table public.home_sections add column if not exists font_family text not null default 'inherit';
alter table public.home_sections add column if not exists sort_order integer not null default 0;
alter table public.home_sections add column if not exists is_active boolean not null default true;
alter table public.home_sections add column if not exists updated_at timestamptz not null default now();

create index if not exists idx_home_sections_active_sort on public.home_sections(is_active, sort_order);

drop trigger if exists trg_home_sections_updated_at on public.home_sections;
create trigger trg_home_sections_updated_at
before update on public.home_sections
for each row execute function public.set_updated_at();

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  sku text,
  slug text unique,
  name_ar text not null,
  name_en text,
  short_description_ar text,
  description_ar text,
  main_image_url text,
  gallery_urls jsonb not null default '[]'::jsonb,
  base_price numeric(12, 2) not null default 0,
  sale_price numeric(12, 2),
  stock_quantity integer not null default 0,
  manage_stock boolean not null default true,
  is_featured boolean not null default false,
  is_best_seller boolean not null default false,
  is_new boolean not null default false,
  is_active boolean not null default true,
  category_id uuid references public.categories(id) on delete set null,
  brand_id uuid references public.brands(id) on delete set null,
  text_color text not null default '#0D0D0F',
  font_family text not null default 'inherit',
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

alter table public.products add column if not exists sku text;
alter table public.products add column if not exists slug text;
alter table public.products add column if not exists name_en text;
alter table public.products add column if not exists short_description_ar text;
alter table public.products add column if not exists description_ar text;
alter table public.products add column if not exists main_image_url text;
alter table public.products add column if not exists gallery_urls jsonb not null default '[]'::jsonb;
alter table public.products add column if not exists base_price numeric(12, 2) not null default 0;
alter table public.products add column if not exists sale_price numeric(12, 2);
alter table public.products add column if not exists stock_quantity integer not null default 0;
alter table public.products add column if not exists manage_stock boolean not null default true;
alter table public.products add column if not exists is_featured boolean not null default false;
alter table public.products add column if not exists is_best_seller boolean not null default false;
alter table public.products add column if not exists is_new boolean not null default false;
alter table public.products add column if not exists is_active boolean not null default true;
alter table public.products add column if not exists category_id uuid references public.categories(id) on delete set null;
alter table public.products add column if not exists brand_id uuid references public.brands(id) on delete set null;
alter table public.products add column if not exists text_color text not null default '#0D0D0F';
alter table public.products add column if not exists font_family text not null default 'inherit';
alter table public.products add column if not exists updated_at timestamptz not null default now();

create index if not exists idx_products_active_sku on public.products(is_active, sku);
create index if not exists idx_products_category_id on public.products(category_id);
create index if not exists idx_products_brand_id on public.products(brand_id);
create index if not exists idx_products_slug on public.products(slug);

drop trigger if exists trg_products_updated_at on public.products;
create trigger trg_products_updated_at
before update on public.products
for each row execute function public.set_updated_at();

create table if not exists public.coupons (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  discount_type text not null default 'percent',
  discount_value numeric(12, 2) not null default 0,
  min_order_amount numeric(12, 2) not null default 0,
  is_active boolean not null default true,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.policies (
  id uuid primary key default gen_random_uuid(),
  title_ar text not null,
  title_en text,
  content_ar text not null,
  content_en text,
  show_in_footer boolean not null default true,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

alter table public.policies add column if not exists show_in_footer boolean not null default true;
alter table public.policies add column if not exists sort_order integer not null default 0;
alter table public.policies add column if not exists is_active boolean not null default true;
alter table public.policies add column if not exists updated_at timestamptz not null default now();

drop trigger if exists trg_policies_updated_at on public.policies;
create trigger trg_policies_updated_at
before update on public.policies
for each row execute function public.set_updated_at();

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text unique not null,
  customer_name text not null,
  customer_phone text not null,
  customer_email text,
  shipping_address jsonb not null default '{}'::jsonb,
  payment_method text not null default 'cod',
  payment_receipt_url text,
  subtotal_amount numeric(12, 2) not null default 0,
  discount_amount numeric(12, 2) not null default 0,
  shipping_amount numeric(12, 2) not null default 0,
  total_amount numeric(12, 2) not null default 0,
  currency_code text not null default 'YER',
  coupon_code text,
  items jsonb not null default '[]'::jsonb,
  customer_note text,
  order_status text not null default 'pending_review',
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

alter table public.orders add column if not exists customer_email text;
alter table public.orders add column if not exists shipping_address jsonb not null default '{}'::jsonb;
alter table public.orders add column if not exists payment_receipt_url text;
alter table public.orders add column if not exists subtotal_amount numeric(12, 2) not null default 0;
alter table public.orders add column if not exists discount_amount numeric(12, 2) not null default 0;
alter table public.orders add column if not exists shipping_amount numeric(12, 2) not null default 0;
alter table public.orders add column if not exists total_amount numeric(12, 2) not null default 0;
alter table public.orders add column if not exists currency_code text not null default 'YER';
alter table public.orders add column if not exists coupon_code text;
alter table public.orders add column if not exists items jsonb not null default '[]'::jsonb;
alter table public.orders add column if not exists customer_note text;
alter table public.orders add column if not exists order_status text not null default 'pending_review';
alter table public.orders add column if not exists updated_at timestamptz not null default now();

create index if not exists idx_orders_created_at on public.orders(created_at desc);
create index if not exists idx_orders_status on public.orders(order_status);

drop trigger if exists trg_orders_updated_at on public.orders;
create trigger trg_orders_updated_at
before update on public.orders
for each row execute function public.set_updated_at();

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  variant_name text,
  quantity integer not null default 1,
  unit_price numeric(12, 2) not null default 0,
  total_price numeric(12, 2) not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_order_items_order_id on public.order_items(order_id);

insert into public.store_settings (store_name_ar, store_name_en)
select 'أوفرا ستور', 'OFRA STORE'
where not exists (select 1 from public.store_settings);

alter table public.store_settings enable row level security;
alter table public.categories enable row level security;
alter table public.brands enable row level security;
alter table public.banners enable row level security;
alter table public.home_sections enable row level security;
alter table public.products enable row level security;
alter table public.coupons enable row level security;
alter table public.policies enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

drop policy if exists "public_read_store_settings" on public.store_settings;
create policy "public_read_store_settings" on public.store_settings for select using (true);

drop policy if exists "public_read_categories" on public.categories;
create policy "public_read_categories" on public.categories for select using (is_active = true);

drop policy if exists "public_read_brands" on public.brands;
create policy "public_read_brands" on public.brands for select using (is_active = true);

drop policy if exists "public_read_banners" on public.banners;
create policy "public_read_banners" on public.banners for select using (is_active = true);

drop policy if exists "public_read_home_sections" on public.home_sections;
create policy "public_read_home_sections" on public.home_sections for select using (is_active = true);

drop policy if exists "public_read_products" on public.products;
create policy "public_read_products" on public.products for select using (is_active = true);

drop policy if exists "public_read_coupons" on public.coupons;
create policy "public_read_coupons" on public.coupons for select using (is_active = true);

drop policy if exists "public_read_policies" on public.policies;
create policy "public_read_policies" on public.policies for select using (is_active = true);

drop policy if exists "public_insert_orders" on public.orders;
create policy "public_insert_orders" on public.orders for insert with check (true);

drop policy if exists "public_insert_order_items" on public.order_items;
create policy "public_insert_order_items" on public.order_items for insert with check (true);

insert into storage.buckets (id, name, public)
values ('store-media', 'store-media', true)
on conflict (id) do update set public = true;

drop policy if exists "public_read_store_media" on storage.objects;
create policy "public_read_store_media" on storage.objects
for select using (bucket_id = 'store-media');
