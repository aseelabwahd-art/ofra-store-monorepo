-- ============================================================================
-- OFRA STORE: SCHEMA CHECK  (READ ONLY - changes nothing)
-- Paste in Supabase > SQL Editor > Run, then send me the result grid.
-- One result set: kind = table | missing_column | rls
-- ============================================================================
with exp_tables(t) as (
  values ('store_settings'),('home_sections'),('banners'),('categories'),('brands'),
         ('products'),('coupons'),('orders'),('order_items'),
         ('policies'),('store_policies'),('customers'),('customer_addresses')
),
expected(tbl, col) as (
  values
  -- policies (name used by 01/02 SQL and the Flutter app; web code now uses it too)
  ('policies','title_ar'),('policies','content_ar'),('policies','slug'),('policies','show_in_footer'),
  ('policies','sort_order'),('policies','is_active'),('policies','updated_at'),
  -- store_settings
  ('store_settings','announcement_active'),('store_settings','announcement_interval_sec'),
  ('store_settings','announcement_display_mode'),('store_settings','announcement_items'),
  ('store_settings','payment_accounts'),('store_settings','social_links'),
  ('store_settings','contact_whatsapp'),('store_settings','contact_phone'),
  ('store_settings','primary_color'),('store_settings','secondary_color'),
  ('store_settings','font_family_ar'),('store_settings','font_family_en'),
  ('store_settings','base_currency'),('store_settings','sar_to_yer'),('store_settings','usd_to_yer'),
  -- home_sections
  ('home_sections','title_ar'),('home_sections','title_en'),('home_sections','section_type'),
  ('home_sections','filter_rule'),('home_sections','items_limit'),('home_sections','bg_color'),
  ('home_sections','sort_order'),('home_sections','is_active'),
  ('home_sections','parent_section_id'),('home_sections','tag_slug'),('home_sections','title_color'),
  -- banners
  ('banners','title_ar'),('banners','slide_interval_sec'),('banners','mobile_image_url'),
  ('banners','position'),('banners','target_type'),('banners','target_value'),
  ('banners','sort_order'),('banners','is_active'),
  -- categories / brands
  ('categories','name_en'),('categories','icon_url'),('categories','banner_url'),
  ('categories','sort_order'),('categories','is_featured'),('categories','is_active'),
  ('brands','name_en'),('brands','logo_url'),('brands','logo_bg_color'),('brands','banner_url'),
  ('brands','sort_order'),('brands','is_featured'),('brands','is_active'),
  -- products
  ('products','name_ar'),('products','name_en'),('products','slug'),('products','sku'),
  ('products','base_price'),('products','sale_price'),('products','badge_text'),
  ('products','description_ar'),('products','stock_quantity'),('products','category_id'),
  ('products','brand_id'),('products','home_section_ids'),('products','main_image_url'),
  ('products','gallery_images'),('products','description_images'),('products','variants'),
  ('products','has_variants'),('products','is_featured'),('products','is_active'),('products','tags'),
  -- coupons
  ('coupons','max_discount_yer'),('coupons','usage_limit'),('coupons','is_active')
)
select 'table' as kind, t as name,
       case when to_regclass('public.' || t) is null then 'MISSING' else 'exists' end as detail
from exp_tables
union all
select 'missing_column', e.tbl || '.' || e.col, 'add it (or tell me the type used)'
from expected e
where to_regclass('public.' || e.tbl) is not null
  and not exists (
    select 1 from information_schema.columns c
    where c.table_schema = 'public' and c.table_name = e.tbl and c.column_name = e.col
  )
union all
select 'rls', c.relname,
       'rls=' || c.relrowsecurity || '  policies=' ||
       (select count(*) from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname)
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
order by 1, 2;
