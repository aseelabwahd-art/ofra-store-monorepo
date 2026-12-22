# OFRA Store (monorepo)

```
admin/        لوحة التحكم      (index.html + css/ + js/)
storefront/   تحويل إلى واجهة Flutter فقط
shared/       مصدر ملف الـ patch الوحيد (js + css)
supabase/     00 فحص | 01 مخطط | 02 RLS | 03 أقسام/وسوم/عملات | 04 توحيد السياسات والعملاء
flutter_app/  واجهة المتجر الموحدة للويب والجوال
scripts/      apply_clean.ps1 | sync_shared.ps1
_archive/     كل ما نُقل من المكرر (محلي فقط، خارج git)
```

## قواعد تمنع تكرار المشكلة
1. **الـ patch يُعدَّل في `shared/` فقط**، ثم `scripts\sync_shared.ps1` ينسخه إلى `admin/` و`storefront/`.
2. لا ملفات بلواحق `_2` / `_3` / `_4`. الإصدار الجديد يُعدَّل في مكانه ويُحفظ بـ git commit.
3. كل ملف JS جديد يجب أن يُضاف بوسم `<script>` في الصفحة، وإلا لن يُحمَّل أبداً.
4. المتجر واللوحة وتطبيق Flutter يقرؤون جدول **`policies`** (وليس `store_policies`).

## الربط بين اللوحة والمتجر
- كلاهما يتصل بنفس مشروع Supabase (نفس `ofra_sb_url` / `ofra_sb_key` / `ofra_sb_bucket`).
- اللوحة تكتب في الجداول، والمتجر يقرأ منها (`store_settings`, `home_sections`, `banners`, `categories`, `brands`, `products`, `policies`).
- بعد تشغيل `02_rls_admin_hardening.sql` تُقبل الكتابة من مستخدم موثَّق فقط: استخدم زر **دخول المدير** أعلى اللوحة (`admin/js/auth.js`).

## تشغيل المتجر الموحّد
راجع [تقرير التشغيل والربط](STOREFRONT.md) وترحيل 07 الإضافي للمتجر القائم.

## عنوان Worker في بناء Flutter
يستخدم التطبيق أصل API واحداً لـ`/api/products` وتفاصيل المنتج و`/api/orders`.
القيمة الافتراضية `https://ofra-store-api.aseelabwahd.workers.dev` ويمكن تغييرها
وقت البناء باستخدام `--dart-define=OFRA_API_BASE_URL=https://<worker-host>`.
يجب أن تكون القيمة أصل HTTPS فقط، بلا مسار مثل `/api` أو query؛ أعد البناء بعد
تغييرها. هذا الإعداد لا ينشر Worker ولا يصلح DNS للمضيف المحدد.

## إعداد صلاحيات الإدارة
اتبع [دليل الطاقم](supabase/STAFF_ACCESS.md) لتسجيل المالك بمعرّف حساب مؤكد وتطبيق سياسات الوصول.

## قائمة اختبار بعد التطبيق
- اللوحة: تفتح بلا أخطاء في Console، تظهر أداة القطّارة/اختبار الخط، رفع صورة يعمل، حفظ سياسة جديدة يعمل.
- المتجر: تظهر الأقسام والبانرات، التذييل يعرض السياسات، السلة وإتمام الطلب يعملان.
- تغيير لون عنوان قسم من اللوحة ينعكس في المتجر.

راجع [مسار الطلبات وترتيب نشر Worker وترحيلات 19 و20](supabase/WORKER_CHECKOUT_AR.md) قبل تحديث الإنتاج.
