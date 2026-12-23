import { flattenShippingAreas, normalizeShipping, resolveShipping } from './shipping.mjs';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, apikey, Prefer, Range',
      'Access-Control-Expose-Headers': 'Content-Range',
      'Content-Type': 'application/json; charset=utf-8',
    };

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    const jsonResponse = (payload, status = 200, extraHeaders = {}) =>
      new Response(JSON.stringify(payload), {
        status,
        headers: { ...corsHeaders, ...extraHeaders },
      });

    const supabaseUrl = String(env.SUPABASE_URL || '').trim();
    const apiKey = String(env.SUPABASE_ANON_KEY || '').trim();
    if (!supabaseUrl || !apiKey) {
      return jsonResponse(
        {
          ok: false,
          error: 'Missing SUPABASE_URL or SUPABASE_ANON_KEY in Worker variables',
          message: 'خدمة المتجر غير مهيأة. على الإدارة ضبط SUPABASE_URL وSUPABASE_ANON_KEY في متغيرات Worker.',
        },
        500
      );
    }

    const cleanBaseUrl = supabaseUrl
      .replace(/\/+$/, '')
      .replace(/\/rest\/v1$/i, '');
    let supabaseOrigin;
    try {
      const parsedBaseUrl = new URL(cleanBaseUrl);
      if (!['http:', 'https:'].includes(parsedBaseUrl.protocol)) throw new Error();
      supabaseOrigin = parsedBaseUrl.origin;
    } catch {
      return jsonResponse(
        { ok: false, error: 'Invalid SUPABASE_URL', message: 'إعداد رابط قاعدة البيانات غير صالح.' },
        500
      );
    }

    const supaHeaders = {
      apikey: apiKey,
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    };

    const fetchUpstream = async (input, init, timeoutMs = 15000) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        return await fetch(input, { ...init, signal: controller.signal });
      } catch (error) {
        throw new Error(controller.signal.aborted ? 'upstream_timeout' : 'upstream_unavailable');
      } finally {
        clearTimeout(timer);
      }
    };

    const upstreamFailure = (error) => {
      const timedOut = error instanceof Error && error.message === 'upstream_timeout';
      return jsonResponse(
        {
          ok: false,
          persisted: false,
          error: timedOut ? 'upstream_timeout' : 'upstream_unavailable',
          message: timedOut
            ? 'انتهت مهلة الاتصال بخدمة قاعدة البيانات. تحقق من حالة الطلب قبل إعادة المحاولة.'
            : 'تعذر الاتصال بخدمة قاعدة البيانات. تحقق من حالة الطلب قبل إعادة المحاولة.',
        },
        timedOut ? 504 : 502
      );
    };

    const normalizeCurrency = (code) => {
      const upper = String(code || 'YER').trim().toUpperCase();
      return ['YER', 'SAR', 'USD'].includes(upper) ? upper : 'YER';
    };

    const normalizeReceiptReference = (value) => {
      if (!value) return null;
      let path = value;
      if (/^https?:\/\//i.test(value)) {
        let receiptUrl;
        try {
          receiptUrl = new URL(value);
        } catch {
          return null;
        }
        if (receiptUrl.origin !== supabaseOrigin) return null;
        const match = receiptUrl.pathname.match(
          /^\/storage\/v1\/object\/(?:(?:authenticated|public|sign)\/)?payment-receipts\/(.+)$/i
        );
        if (!match) return null;
        path = match[1];
      } else if (!value.startsWith('receipts/')) {
        return null;
      }

      try {
        path = decodeURIComponent(path);
      } catch {
        return null;
      }
      return /^receipts\/[^/\\\s?#\u0000-\u001f\u007f]{1,128}\.(?:jpe?g|png|webp|gif|bmp|avif|heic|heif|tiff?|ico)$/i.test(path)
        ? path
        : null;
    };

    const fetchTable = async (table, queryParams = {}) => {
      const u = new URL(`/rest/v1/${table}`, cleanBaseUrl);
      Object.entries(queryParams).forEach(([k, v]) => u.searchParams.set(k, v));
      const response = await fetchUpstream(u.toString(), { headers: supaHeaders });
      if (!response.ok) throw new Error(`table_http_${response.status}`);
      const data = await response.json();
      if (!Array.isArray(data)) throw new Error('invalid_table_response');
      return data;
    };

    const safeFetchTable = async (table, queryParams = {}) => {
      try {
        return await fetchTable(table, queryParams);
      } catch (_) {
        return [];
      }
    };

    const parseVariantsField = (raw) => {
      if (Array.isArray(raw)) return raw;
      if (typeof raw === 'string' && raw.trim()) {
        try {
          const parsed = JSON.parse(raw);
          return Array.isArray(parsed) ? parsed : [];
        } catch (_) {
          return [];
        }
      }
      return [];
    };

    const normalizeVariantList = (rawVariants, fallbackProduct = {}) => {
      const list = parseVariantsField(rawVariants);
      if (list.length === 0) return [];
      return list
        .filter((v) => v && typeof v === 'object')
        .map((v, idx) => {
          const optionIsActive = v.is_active == null
            ? true
            : ['true', 't', '1', 'yes'].includes(String(v.is_active).trim().toLowerCase());
          const text = (...values) => values.find(
            (value) => value != null && String(value).trim() !== ''
          );
          const optionNameAr = String(text(v.option_name_ar, v.option_name, 'النوع')).trim();
          const optionValueAr = String(text(
            v.option_value_ar,
            v.option_value,
            v.name_ar,
            v.label_ar,
            v.title,
            v.name,
            `خيار ${idx + 1}`,
          )).trim();
          const rawId = [v.id, v.variant_id].find(
            (value) => value != null && String(value).trim() !== ''
          );
          const variantId = rawId == null ? null : String(rawId).trim();
          return {
            ...(variantId ? { id: variantId } : {}),
            variant_id: variantId,
            sku: v.sku ?? fallbackProduct.sku ?? null,
            option_name: v.option_name ?? optionNameAr,
            option_name_ar: optionNameAr,
            option_value: v.option_value ?? optionValueAr,
            option_value_ar: optionValueAr,
            price: v.price ?? fallbackProduct.base_price ?? null,
            sale_price: v.sale_price ?? null,
            stock_quantity: v.stock_quantity ?? fallbackProduct.stock_quantity ?? 0,
            image_url: v.image_url ?? fallbackProduct.main_image_url ?? null,
            is_active: optionIsActive,
          };
        })
        .filter((variant) => variant.is_active);
    };

    const normalizeProductVariants = (products) => {
      const list = Array.isArray(products) ? products : [];
      return list.map((product) => ({
        ...product,
        variants: normalizeVariantList(product?.variants, product),
      }));
    };

    const getStoreConfig = async ({ strict = false } = {}) => {
      const queryParams = {
        select: '*',
        order: 'updated_at.desc.nullslast',
        limit: '1',
      };
      let rows;
      if (strict) {
        const settingsUrl = new URL('/rest/v1/store_settings', cleanBaseUrl);
        Object.entries(queryParams).forEach(([key, value]) => settingsUrl.searchParams.set(key, value));
        const response = await fetchUpstream(settingsUrl.toString(), { headers: supaHeaders });
        if (!response.ok) throw new Error(`settings_http_${response.status}`);
        const data = await response.json();
        if (!Array.isArray(data) || data.length === 0) {
          throw new Error('store_settings_missing');
        }
        rows = data;
      } else {
        rows = await safeFetchTable('store_settings', queryParams);
      }
      const settings = rows[0] || {};
      const sarRate = Number(settings.sar_rate || env.SAR_RATE || 140) || 140;
      const usdRate = Number(settings.usd_rate || env.USD_RATE || 530) || 530;
      const shippingSanaaYer = Number(
        settings.shipping_sanaa_yer ?? settings.sanaa_shipping_yer ?? 1500
      );
      const shippingOtherYer = Number(
        settings.shipping_other_yer ?? settings.governorates_shipping_yer ?? 3500
      );
      const shippingGovernorates = normalizeShipping(settings);
      const shippingZones = flattenShippingAreas(shippingGovernorates);
      settings.shipping_zones = shippingGovernorates;

      const convertFromYer = (yerAmount, currency) => {
        const amt = Number(yerAmount || 0);
        if (currency === 'SAR') return Number((amt / sarRate).toFixed(2));
        if (currency === 'USD') return Number((amt / usdRate).toFixed(2));
        return Number(amt.toFixed(0));
      };

      return {
        settings,
        sarRate,
        usdRate,
        shippingSanaaYer,
        shippingOtherYer,
        shippingGovernorates,
        shippingZones,
        convertFromYer,
      };
    };

    const evaluateCoupon = async (rawCode, subtotalYer) => {
      const code = (rawCode || '').trim().toUpperCase();
      if (!code) {
        return { valid: false, discountYer: 0, code: null, error: 'Coupon code is required' };
      }

      const couponUrl = new URL('/rest/v1/coupons', cleanBaseUrl);
      couponUrl.searchParams.set('select', '*');
      couponUrl.searchParams.set('code', `eq.${encodeURIComponent(code)}`);
      couponUrl.searchParams.set('is_active', 'eq.true');
      couponUrl.searchParams.set('limit', '1');

      const res = await fetch(couponUrl.toString(), { headers: supaHeaders });
      const rows = await res.json();

      if (!res.ok || !Array.isArray(rows) || rows.length === 0) {
        return { valid: false, discountYer: 0, code, error: 'كود الخصم غير صحيح أو غير مفعل' };
      }

      const coupon = rows[0];

      if (coupon.expires_at && new Date(coupon.expires_at).getTime() < Date.now()) {
        return { valid: false, discountYer: 0, code, error: 'انتهت صلاحية كود الخصم' };
      }

      if (
        coupon.usage_limit !== null &&
        coupon.usage_limit !== undefined &&
        Number(coupon.used_count || 0) >= Number(coupon.usage_limit)
      ) {
        return { valid: false, discountYer: 0, code, error: 'تم استنفاد حد استخدام كود الخصم' };
      }

      const minSubtotal = Number(coupon.min_subtotal_yer || 0);
      if (subtotalYer < minSubtotal) {
        return {
          valid: false,
          discountYer: 0,
          code,
          error: `الحد الأدنى للطلب لتطبيق الكود هو ${minSubtotal} ر.ي`,
        };
      }

      let discountYer = 0;
      const val = Number(coupon.discount_value || 0);

      if (coupon.discount_type === 'percent') {
        discountYer = (subtotalYer * val) / 100;
        if (coupon.max_discount_yer !== null && coupon.max_discount_yer !== undefined) {
          discountYer = Math.min(discountYer, Number(coupon.max_discount_yer));
        }
      } else {
        discountYer = val;
      }

      discountYer = Math.max(0, Math.min(subtotalYer, Number(discountYer.toFixed(0))));

      return {
        valid: true,
        couponId: coupon.id,
        usedCount: Number(coupon.used_count || 0),
        code: coupon.code,
        discountType: coupon.discount_type,
        discountValue: val,
        discountYer,
      };
    };

    const withoutCache = async (handler) => {
      const response = await handler();
      const headers = new Headers(response.headers);
      headers.set('Cache-Control', 'no-store, no-cache, max-age=0, must-revalidate');
      headers.set('CDN-Cache-Control', 'no-store');
      headers.set('Surrogate-Control', 'no-store');
      headers.set('Pragma', 'no-cache');
      headers.set('Expires', '0');
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
    };

    if (url.pathname === '/' || url.pathname === '/api/health') {
      return jsonResponse({
        ok: true,
        service: 'ofra-store-api',
        message: 'OFRA Store Cloudflare Worker is running',
      });
    }

    // 0) بيانات الواجهة الرئيسية
    if (url.pathname === '/api/storefront' && request.method === 'GET') {
      return withoutCache(async () => {
        try {
          const [config, banners, categories, brands, homeSections, policies] = await Promise.all([
            getStoreConfig({ strict: true }),
            safeFetchTable('banners', { select: '*', is_active: 'eq.true', order: 'sort_order.asc.nullslast' }),
            fetchTable('categories', { select: '*', is_active: 'eq.true', order: 'sort_order.asc.nullslast' }),
            safeFetchTable('brands', { select: '*', is_active: 'eq.true', order: 'sort_order.asc.nullslast' }),
            fetchTable('home_sections', { select: '*', is_active: 'eq.true', order: 'sort_order.asc.nullslast' }),
            safeFetchTable('policies', { select: '*', is_active: 'eq.true', order: 'sort_order.asc.nullslast' }),
          ]);

          return jsonResponse({
            ok: true,
            settings: config.settings,
            rates: { sar: config.sarRate, usd: config.usdRate },
            shipping: { sanaa_yer: config.shippingSanaaYer, other_yer: config.shippingOtherYer },
            governorates: config.shippingGovernorates,
            shipping_zones: config.shippingZones,
            banners,
            categories,
            brands,
            home_sections: homeSections,
            sections: homeSections,
            policies,
          });
        } catch (error) {
          return upstreamFailure(error);
        }
      });
    }

    // 0.1) إعدادات المتجر والهوية والفوتر والسياسات والدفع والشحن
    if (url.pathname === '/api/settings' && request.method === 'GET') {
      return withoutCache(async () => {
        try {
          const [config, paymentMethods, policies] = await Promise.all([
            getStoreConfig({ strict: true }),
            safeFetchTable('payment_methods', { select: '*' }),
            safeFetchTable('policies', { select: '*', is_active: 'eq.true', order: 'sort_order.asc.nullslast' }),
          ]);

          return jsonResponse({
            ok: true,
            settings: config.settings,
            rates: { sar: config.sarRate, usd: config.usdRate },
            shipping: { sanaa_yer: config.shippingSanaaYer, other_yer: config.shippingOtherYer },
            governorates: config.shippingGovernorates,
            payment_methods: paymentMethods,
            shipping_zones: config.shippingZones,
            policies,
          });
        } catch (error) {
          return upstreamFailure(error);
        }
      });
    }

    // 0.2) التحقق من كود الخصم
    if (url.pathname === '/api/coupons/validate' && request.method === 'POST') {
      let body;
      try {
        body = await request.json();
      } catch {
        return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400);
      }

      const config = await getStoreConfig();
      const currency = normalizeCurrency(body.currency || body.currency_code);
      const subtotalYer = Math.max(0, Number(body.subtotal_yer || 0));
      const result = await evaluateCoupon(body.code, subtotalYer);

      if (!result.valid) {
        return jsonResponse({ ok: false, error: result.error }, 400);
      }

      return jsonResponse({
        ok: true,
        code: result.code,
        discount_type: result.discountType,
        discount_value: result.discountValue,
        discount_yer: result.discountYer,
        discount_display: config.convertFromYer(result.discountYer, currency),
        currency,
      });
    }

    // 1) قائمة الكتالوج
    if (url.pathname === '/api/products' && request.method === 'GET') {
      return withoutCache(async () => {
        const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10));
        const limit = Math.min(50, Math.max(1, parseInt(url.searchParams.get('limit') || '16', 10)));
        const search = (url.searchParams.get('search') || '').trim();
        const featuredOnly = url.searchParams.get('featured') === 'true';
        const categoryId = (url.searchParams.get('category_id') || '').trim();
        const brandId = (url.searchParams.get('brand_id') || '').trim();
        const from = (page - 1) * limit;
        const to = from + limit - 1;

        const selectCols =
          'id,slug,sku,name_ar,name_en,base_price,sale_price,stock_quantity,main_image_url,gallery_images,has_variants,variants,is_featured,category_id,brand_id,badge_text,tags,home_section_ids,sales_count,views_count,created_at,manage_stock,tag_slug,short_description_ar,description_ar';

        const targetUrl = new URL('/rest/v1/products', cleanBaseUrl);
        targetUrl.searchParams.set('select', selectCols);
        targetUrl.searchParams.set('is_active', 'eq.true');
        targetUrl.searchParams.set('order', 'created_at.desc.nullslast');

        if (featuredOnly) {
          targetUrl.searchParams.set('is_featured', 'eq.true');
        }
        if (categoryId) {
          targetUrl.searchParams.set('category_id', `eq.${categoryId}`);
        }
        if (brandId) {
          targetUrl.searchParams.set('brand_id', `eq.${brandId}`);
        }

        if (search) {
          const safeSearch = search.replace(/[%*,]/g, '');
          targetUrl.searchParams.set(
            'or',
            `(name_ar.ilike.*${safeSearch}*,name_en.ilike.*${safeSearch}*,sku.ilike.*${safeSearch}*)`
          );
        }

        const supaRes = await fetch(targetUrl.toString(), {
          headers: {
            ...supaHeaders,
            Range: `${from}-${to}`,
            Prefer: 'count=exact',
          },
        });

        const contentRange = supaRes.headers.get('content-range') || '';
        const totalPart = contentRange.split('/')[1];
        const parsedTotal = totalPart && totalPart !== '*' ? parseInt(totalPart, 10) : null;

        if (supaRes.status === 416) {
          return jsonResponse({
            ok: true,
            page,
            limit,
            total: Number.isFinite(parsedTotal) ? parsedTotal : 0,
            count: 0,
            items: [],
          });
        }

        const rawItems = await supaRes.json();
        if (!supaRes.ok) {
          return jsonResponse(
            { ok: false, error: 'Failed to fetch products', details: rawItems },
            supaRes.status
          );
        }

        const items = normalizeProductVariants(rawItems);
        const total = Number.isFinite(parsedTotal) ? parsedTotal : items.length;

        return jsonResponse({
          ok: true,
          page,
          limit,
          total,
          count: items.length,
          items,
        });
      });
    }

    // 2) تفاصيل منتج واحد عبر slug
    const detailMatch = url.pathname.match(/^\/api\/products\/([^/]+)$/);
    if (detailMatch && request.method === 'GET') {
      return withoutCache(async () => {
        const slug = decodeURIComponent(detailMatch[1]);
        const detailCols =
          'id,sku,category_id,brand_id,name_ar,name_en,slug,short_description_ar,description_ar,base_price,sale_price,stock_quantity,main_image_url,gallery_images,has_variants,variants,is_featured,badge_text,tags,home_section_ids,sales_count,views_count,created_at,manage_stock,tag_slug';

        const targetUrl = new URL('/rest/v1/products', cleanBaseUrl);
        targetUrl.searchParams.set('select', detailCols);
        targetUrl.searchParams.set('slug', `eq.${slug}`);
        targetUrl.searchParams.set('is_active', 'eq.true');
        targetUrl.searchParams.set('limit', '1');

        const supaRes = await fetch(targetUrl.toString(), { headers: supaHeaders });
        const rows = await supaRes.json();

        if (!supaRes.ok) {
          return jsonResponse(
            { ok: false, error: 'Failed to fetch product details', details: rows },
            supaRes.status
          );
        }

        if (!Array.isArray(rows) || rows.length === 0) {
          return jsonResponse({ ok: false, error: 'Product not found' }, 404);
        }

        const [product] = normalizeProductVariants([rows[0]]);

        return jsonResponse({
          ok: true,
          product,
        });
      });
    }

    // 3) إنشاء طلب عبر RPC الذري ofra_submit_order
    if (url.pathname === '/api/orders' && request.method === 'POST') {
      const serviceKey = String(env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
      if (!serviceKey) {
        return jsonResponse(
          {
            ok: false,
            error: 'Missing SUPABASE_SERVICE_ROLE_KEY in Worker variables',
            message: 'خدمة إرسال الطلبات غير مهيأة. على الإدارة ضبط SUPABASE_SERVICE_ROLE_KEY في متغيرات Worker.',
          },
          500
        );
      }

      let body;
      try {
        body = await request.json();
      } catch {
        return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400);
      }
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return jsonResponse({ ok: false, error: 'Invalid order body' }, 400);
      }

      const shippingObj =
        body.shipping_address && typeof body.shipping_address === 'object'
          ? body.shipping_address
          : {};

      const governorate = String(body.governorate || shippingObj.governorate || '').trim();
      const city = String(body.city || shippingObj.city || '').trim();
      const requestedZoneId = shippingObj.shipping_zone_id == null
        ? null
        : String(shippingObj.shipping_zone_id).trim();
      const rawCustomAreaName = shippingObj.custom_area_name ?? body.custom_area_name;
      if (rawCustomAreaName != null && typeof rawCustomAreaName !== 'string') {
        return jsonResponse(
          { ok: false, persisted: false, error: 'invalid_shipping_area' },
          400
        );
      }
      const customAreaName = String(rawCustomAreaName || '').trim();
      const fullAddress = String(
        body.address_details ||
        body.full_address ||
        shippingObj.full_address ||
        shippingObj.address_details ||
        ''
      ).trim();

      const paymentMethod = String(body.payment_method || '').trim();
      const isSanaaOrCapital = governorate === 'صنعاء' || governorate === 'أمانة العاصمة';

      // منع الدفع عند الاستلام لغير صنعاء وأمانة العاصمة على مستوى الـ Worker
      if (paymentMethod === 'cod' && !isSanaaOrCapital) {
        return jsonResponse(
          {
            ok: false,
            persisted: false,
            error: 'cod_not_allowed_for_governorate',
            message: 'الدفع عند الاستلام متاح فقط لصنعاء وأمانة العاصمة',
          },
          400
        );
      }

      const rawReceipt = String(body.receipt_url || body.payment_receipt_url || '').trim();
      const normalizedReceipt = normalizeReceiptReference(rawReceipt);

      if (paymentMethod === 'transfer_wallet' && !rawReceipt) {
        return jsonResponse(
          {
            ok: false,
            persisted: false,
            error: 'receipt_required',
            message: 'يرجى إرفاق إيصال التحويل لإتمام الطلب للمراجعة اليدوية',
          },
          400
        );
      }
      if (
        (paymentMethod === 'transfer_wallet' && !normalizedReceipt) ||
        (paymentMethod === 'cod' && rawReceipt)
      ) {
        return jsonResponse(
          {
            ok: false,
            persisted: false,
            error: 'invalid_receipt',
            message: 'الإيصال غير صالح. ارفع صورة بصيغة مدعومة من نموذج الدفع ثم أعد المحاولة.',
          },
          400
        );
      }

      // التحقق من هوية المشتري إذا أُرسل Authorization Bearer token
      let verifiedBuyer = null;
      const authHeader = request.headers.get('Authorization') || '';
      const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
      if (bearerMatch) {
        const token = bearerMatch[1].trim();
        if (token && token !== apiKey) {
          let userRes;
          try {
            userRes = await fetchUpstream(`${cleanBaseUrl}/auth/v1/user`, {
              headers: {
                apikey: apiKey,
                Authorization: `Bearer ${token}`,
              },
            });
          } catch (error) {
            return upstreamFailure(error);
          }
          if (!userRes.ok) {
            return jsonResponse({ ok: false, error: 'invalid_ticket' }, 401);
          }
          let userJson;
          try {
            userJson = await userRes.json();
          } catch {
            return jsonResponse(
              { ok: false, persisted: false, error: 'invalid_upstream_response' },
              502
            );
          }
          verifiedBuyer = userJson?.id || null;
        }
      }

      let config;
      try {
        config = await getStoreConfig({ strict: true });
      } catch (error) {
        return upstreamFailure(error);
      }
      let shipping;
      try {
        shipping = resolveShipping(
          config.settings,
          governorate,
          requestedZoneId,
          customAreaName
        );
      } catch (error) {
        const code = error instanceof Error ? error.message : 'invalid_governorate';
        return jsonResponse({ ok: false, persisted: false, error: code }, 400);
      }
      const items = Array.isArray(body.items) ? body.items : [];
      const rpcItems = items.map((i) => {
        const qty = Math.max(1, parseInt(i.quantity || '1', 10));
        const unitYer = Number(i.unit_price_yer ?? i.unit_price ?? 0);
        return {
          product_id: i.product_id,
          variant_id: i.variant_id ?? null,
          variant_name: i.variant_name ?? null,
          quantity: qty,
          unit_price_yer: unitYer,
          total_price_yer: Number((unitYer * qty).toFixed(2)),
        };
      });

      const shippingYer = shipping.feeYer;
      const subtotalYer = Number(
        body.subtotal_yer ??
        rpcItems.reduce((sum, it) => sum + Number(it.total_price_yer || 0), 0).toFixed(2)
      );
      const discountYer = Number(body.discount_yer ?? 0);
      const totalYer = Number(
        body.total_yer ?? Math.max(0, subtotalYer - discountYer) + shippingYer
      );

      const rpcPayload = {
        customer_name: String(body.customer_name || '').trim(),
        customer_phone: String(body.phone || body.customer_phone || '').trim(),
        customer_email: String(body.customer_email || body.email || '').trim() || null,
        shipping_address: {
          governorate,
          city: shipping.area ? [shipping.area.name, city].filter(Boolean).join(' - ') : city,
          full_address: fullAddress,
          ...(shipping.area
            ? {
              shipping_zone_id: shipping.area.id,
              shipping_zone_name: shipping.area.name,
            }
            : {}),
          ...(!shipping.area && shipping.customAreaName
            ? { custom_area_name: shipping.customAreaName }
            : {}),
          ...(shippingObj.account_ticket ? { account_ticket: shippingObj.account_ticket } : {}),
        },
        payment_method: String(body.payment_method || '').trim(),
        payment_receipt_url: normalizedReceipt,
        coupon_code: String(body.coupon_code || '').trim() || null,
        currency_code: normalizeCurrency(body.currency || body.currency_code),
        items: rpcItems,
        subtotal_yer: subtotalYer,
        shipping_yer: shippingYer,
        discount_yer: discountYer,
        total_yer: totalYer,
        customer_note: body.customer_note ?? null,
      };

      const serviceHeaders = {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      };

      let rpcRes;
      try {
        rpcRes = await fetchUpstream(`${cleanBaseUrl}/rest/v1/rpc/ofra_submit_order`, {
          method: 'POST',
          headers: serviceHeaders,
          body: JSON.stringify({
            payload: rpcPayload,
            verified_buyer: verifiedBuyer,
          }),
        }, 25000);
      } catch (error) {
        return upstreamFailure(error);
      }

      let rpcData;
      try {
        rpcData = await rpcRes.json();
      } catch {
        return jsonResponse(
          {
            ok: false,
            persisted: false,
            error: 'invalid_upstream_response',
            message: 'أعادت خدمة الطلبات استجابة غير مفهومة. تحقق من حالة الطلب قبل إعادة المحاولة.',
          },
          502
        );
      }
      if (!rpcRes.ok) {
        const rawError = String(rpcData?.message || rpcData?.error || '');
        console.error('ofra_submit_order_rpc_failed', {
          status: rpcRes.status,
          rpcData,
          verifiedBuyer,
          paymentMethod: rpcPayload.payment_method,
          receipt: rpcPayload.payment_receipt_url,
          governorate: rpcPayload.shipping_address?.governorate,
          zoneId: rpcPayload.shipping_address?.shipping_zone_id ?? null,
          subtotalYer: rpcPayload.subtotal_yer,
          shippingYer: rpcPayload.shipping_yer,
          discountYer: rpcPayload.discount_yer,
          totalYer: rpcPayload.total_yer,
        });
        const isInvalidVariant =
          rawError === 'invalid_variant' ||
          String(rpcData?.details || '').includes('invalid_variant') ||
          String(rpcData?.hint || '').includes('invalid_variant');

        if (isInvalidVariant) {
          return jsonResponse(
            {
              ok: false,
              persisted: false,
              error: 'invalid_variant',
              message:
                'تغيّر أحد خيارات منتج في السلة. أزل هذا العنصر وحده، ثم أعد اختيار الخيار المتاح من صفحة المنتج وأضفه مجدداً؛ اترك بقية السلة كما هي.',
            },
            422
          );
        }

        if (
          rawError === 'invalid_receipt' ||
          String(rpcData?.details || '').includes('invalid_receipt') ||
          String(rpcData?.hint || '').includes('invalid_receipt')
        ) {
          return jsonResponse(
            {
              ok: false,
              persisted: false,
              error: 'invalid_receipt',
              message: 'لم يُقبل الإيصال أو استُخدم من قبل. ارفع صورة جديدة وواضحة بصيغة مدعومة.',
            },
            400
          );
        }

        const publicErrors = new Set([
          'invalid_order',
          'cod_unavailable',
          'invalid_ticket',
          'invalid_product',
          'invalid_quantity',
          'price_changed',
          'insufficient_stock',
          'invalid_coupon',
          'total_changed',
          'shipping_zone_required',
          'invalid_shipping_zone',
          'invalid_shipping_area',
          'invalid_governorate',
        ]);
        const safeError = publicErrors.has(rawError) ? rawError : 'order_submission_failed';
        return jsonResponse(
          {
            ok: false,
            persisted: false,
            error: safeError,
            message: safeError === 'order_submission_failed'
              ? 'تعذر حفظ الطلب بسبب خطأ داخلي. تحقق من حالة الطلب قبل إعادة المحاولة.'
              : 'تعذر اعتماد بيانات الطلب. راجع معلومات المنتجات والشحن والدفع ثم أعد المحاولة.',
          },
          safeError === 'order_submission_failed'
            ? 500
            : rpcRes.status >= 400 && rpcRes.status < 500
              ? rpcRes.status
              : 400
        );
      }

      const orderNumber = rpcData?.order_number || '';
      return jsonResponse(
        {
          ok: true,
          persisted: true,
          order_number: orderNumber,
          order: rpcData,
        },
        201
      );
    }

    return jsonResponse({ ok: false, error: 'Route not found' }, 404);
  },
};