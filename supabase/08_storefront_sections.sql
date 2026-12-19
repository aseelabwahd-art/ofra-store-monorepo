-- Existing OFRA database after 07. No changes to saved settings or links.
-- Container preferences live under store_settings.social_links.__storefront.
-- Existing rows without these keys use visible, horizontal and RTL defaults.
begin;
alter table public.home_sections
  add column if not exists show_banner boolean not null default true;
-- Older installations may lack these fields used by the public catalog query.
alter table public.products
  add column if not exists tag_slug text,
  add column if not exists manage_stock boolean not null default true;
commit;
