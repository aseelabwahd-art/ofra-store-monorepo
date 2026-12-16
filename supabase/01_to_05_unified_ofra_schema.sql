-- ============================================================================
-- OFRA STORE: UNIFIED SUPABASE SCHEMA, MIGRATIONS, RLS & STORAGE
-- المتوافق مع: storefront (store-sync.js, store-sections.js, store-checkout.js, store-ui.js),
--              admin (sections-categories-fix.js, patch), و flutter_app.
-- آمن للتكرار (Idempotent) - يمكن تشغيله أكثر من مرة في Supabase SQL Editor.
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. دوال المساعدة (تحديث updated_at والتحقق من صلاحية الإدارة)
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.is_ofra_admin()
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  email_val text;
  role_val text;
  jwt_role text;
  user_role text;
  is_prof_admin boolean := false;
begin
  if auth.role() is distinct from 'authenticated' then
    return false;
  end if;

  email_val := lower(coalesce(auth.jwt() ->> 'email', ''));
  role_val := lower(coalesce(auth.jwt() -> 'app_metadata' ->> 'role', ''));
  jwt_role := lower(coalesce(auth.jwt() ->> 'role', ''));
  user_role := lower(coalesce(auth.jwt() -> 'user_metadata' ->> 'role', ''));

  if role_val in ('admin', 'ofra_admin', 'service_role')
     or jwt_role in ('admin', 'ofra_admin', 'service_role')
     or user_role in ('admin', 'ofra_admin')
     or email_val = 'admin@ofrastore.com' then
    return true;
  end if;

  if to_regclass('public.profiles') is not null and auth.uid() is not null then
    execute
      'select exists(select 1 from public.profiles p where p.id = $1 and lower(coalesce(p.role, '''')) in (''admin'', ''ofra_admin''))'
      into is_prof_admin
      using auth.uid();
  end if;

  return coalesce(is_prof_admin, false);
end;
$$;

-- ----------------------------------------------------------------------------
-- 2. جدول إعدادات المتجر (store_settings) - موحد مع id = 1 (integer)
-- ----------------------------------------------------------------------------
create table if not exists public.store_settings (
  id integer primary key default 1,
  store_name_ar text not null default 'أوفرا ستور',
  store_name_en text not null default 'OFRA STORE',
  store_description_ar text,
  store_description_en text,
  logo_url text,
  dark_logo_url text,
  favicon_url text,
  app_icon_url text,
  footer_store_icon_url text,
  primary_color text not null default '#C6A15B',
  secondary_color text not null default '#111111',
  background_color text not null default '#FFFFFF',
  surface_color text not null default '#F7F7F7',
  text_primary_color text not null default '#111111',
  text_secondary_color text not null default '#666666',
  default_text_color text not null default '#0D0D0F',
  default_font_family text not null default 'Cairo',
  font_family_ar text not null default 'Cairo',
  font_family_en text not null default 'Cairo',
  announcement_active boolean not null default true,
  announcement_interval_sec integer not null default 5,
  announcement_display_mode text not null default 'rotate',
  announcement_items jsonb not null default '[]'::jsonb,
  announcements jsonb not null default '[]'::jsonb,
  announcement_text_ar text,
  announcement_text_en text,
  announcement_text text,
  announcement_bg_color text not null default '#0D0D0D',
  announcement_text_color text not null default '#FFFFFF',
  announcement_link text,
  footer_bg_color text not null default '#0D0D0D',
  footer_text_color text not null default '#FFFFFF',
  footer_about_ar text,
  contact_email text,
  contact_phone text,
  contact_whatsapp text,
  whatsapp_number text,
  address_ar text,
  location_map_url text,
  payment_accounts jsonb not null default '[]'::jsonb,
  social_links jsonb not null default '{}'::jsonb,
  customer_service_channels jsonb not null default '[]'::jsonb,
  shipping_zones jsonb not null default '[]'::jsonb,
  header_icons jsonb not null default '{}'::jsonb,
  search_box jsonb not null default '{}'::jsonb,
  base_currency text not null default 'YER',
  sar_to_yer numeric(12, 4) not null default 140,
  usd_to_yer numeric(12, 4) not null default 530,
  sar_rate numeric(12, 4) not null default 140,
  usd_rate numeric(12, 4) not null default 530,
  sanaa_shipping_yer numeric(12, 2) not null default 1500,
  governorates_shipping_yer numeric(12, 2) not null default 3500,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table if exists public.store_settings
  add column if not exists store_name_ar text not null default 'أوفرا ستور',
  add column if not exists store_name_en text not null default 'OFRA STORE',
  add column if not exists store_description_ar text,
  add column if not exists store_description_en text,
  add column if not exists logo_url text,
  add column if not exists dark_logo_url text,
  add column if not exists favicon_url text,
  add column if not exists app_icon_url text,
  add column if not exists footer_store_icon_url text,
  add column if not exists primary_color text not null default '#C6A15B',
  add column if not exists secondary_color text not null default '#111111',
  add column if not exists background_color text not null default '#FFFFFF',
  add column if not exists surface_color text not null default '#F7F7F7',
  add column if not exists text_primary_color text not null default '#111111',
  add column if not exists text_secondary_color text not null default '#666666',
  add column if not exists default_text_color text not null default '#0D0D0F',
  add column if not exists default_font_family text not null default 'Cairo',
  add column if not exists font_family_ar text not null default 'Cairo',
  add column if not exists font_family_en text not null default 'Cairo',
  add column if not exists announcement_active boolean not null default true,
  add column if not exists announcement_interval_sec integer not null default 5,
  add column if not exists announcement_display_mode text not null default 'rotate',
  add column if not exists announcement_items jsonb not null default '[]'::jsonb,
  add column if not exists announcements jsonb not null default '[]'::jsonb,
  add column if not exists announcement_text_ar text,
  add column if not exists announcement_text_en text,
  add column if not exists announcement_text text,
  add column if not exists announcement_bg_color text not null default '#0D0D0D',
  add column if not exists announcement_text_color text not null default '#FFFFFF',
  add column if not exists announcement_link text,
  add column if not exists footer_bg_color text not null default '#0D0D0D',
  add column if not exists footer_text_color text not null default '#FFFFFF',
  add column if not exists footer_about_ar text,
  add column if not exists contact_email text,
  add column if not exists contact_phone text,
  add column if not exists contact_whatsapp text,
  add column if not exists whatsapp_number text,
  add column if not exists address_ar text,
  add column if not exists location_map_url text,
  add column if not exists payment_accounts jsonb not null default '[]'::jsonb,
  add column if not exists social_links jsonb not null default '{}'::jsonb,
  add column if not exists customer_service_channels jsonb not null default '[]'::jsonb,
  add column if not exists shipping_zones jsonb not null default '[]'::jsonb,
  add column if not exists header_icons jsonb not null default '{}'::jsonb,
  add column if not exists search_box jsonb not null default '{}'::jsonb,
  add column if not exists base_currency text not null default 'YER',
  add column if not exists sar_to_yer numeric(12, 4) not null default 140,
  add column if not exists usd_to_yer numeric(12, 4) not null default 530,
  add column if not exists sar_rate numeric(12, 4) not null default 140,
  add column if not exists usd_rate numeric(12, 4) not null default 530,
  add column if not exists sanaa_shipping_yer numeric(12, 2) not null default 1500,
  add column if not exists governorates_shipping_yer numeric(12, 2) not null default 3500,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

insert into public.store_settings (id, store_name_ar, store_name_en)
values (1, 'أوفرا ستور', 'OFRA STORE')
on conflict (id) do nothing;

drop trigger if exists trg_store_settings_updated_at on public.store_settings;
create trigger trg_store_settings_updated_at
before update on public.store_settings
for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. جدول الأقسام الرئيسية والفرعية (home_sections)
-- ----------------------------------------------------------------------------
create table if not exists public.home_sections (
  id uuid primary key default gen_random_uuid(),
  parent_section_id uuid references public.home_sections(id) on delete cascade,
  parent_id uuid references public.home_sections(id) on delete cascade,
  title_ar text not null default '',
  title_en text,
  section_type text not null default 'products',
  filter_rule text,
  filter_value text,
  tag_slug text,
  category_id uuid,
  brand_id uuid,
  category_ids jsonb not null default '[]'::jsonb,
  brand_ids jsonb not null default '[]'::jsonb,
  items_limit integer not null default 12,
  display_mode text not null default 'grid',
  marquee_speed integer not null default 15,
  bg_color text not null default '#FFFFFF',
  title_color text not null default '#111111',
  text_color text not null default '#111111',
  font_family text not null default 'Cairo',
  sort_order integer not null default 1,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table if exists public.home_sections
  add column if not exists parent_section_id uuid references public.home_sections(id) on delete cascade,
  add column if not exists parent_id uuid references public.home_sections(id) on delete cascade,
  add column if not exists title_en text,
  add column if not exists section_type text not null default 'products',
  add column if not exists filter_rule text,
  add column if not exists filter_value text,
  add column if not exists tag_slug text,
  add column if not exists category_id uuid,
  add column if not exists brand_id uuid,
  add column if not exists category_ids jsonb not null default '[]'::jsonb,
  add column if not exists brand_ids jsonb not null default '[]'::jsonb,
  add column if not exists items_limit integer not null default 12,
  add column if not exists display_mode text not null default 'grid',
  add column if not exists marquee_speed integer not null default 15,
  add column if not exists bg_color text not null default '#FFFFFF',
  add column if not exists title_color text not null default '#111111',
  add column if not exists text_color text not null default '#111111',
  add column if not exists font_family text not null default 'Cairo',
  add column if not exists sort_order integer not null default 1,
  add column if not exists is_active boolean not null default true,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

-- تطبيع القيم القديمة لتفادي فشل قيود التحقق (23514)
update public.home_sections
set section_type = 'products'
where section_type is null
   or trim(section_type) = ''
   or lower(trim(section_type)) not in ('products', 'categories', 'brands', 'sub_sections', 'banners');

update public.home_sections
set filter_rule = case
  when filter_rule is null or trim(filter_rule) = '' then null
  when lower(trim(filter_rule)) in ('best_seller', 'bestseller', 'bestsellers') then 'best_seller'
  when lower(trim(filter_rule)) = 'featured' then 'featured'
  when lower(trim(filter_rule)) = 'newest' then 'newest'
  when lower(trim(filter_rule)) in ('most_viewed', 'views') then 'most_viewed'
  when lower(trim(filter_rule)) in ('by_category', 'category') then 'by_category'
  when lower(trim(filter_rule)) in ('by_brand', 'brand') then 'by_brand'
  when lower(trim(filter_rule)) in ('by_branch', 'branch', 'sub_section') then 'by_branch'
  when lower(trim(filter_rule)) in ('by_tag', 'tag') then 'by_tag'
  when lower(trim(filter_rule)) = 'none' then 'none'
  else null
end;

update public.home_sections
set display_mode = case
  when lower(trim(coalesce(display_mode, ''))) in ('horizontal', 'horizontal_scroll') then 'horizontal'
  when lower(trim(coalesce(display_mode, ''))) in ('marquee', 'marquee_rtl', 'marquee_ltr') then 'marquee'
  else 'grid'
end;

update public.home_sections
set marquee_speed = least(120, greatest(3, coalesce(marquee_speed, 15)));

update public.home_sections
set parent_section_id = coalesce(parent_section_id, parent_id),
    parent_id = coalesce(parent_id, parent_section_id)
where parent_section_id is distinct from parent_id;

update public.home_sections
set tag_slug = coalesce(nullif(trim(tag_slug), ''), nullif(trim(filter_value), '')),
    filter_value = coalesce(nullif(trim(filter_value), ''), nullif(trim(tag_slug), ''))
where (tag_slug is null or trim(tag_slug) = '')
  and (filter_value is not null and trim(filter_value) <> '');

alter table public.home_sections drop constraint if exists home_sections_section_type_check;
alter table public.home_sections
  add constraint home_sections_section_type_check
  check (section_type in ('products', 'categories', 'brands', 'sub_sections', 'banners'));

alter table public.home_sections drop constraint if exists home_sections_filter_rule_check;
alter table public.home_sections
  add constraint home_sections_filter_rule_check
  check (
    filter_rule is null or filter_rule in (
      'best_seller', 'featured', 'newest', 'most_viewed',
      'by_category', 'by_brand', 'by_branch', 'by_tag', 'none'
    )
  );

alter table public.home_sections drop constraint if exists home_sections_display_mode_check;
alter table public.home_sections
  add constraint home_sections_display_mode_check
  check (display_mode in ('grid', 'horizontal', 'marquee', 'marquee_rtl', 'marquee_ltr'));

alter table public.home_sections drop constraint if exists home_sections_scroll_speed_check;
alter table public.home_sections
  add constraint home_sections_scroll_speed_check
  check (marquee_speed >= 3 and marquee_speed <= 120);

drop trigger if exists trg_home_sections_updated_at on public.home_sections;
create trigger trg_home_sections_updated_at
before update on public.home_sections
for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. جدول الفئات (categories)
-- ----------------------------------------------------------------------------
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.categories(id) on delete set null,
  parent_category_id uuid references public.categories(id) on delete set null,
  home_section_id uuid references public.home_sections(id) on delete set null,
  home_section_ids jsonb not null default '[]'::jsonb,
  name_ar text not null default '',
  name_en text,
  slug text,
  icon_url text,
  banner_url text,
  image_url text,
  title_color text not null default '#111111',
  text_color text not null default '#111111',
  font_family text not null default 'Cairo',
  show_categories_bar boolean not null default true,
  show_brands_bar boolean not null default true,
  sort_order integer not null default 1,
  is_featured boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table if exists public.categories
  add column if not exists parent_id uuid references public.categories(id) on delete set null,
  add column if not exists parent_category_id uuid references public.categories(id) on delete set null,
  add column if not exists home_section_id uuid references public.home_sections(id) on delete set null,
  add column if not exists home_section_ids jsonb not null default '[]'::jsonb,
  add column if not exists name_en text,
  add column if not exists slug text,
  add column if not exists icon_url text,
  add column if not exists banner_url text,
  add column if not exists image_url text,
  add column if not exists title_color text not null default '#111111',
  add column if not exists text_color text not null default '#111111',
  add column if not exists font_family text not null default 'Cairo',
  add column if not exists show_categories_bar boolean not null default true,
  add column if not exists show_brands_bar boolean not null default true,
  add column if not exists sort_order integer not null default 1,
  add column if not exists is_featured boolean not null default false,
  add column if not exists is_active boolean not null default true,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

drop trigger if exists trg_categories_updated_at on public.categories;
create trigger trg_categories_updated_at
before update on public.categories
for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 5. جدول البراندات (brands)
-- ----------------------------------------------------------------------------
create table if not exists public.brands (
  id uuid primary key default gen_random_uuid(),
  name_ar text not null default '',
  name_en text,
  slug text,
  logo_url text,
  image_url text,
  banner_url text,
  title_color text not null default '#111111',
  text_color text not null default '#111111',
  font_family text not null default 'Cairo',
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
  add column if not exists image_url text,
  add column if not exists banner_url text,
  add column if not exists title_color text not null default '#111111',
  add column if not exists text_color text not null default '#111111',
  add column if not exists font_family text not null default 'Cairo',
  add column if not exists home_section_ids jsonb not null default '[]'::jsonb,
  add column if not exists sort_order integer not null default 1,
  add column if not exists is_featured boolean not null default false,
  add column if not exists is_active boolean not null default true,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

drop trigger if exists trg_brands_updated_at on public.brands;
create trigger trg_brands_updated_at
before update on public.brands
for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 6. جدول البانرات (banners)
-- ----------------------------------------------------------------------------
create table if not exists public.banners (
  id uuid primary key default gen_random_uuid(),
  section_id uuid references public.home_sections(id) on delete set null,
  title_ar text,
  title_en text,
  subtitle_ar text,
  subtitle_en text,
  cta_text_ar text,
  cta_text_en text,
  media_type text not null default 'image',
  image_url text,
  desktop_image_url text,
  mobile_image_url text,
  video_url text,
  link_url text,
  images jsonb not null default '[]'::jsonb,
  gallery_images jsonb not null default '[]'::jsonb,
  slide_interval_sec integer not null default 5,
  slide_interval_ms integer,
  position text not null default 'hero',
  text_position text not null default 'bottom',
  target_type text,
  target_value text,
  title_color text not null default '#FFFFFF',
  text_color text not null default '#FFFFFF',
  font_family text not null default 'Cairo',
  title_font_family text not null default 'Cairo',
  title_font_size text not null default '20px',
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
  add column if not exists subtitle_ar text,
  add column if not exists subtitle_en text,
  add column if not exists cta_text_ar text,
  add column if not exists cta_text_en text,
  add column if not exists media_type text not null default 'image',
  add column if not exists desktop_image_url text,
  add column if not exists mobile_image_url text,
  add column if not exists video_url text,
  add column if not exists link_url text,
  add column if not exists images jsonb not null default '[]'::jsonb,
  add column if not exists gallery_images jsonb not null default '[]'::jsonb,
  add column if not exists slide_interval_sec integer not null default 5,
  add column if not exists slide_interval_ms integer,
  add column if not exists position text not null default 'hero',
  add column if not exists text_position text not null default 'bottom',
  add column if not exists target_type text,
  add column if not exists target_value text,
  add column if not exists title_color text not null default '#FFFFFF',
  add column if not exists text_color text not null default '#FFFFFF',
  add column if not exists font_family text not null default 'Cairo',
  add column if not exists title_font_family text not null default 'Cairo',
  add column if not exists title_font_size text not null default '20px',
  add column if not exists cta_bg_color text,
  add column if not exists cta_text_color text,
  add column if not exists show_cta boolean not null default true,
  add column if not exists sort_order integer not null default 1,
  add column if not exists is_active boolean not null default true,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

drop trigger if exists trg_banners_updated_at on public.banners;
create trigger trg_banners_updated_at
before update on public.banners
for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 7. جدول المنتجات (products)
-- ----------------------------------------------------------------------------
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
  base_price numeric(14, 2) not null default 0,
  sale_price numeric(14, 2),
  badge_text text,
  stock_quantity integer not null default 0,
  manage_stock boolean not null default true,
  sales_count integer not null default 0,
  views_count integer not null default 0,
  home_section_ids jsonb not null default '[]'::jsonb,
  main_image_url text,
  image_url text,
  gallery_images jsonb not null default '[]'::jsonb,
  gallery_urls jsonb not null default '[]'::jsonb,
  description_images jsonb not null default '[]'::jsonb,
  images jsonb not null default '[]'::jsonb,
  variants jsonb not null default '[]'::jsonb,
  has_variants boolean not null default false,
  tags jsonb not null default '[]'::jsonb,
  tag_slug text,
  text_color text not null default '#111111',
  font_family text not null default 'Cairo',
  is_featured boolean not null default false,
  is_best_seller boolean not null default false,
  is_new boolean not null default false,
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
  add column if not exists base_price numeric(14, 2) not null default 0,
  add column if not exists sale_price numeric(14, 2),
  add column if not exists badge_text text,
  add column if not exists stock_quantity integer not null default 0,
  add column if not exists manage_stock boolean not null default true,
  add column if not exists sales_count integer not null default 0,
  add column if not exists views_count integer not null default 0,
  add column if not exists home_section_ids jsonb not null default '[]'::jsonb,
  add column if not exists main_image_url text,
  add column if not exists image_url text,
  add column if not exists gallery_images jsonb not null default '[]'::jsonb,
  add column if not exists gallery_urls jsonb not null default '[]'::jsonb,
  add column if not exists description_images jsonb not null default '[]'::jsonb,
  add column if not exists images jsonb not null default '[]'::jsonb,
  add column if not exists variants jsonb not null default '[]'::jsonb,
  add column if not exists has_variants boolean not null default false,
  add column if not exists tags jsonb not null default '[]'::jsonb,
  add column if not exists tag_slug text,
  add column if not exists text_color text not null default '#111111',
  add column if not exists font_family text not null default 'Cairo',
  add column if not exists is_featured boolean not null default false,
  add column if not exists is_best_seller boolean not null default false,
  add column if not exists is_new boolean not null default false,
  add column if not exists is_active boolean not null default true,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

drop trigger if exists trg_products_updated_at on public.products;
create trigger trg_products_updated_at
before update on public.products
for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 8. جدول كوبونات الخصم (coupons)
-- ----------------------------------------------------------------------------
create table if not exists public.coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  discount_type text not null default 'percent',
  discount_value numeric(14, 2) not null default 0,
  min_subtotal_yer numeric(14, 2) not null default 0,
  min_order_amount numeric(14, 2) not null default 0,
  max_discount_yer numeric(14, 2),
  used_count integer not null default 0,
  usage_limit integer,
  is_active boolean not null default true,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

alter table if exists public.coupons
  add column if not exists min_subtotal_yer numeric(14, 2) not null default 0,
  add column if not exists min_order_amount numeric(14, 2) not null default 0,
  add column if not exists max_discount_yer numeric(14, 2),
  add column if not exists used_count integer not null default 0,
  add column if not exists usage_limit integer,
  add column if not exists is_active boolean not null default true,
  add column if not exists expires_at timestamptz;

-- ----------------------------------------------------------------------------
-- 9. جدول السياسات (policies) وتوحيد store_policies إذا وُجد
-- ----------------------------------------------------------------------------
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
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

drop trigger if exists trg_policies_updated_at on public.policies;
create trigger trg_policies_updated_at
before update on public.policies
for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 10. جداول الطلبات وعناصر الطلب والعملاء والعناوين
-- ----------------------------------------------------------------------------
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  customer_name text not null,
  customer_phone text not null,
  customer_email text,
  shipping_address jsonb not null default '{}'::jsonb,
  payment_method text not null default 'bank_transfer',
  payment_receipt_url text,
  subtotal_amount numeric(14, 2) not null default 0,
  discount_amount numeric(14, 2) not null default 0,
  shipping_amount numeric(14, 2) not null default 0,
  total_amount numeric(14, 2) not null default 0,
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
  add column if not exists subtotal_amount numeric(14, 2) not null default 0,
  add column if not exists discount_amount numeric(14, 2) not null default 0,
  add column if not exists shipping_amount numeric(14, 2) not null default 0,
  add column if not exists total_amount numeric(14, 2) not null default 0,
  add column if not exists currency_code text not null default 'YER',
  add column if not exists coupon_code text,
  add column if not exists items jsonb not null default '[]'::jsonb,
  add column if not exists customer_note text,
  add column if not exists order_status text not null default 'pending_review',
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

drop trigger if exists trg_orders_updated_at on public.orders;
create trigger trg_orders_updated_at
before update on public.orders
for each row execute function public.set_updated_at();

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id text,
  product_name text not null default '',
  variant_name text,
  quantity integer not null default 1,
  unit_price numeric(14, 2) not null default 0,
  total_price numeric(14, 2) not null default 0,
  created_at timestamptz not null default now()
);

alter table if exists public.order_items
  add column if not exists product_id text,
  add column if not exists variant_name text,
  add column if not exists unit_price numeric(14, 2) not null default 0,
  add column if not exists total_price numeric(14, 2) not null default 0;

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
-- 11. الفهارس (Indexes)
-- ----------------------------------------------------------------------------
create index if not exists idx_home_sections_parent_sec on public.home_sections(parent_section_id);
create index if not exists idx_home_sections_parent on public.home_sections(parent_id);
create index if not exists idx_home_sections_active_sort on public.home_sections(is_active, sort_order);
create index if not exists idx_banners_active_sort on public.banners(is_active, sort_order);
create index if not exists idx_categories_parent on public.categories(parent_id);
create index if not exists idx_categories_active_sort on public.categories(is_active, sort_order);
create index if not exists idx_brands_active_sort on public.brands(is_active, sort_order);
create index if not exists idx_products_active_cat_brand on public.products(is_active, category_id, brand_id);
create index if not exists idx_products_active_sku on public.products(is_active, sku);
create index if not exists idx_orders_created_at on public.orders(created_at desc);
create index if not exists idx_orders_status on public.orders(order_status);
create index if not exists idx_order_items_order_id on public.order_items(order_id);
create index if not exists idx_customer_addresses_customer on public.customer_addresses(customer_id);

-- ----------------------------------------------------------------------------
-- 12. سياسات الأمان (RLS) والملفات (Storage Bucket: store-media)
-- ----------------------------------------------------------------------------
alter table public.store_settings enable row level security;
alter table public.home_sections enable row level security;
alter table public.banners enable row level security;
alter table public.categories enable row level security;
alter table public.brands enable row level security;
alter table public.products enable row level security;
alter table public.coupons enable row level security;
alter table public.policies enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.customers enable row level security;
alter table public.customer_addresses enable row level security;

-- القراءة العامة للبيانات النشطة والواجهة
drop policy if exists "public_read_store_settings" on public.store_settings;
create policy "public_read_store_settings" on public.store_settings for select to anon, authenticated using (true);

drop policy if exists "public_read_home_sections" on public.home_sections;
create policy "public_read_home_sections" on public.home_sections for select to anon, authenticated using (is_active = true);

drop policy if exists "public_read_banners" on public.banners;
create policy "public_read_banners" on public.banners for select to anon, authenticated using (is_active = true);

drop policy if exists "public_read_categories" on public.categories;
create policy "public_read_categories" on public.categories for select to anon, authenticated using (is_active = true);

drop policy if exists "public_read_brands" on public.brands;
create policy "public_read_brands" on public.brands for select to anon, authenticated using (is_active = true);

drop policy if exists "public_read_products" on public.products;
create policy "public_read_products" on public.products for select to anon, authenticated using (is_active = true);

drop policy if exists "public_read_coupons" on public.coupons;
create policy "public_read_coupons" on public.coupons for select to anon, authenticated using (is_active = true);

drop policy if exists "public_read_policies" on public.policies;
create policy "public_read_policies" on public.policies for select to anon, authenticated using (is_active = true);

-- إنشاء الطلبات وتحديث عداد استخدام الكوبون من المتجر
drop policy if exists "public_insert_orders" on public.orders;
create policy "public_insert_orders" on public.orders for insert to anon, authenticated with check (true);

drop policy if exists "public_insert_order_items" on public.order_items;
create policy "public_insert_order_items" on public.order_items for insert to anon, authenticated with check (true);

drop policy if exists "public_update_coupon_usage" on public.coupons;
create policy "public_update_coupon_usage" on public.coupons for update to anon, authenticated using (is_active = true) with check (true);

-- صلاحيات الإدارة الكاملة للمستخدمين المعتمدين كأدمن
drop policy if exists "admin_all_store_settings" on public.store_settings;
create policy "admin_all_store_settings" on public.store_settings
for all to authenticated using (public.is_ofra_admin()) with check (public.is_ofra_admin());

drop policy if exists "admin_all_home_sections" on public.home_sections;
create policy "admin_all_home_sections" on public.home_sections
for all to authenticated using (public.is_ofra_admin()) with check (public.is_ofra_admin());

drop policy if exists "admin_all_banners" on public.banners;
create policy "admin_all_banners" on public.banners
for all to authenticated using (public.is_ofra_admin()) with check (public.is_ofra_admin());

drop policy if exists "admin_all_categories" on public.categories;
create policy "admin_all_categories" on public.categories
for all to authenticated using (public.is_ofra_admin()) with check (public.is_ofra_admin());

drop policy if exists "admin_all_brands" on public.brands;
create policy "admin_all_brands" on public.brands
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

drop policy if exists "admin_all_customers" on public.customers;
create policy "admin_all_customers" on public.customers
for all to authenticated using (public.is_ofra_admin()) with check (public.is_ofra_admin());

drop policy if exists "admin_all_customer_addresses" on public.customer_addresses;
create policy "admin_all_customer_addresses" on public.customer_addresses
for all to authenticated using (public.is_ofra_admin()) with check (public.is_ofra_admin());

-- Storage Bucket & Policies
insert into storage.buckets (id, name, public)
values ('store-media', 'store-media', true)
on conflict (id) do update set public = true;

drop policy if exists "public_read_store_media" on storage.objects;
create policy "public_read_store_media" on storage.objects
for select to anon, authenticated using (bucket_id = 'store-media');

drop policy if exists "public_upload_receipts_only" on storage.objects;
drop policy if exists "public_upload_store_media" on storage.objects;
create policy "public_upload_receipts_only" on storage.objects
for insert to anon, authenticated
with check (
  bucket_id = 'store-media'
  and (
    name like 'receipts/%'
    or (storage.foldername(name))[1] = 'receipts'
    or public.is_ofra_admin()
  )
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

-- تحديث ذاكرة التخزين المؤقت لمخطط PostgREST في Supabase
notify pgrst, 'reload schema';
