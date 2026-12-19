-- Additive migration for the existing OFRA schema. No existing row is rewritten.
begin;
alter table public.store_settings
  add column if not exists social_links jsonb not null default '{}'::jsonb,
  add column if not exists customer_service_channels jsonb not null default '[]'::jsonb,
  add column if not exists footer_store_icon_url text,
  add column if not exists footer_about_ar text,
  add column if not exists location_map_url text,
  add column if not exists address_ar text;
insert into public.store_settings (id)
select 1 where not exists (select 1 from public.store_settings)
on conflict (id) do nothing;
alter table public.brands
  add column if not exists logo_fit text not null default 'contain' check (logo_fit in ('cover','contain')),
  add column if not exists title_color text,
  add column if not exists font_family text,
  add column if not exists home_section_ids jsonb not null default '[]'::jsonb;
alter table public.categories
  add column if not exists filter_tag text,
  add column if not exists parent_id uuid references public.categories(id),
  add column if not exists parent_category_id uuid references public.categories(id),
  add column if not exists home_section_id uuid references public.home_sections(id),
  add column if not exists home_section_ids jsonb not null default '[]'::jsonb;
alter table public.home_sections
  add column if not exists show_brands_bar boolean not null default true,
  add column if not exists category_ids jsonb not null default '[]'::jsonb,
  add column if not exists brand_ids jsonb not null default '[]'::jsonb,
  add column if not exists tag_slug text,
  add column if not exists marquee_speed integer not null default 15,
  add column if not exists display_mode text not null default 'grid';
alter table public.products
  add column if not exists tags jsonb not null default '[]'::jsonb,
  add column if not exists home_section_ids jsonb not null default '[]'::jsonb,
  add column if not exists sales_count integer not null default 0,
  add column if not exists views_count integer not null default 0;
alter table public.banners
  add column if not exists slide_mode text not null default 'auto' check (slide_mode in ('auto','swipe'));
-- Only the server writes subscriptions. Do not grant public access to customer data.
do $migration$
begin
  if to_regclass('public.ofra_newsletter') is null then
    create table public.ofra_newsletter (
      email text primary key check (length(email) between 3 and 254),
      created_at timestamptz not null default now()
    );
    alter table public.ofra_newsletter enable row level security;
    grant insert, select on public.ofra_newsletter to service_role;
  end if;
end;
$migration$;
commit;
