# حزمة التحديث الموحدة لمتجر أوفرا (OFRA Store)

## محتويات الحزمة
1. `shared/ofra-customization-patch.js` و `shared/ofra-customization-patch.css` (المصدر الأساسي الموحد للتخصيص، مع نسخ مطابقة في `admin/` و `storefront/`).
2. `admin/js/storefront-layout.js` (حفظ طريقة عرض القسم `display_mode` وسرعة الشريط `marquee_speed` وربط الفئة بالقسم `home_section_id` مباشرة في Supabase).
3. `storefront/js/store-sections.js` و `storefront/js/store-ui.js` (تفعيل أسعار الصرف المتغيرة من لوحة التحكم، وتصفية الوسوم والأقسام الفرعية، وإغلاق ثغرات الحقن).
4. `supabase/05_complete_schema_and_sync_fix.sql` (سكربت SQL آمن لإضافة الأعمدة الناقصة وتحديث كاش قاعدة البيانات).

## خطوات التحديث المباشر
1. فك ضغط الملف `ofra-store-monorepo-updated.zip` مباشرة داخل مجلد المشروع `D:\ofra-store-monorepo` ووافق على استبدال الملفات.
2. افتح لوحة **Supabase -> SQL Editor** وشغّل محتوى الملف `supabase/05_complete_schema_and_sync_fix.sql`.
3. افتح `admin/index.html` وحدّث الصفحة (`Ctrl + F5`)، وجرّب حفظ أسعار الصرف أو تعديل قسم للتأكد من عمل المزامنة الفورية مع `storefront/index.html`.
