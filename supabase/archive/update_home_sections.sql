-- ============================================================================
-- OFRA STORE: تحديث جدول home_sections (آمن للتكرار ومتوافق مع السجلات الحالية)
-- ============================================================================

-- 1. إضافة جميع الأعمدة المطلوبة لتخصيص الأقسام والأقسام الفرعية والفلاتر
ALTER TABLE public.home_sections
  ADD COLUMN IF NOT EXISTS parent_section_id uuid REFERENCES public.home_sections(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS parent_id uuid REFERENCES public.home_sections(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS section_type text NOT NULL DEFAULT 'products',
  ADD COLUMN IF NOT EXISTS filter_rule text,
  ADD COLUMN IF NOT EXISTS filter_value text,
  ADD COLUMN IF NOT EXISTS tag_slug text,
  ADD COLUMN IF NOT EXISTS items_limit integer NOT NULL DEFAULT 12,
  ADD COLUMN IF NOT EXISTS display_mode text NOT NULL DEFAULT 'grid',
  ADD COLUMN IF NOT EXISTS marquee_speed integer NOT NULL DEFAULT 15,
  ADD COLUMN IF NOT EXISTS bg_color text DEFAULT '#FFFFFF',
  ADD COLUMN IF NOT EXISTS title_color text DEFAULT '#111111',
  ADD COLUMN IF NOT EXISTS text_color text DEFAULT '#111111',
  ADD COLUMN IF NOT EXISTS font_family text DEFAULT 'Cairo',
  ADD COLUMN IF NOT EXISTS sort_order integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

-- 2. تطبيع القيم القديمة في الصفوف الموجودة مسبقاً قبل تفعيل قيود التحقق (حل خطأ 23514)
UPDATE public.home_sections
SET section_type = 'products'
WHERE section_type IS NULL
   OR TRIM(section_type) = ''
   OR LOWER(TRIM(section_type)) NOT IN ('products', 'categories', 'brands', 'sub_sections', 'banners');

UPDATE public.home_sections
SET filter_rule = CASE
  WHEN LOWER(TRIM(COALESCE(filter_rule, ''))) IN ('best_seller', 'bestseller', 'bestsellers') THEN 'best_seller'
  WHEN LOWER(TRIM(COALESCE(filter_rule, ''))) = 'featured' THEN 'featured'
  WHEN LOWER(TRIM(COALESCE(filter_rule, ''))) = 'newest' THEN 'newest'
  WHEN LOWER(TRIM(COALESCE(filter_rule, ''))) IN ('most_viewed', 'views') THEN 'most_viewed'
  WHEN LOWER(TRIM(COALESCE(filter_rule, ''))) IN ('by_category', 'category') THEN 'by_category'
  WHEN LOWER(TRIM(COALESCE(filter_rule, ''))) IN ('by_brand', 'brand') THEN 'by_brand'
  WHEN LOWER(TRIM(COALESCE(filter_rule, ''))) IN ('by_branch', 'branch', 'sub_section') THEN 'by_branch'
  WHEN LOWER(TRIM(COALESCE(filter_rule, ''))) IN ('by_tag', 'tag') THEN 'by_tag'
  ELSE NULL
END;

UPDATE public.home_sections
SET display_mode = CASE
  WHEN LOWER(TRIM(COALESCE(display_mode, ''))) IN ('horizontal', 'horizontal_scroll') THEN 'horizontal'
  WHEN LOWER(TRIM(COALESCE(display_mode, ''))) IN ('marquee', 'marquee_rtl', 'marquee_ltr') THEN 'marquee'
  ELSE 'grid'
END;

UPDATE public.home_sections
SET marquee_speed = LEAST(120, GREATEST(3, COALESCE(marquee_speed, 15)));

-- مزامنة parent_section_id و parent_id
UPDATE public.home_sections
SET parent_section_id = COALESCE(parent_section_id, parent_id),
    parent_id = COALESCE(parent_id, parent_section_id)
WHERE parent_section_id IS DISTINCT FROM parent_id;

-- مزامنة tag_slug و filter_value
UPDATE public.home_sections
SET tag_slug = COALESCE(NULLIF(TRIM(tag_slug), ''), NULLIF(TRIM(filter_value), '')),
    filter_value = COALESCE(NULLIF(TRIM(filter_value), ''), NULLIF(TRIM(tag_slug), ''))
WHERE (tag_slug IS NULL OR TRIM(tag_slug) = '') AND (filter_value IS NOT NULL AND TRIM(filter_value) <> '');

-- 3. إعادة إنشاء قيود التحقق (Constraints) بشكل نظيف
ALTER TABLE public.home_sections DROP CONSTRAINT IF EXISTS home_sections_section_type_check;
ALTER TABLE public.home_sections
  ADD CONSTRAINT home_sections_section_type_check
  CHECK (section_type IN ('products', 'categories', 'brands', 'sub_sections', 'banners'));

ALTER TABLE public.home_sections DROP CONSTRAINT IF EXISTS home_sections_filter_rule_check;
ALTER TABLE public.home_sections
  ADD CONSTRAINT home_sections_filter_rule_check
  CHECK (
    filter_rule IS NULL OR filter_rule IN (
      'best_seller',
      'featured',
      'newest',
      'most_viewed',
      'by_category',
      'by_brand',
      'by_branch',
      'by_tag',
      'none'
    )
  );

ALTER TABLE public.home_sections DROP CONSTRAINT IF EXISTS home_sections_display_mode_check;
ALTER TABLE public.home_sections
  ADD CONSTRAINT home_sections_display_mode_check
  CHECK (display_mode IN ('grid', 'horizontal', 'marquee', 'marquee_rtl', 'marquee_ltr'));

ALTER TABLE public.home_sections DROP CONSTRAINT IF EXISTS home_sections_scroll_speed_check;
ALTER TABLE public.home_sections
  ADD CONSTRAINT home_sections_scroll_speed_check
  CHECK (marquee_speed >= 3 AND marquee_speed <= 120);

-- 4. إنشاء الفهارس لتسريع جلب الأقسام الرئيسية والفرعية في الواجهة
CREATE INDEX IF NOT EXISTS idx_home_sections_parent_sec_id ON public.home_sections(parent_section_id);
CREATE INDEX IF NOT EXISTS idx_home_sections_parent_id ON public.home_sections(parent_id);
CREATE INDEX IF NOT EXISTS idx_home_sections_active_order ON public.home_sections(is_active, sort_order ASC);

-- 5. تحديث ذاكرة التخزين المؤقت لمخطط API في Supabase
NOTIFY pgrst, 'reload schema';
