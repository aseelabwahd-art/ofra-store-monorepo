تعليمات الاستخراج والتحديث المباشر - أوفرا ستور (OFRA STORE)
==============================================================

1. استخرج ملف ZIP داخل مجلد المشروع الرئيسي (ofra-store-monorepo).
2. شغّل سكربتات Supabase SQL بالترتيب داخل SQL Editor:
   - supabase/01_schema_and_storage.sql
   - supabase/02_rls_admin_hardening.sql (بعد استبدال admin@ofrastore.com ببريد حساب الإدارة).
3. اربط ملفات Patch (ofra-customization-patch.css و ofra-customization-patch.js) بصفحات لوحة التحكم والواجهة.
4. انسخ ملفات Flutter المحدثة إلى flutter_app/lib/ وشغّل:
   flutter analyze
