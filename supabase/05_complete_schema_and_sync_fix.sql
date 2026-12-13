-- =========================================================================
-- OFRA STORE - 05_complete_schema_and_sync_fix.sql
-- آمن للتكرار (Idempotent) - يضيف الأعمدة الناقصة لتطابق لوحة التحكم والواجهة
-- =========================================================================

-- 1. إضافة أعمدة التخصيص وطريقة العرض للأقسام الرئيسية
alter table if exists public.home_sections
  add column if not exists display_mode text default 'grid',
  add column if not exists marquee_speed integer default 28,
  add column if not exists text_color text default '#111111',
  add column if not exists font_family text default 'Cairo';

-- 2. إضافة عمود ربط الفئة بالقسم الرئيسي
alter table if exists public.categories
  add column if not exists home_section_id uuid references public.home_sections(id) on delete set null;

-- 3. إضافة أعمدة الخطوط والألوان والوسوم للمنتجات
alter table if exists public.products
  add column if not exists text_color text default '#111111',
  add column if not exists font_family text default 'Cairo',
  add column if not exists tags jsonb default '[]'::jsonb;

-- 4. التأكد من وجود سجل الإعدادات الافتراضي id=1 في store_settings
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'store_settings' and column_name = 'id' and data_type = 'integer'
  ) then
    insert into public.store_settings (id, store_name_ar, store_name_en)
    values (1, 'أوفرا ستور', 'OFRA Store')
    on conflict (id) do nothing;
  end if;
end $$;

-- 5. تحديث كاش PostgREST في Supabase فوراً
notify pgrst, 'reload schema';
