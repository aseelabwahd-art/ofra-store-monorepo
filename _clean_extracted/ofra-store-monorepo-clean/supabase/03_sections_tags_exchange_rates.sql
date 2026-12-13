-- ============================================================================
-- OFRA STORE: SUB-SECTIONS, PRODUCT TAG FILTER & EXCHANGE RATES (YER BASE)
-- ============================================================================

alter table if exists public.home_sections
  add column if not exists parent_section_id uuid references public.home_sections(id) on delete cascade,
  add column if not exists tag_slug text,
  add column if not exists title_color text default '#D4AF37';

alter table if exists public.products
  add column if not exists tags text[] default '{}'::text[];

alter table if exists public.store_settings
  add column if not exists base_currency text default 'YER',
  add column if not exists sar_to_yer numeric(12,4) default 140,
  add column if not exists usd_to_yer numeric(12,4) default 530;
