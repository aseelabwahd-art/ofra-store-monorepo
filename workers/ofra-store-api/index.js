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

    if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) {
      return jsonResponse(
        {
          ok: false,
          error: 'Missing SUPABASE_URL or SUPABASE_ANON_KEY in Worker variables',
          message: 'خدمة المتجر غير مهيأة. على الإدارة ضبط SUPABASE_URL وSUPABASE_ANON_KEY في متغيرات Worker.',
        },
        500
      );
    }

    const cleanBaseUrl = env.SUPABASE_URL
      .trim()
      .replace(/\/+$/, '')
      .replace(/\/rest\/v1$/i, '');
    const apiKey = env.SUPABASE_ANON_KEY.trim();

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

    const safeFetchTable = async (table, queryParams = {}) => {
      try {
        const u = new URL(`/rest/v1/${table}`, cleanBaseUrl);
        Object.entries(queryParams).forEach(([k, v]) => u.searchParams.set(k, v));
        const r = await fetchUpstream(u.toString(), { headers: supaHeaders });
        if (!r.ok) return [];
        const d = await r.json();
        return Array.isArray(d) ? d : [];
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
        .filter((v) => v && typeof v === 'object' && v.is_active !== false)
        .map((v, idx) => {
          const optionNameAr = v.option_name_ar ?? v.option_name ?? 'النوع';
          const optionValueAr =
            v.option_value_ar ??
            v.option_value ??
            v.name_ar ??
            v.label_ar ??
            v.title ??
            v.name ??
            `خيار ${idx + 1}`;
          return {
            id: v.id ?? v.variant_id ?? `${fallbackProduct.id || 'var'}-${idx + 1}`,
            variant_id: v.variant_id ?? v.id ?? null,
            sku: v.sku ?? fallbackProduct.sku ?? null,
            option_name: v.option_name ?? optionNameAr,
            option_name_ar: optionNameAr,
            option_value: v.option_value ?? optionValueAr,
            option_value_ar: optionValueAr,
            price: v.price ?? fallbackProduct.base_price ?? null,
            sale_price: v.sale_price ?? null,
            stock_quantity: v.stock_quantity ?? fallbackProduct.stock_quantity ?? 0,
            image_url: v.image_url ?? fallbackProduct.main_image_url ?? null,
            is_active: v.is_active !== false,
          };
        });
    };

    const attachVariantsFromTable = async (products) => {
      const list = Array.isArray(products) ? products : [];
      const parsedMap = new Map(
        list.map((p, idx) => [p?.id ?? idx, parseVariantsField(p?.variants)])
      );

      const needLookup = list.filter((p, idx) => {
        const current = parsedMap.get(p?.id ?? idx) || [];
        return p && p.has_variants && current.length === 0;
      });

      if (needLookup.length === 0) {
        return list.map((p, idx) => ({
          ...p,
          variants: normalizeVariantList(parsedMap.get(p?.id ?? idx) || [], p),
        }));
      }

      const ids = [...new Set(needLookup.map((p) => p.id).filter(Boolean))];
      const byProductId = new Map();

      if (ids.length > 0) {
        const varUrl = new URL('/rest/v1/product_variants', cleanBaseUrl);
        varUrl.searchParams.set('select', '*');
        varUrl.searchParams.set('product_id', `in.(${ids.join(',')})`);
        const varRes = await fetch(varUrl.toString(), { headers: supaHeaders });
        if (varRes.ok) {
          const rows = await varRes.json();
          if (Array.isArray(rows)) {
            for (const row of rows) {
              const arr = byProductId.get(row.product_id) || [];
              arr.push(row);
              byProductId.set(row.product_id, arr);
            }
          }
        }
      }

      return list.map((p, idx) => {
        const jsonVariants = parsedMap.get(p?.id ?? idx) || [];
        const sourceVariants =
          jsonVariants.length > 0 ? jsonVariants : byProductId.get(p.id) || [];
        return {
          ...p,
          variants: normalizeVariantList(sourceVariants, p),
        };
      });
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

    const isCacheablePayload = (pathname, payload) => {
      if (!payload || typeof payload !== 'object' || payload.ok === false) {
        return false;
      }

      if (pathname === '/api/products') {
        const items = Array.isArray(payload.items) ? payload.items : null;
        const count = Number(payload.count ?? -1);
        const total = Number(payload.total ?? -1);
        const page = Number(payload.page ?? 1);

        if (!items) return false;
        if (count !== items.length) return false;
        if (!Number.isFinite(total) || total < 0) return false;
        if (page === 1 && items.length === 0 && total > 0) return false;
        if (total === 0 && items.length > 0) return false;
      }

      if (pathname === '/api/storefront') {
        const categories = Array.isArray(payload.categories) ? payload.categories : [];
        const sections = Array.isArray(payload.home_sections) ? payload.home_sections : [];
        if (categories.length === 0 && sections.length === 0) return false;
      }

      return true;
    };

    const withCache = async (ttlSeconds, handler) => {
      if (request.method !== 'GET') return handler();
      const cache = caches.default;
      const cacheKey = new Request(request.url, { method: 'GET' });
      const cached = await cache.match(cacheKey);
      if (cached) return cached;

      const response = await handler();
      if (response.status === 200) {
        let shouldCache = true;
        try {
          const data = await response.clone().json();
          shouldCache = isCacheablePayload(url.pathname, data);
        } catch (_) {
          shouldCache = false;
        }

        if (shouldCache) {
          const cloned = response.clone();
          const headers = new Headers(cloned.headers);
          headers.set('Cache-Control', `public, max-age=${ttlSeconds}, s-maxage=${ttlSeconds}`);
          const cacheableResponse = new Response(cloned.body, {
            status: cloned.status,
            statusText: cloned.statusText,
            headers,
          });
          ctx.waitUntil(cache.put(cacheKey, cacheableResponse));
        } else {
          const headers = new Headers(response.headers);
          headers.set('Cache-Control', 'no-store');
          return new Response(response.body, {
            status: response.status,
            statusText: response.statusText,
            headers,
          });
        }
      }
      return response;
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
      return withCache(60, async () => {
        const [config, banners, categories, brands, homeSections, policies] = await Promise.all([
          getStoreConfig(),
          safeFetchTable('banners', { select: '*', is_active: 'eq.true', order: 'sort_order.asc.nullslast' }),
          safeFetchTable('categories', { select: '*', is_active: 'eq.true', order: 'sort_order.asc.nullslast' }),
          safeFetchTable('brands', { select: '*', is_active: 'eq.true', order: 'sort_order.asc.nullslast' }),
          safeFetchTable('home_sections', { select: '*', is_active: 'eq.true', order: 'sort_order.asc.nullslast' }),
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
      });
    }

    // 0.1) إعدادات المتجر والهوية والفوتر والسياسات والدفع والشحن
    if (url.pathname === '/api/settings' && request.method === 'GET') {
      return withCache(60, async () => {
        const [config, paymentMethods, policies] = await Promise.all([
          getStoreConfig(),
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
      return withCache(60, async () => {
        const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10));
        const limit = Math.min(50, Math.max(1, parseInt(url.searchParams.get('limit') || '16', 10)));
        const search = (url.searchParams.get('search') || '').trim();
        const featuredOnly = url.searchParams.get('featured') === 'true';
        const categoryId = (url.searchParams.get('category_id') || '').trim();
        const brandId = (url.searchParams.get('brand_id') || '').trim();
        const from = (page - 1) * limit;
        const to = from + limit - 1;

        const selectCols =
          'id,slug,sku,name_ar,name_en,base_price,sale_price,stock_quantity,main_image_url,gallery_images,has_variants,variants,is_featured,category_id,brand_id';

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

        const items = await attachVariantsFromTable(rawItems);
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
      return withCache(120, async () => {
        const slug = decodeURIComponent(detailMatch[1]);
        const detailCols =
          'id,sku,category_id,brand_id,name_ar,name_en,slug,short_description_ar,description_ar,base_price,sale_price,stock_quantity,main_image_url,gallery_images,has_variants,variants,is_featured';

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

        const [product] = await attachVariantsFromTable([rows[0]]);

        return jsonResponse({
          ok: true,
          product,
        });
      });
    }

    // 3) إنشاء طلب عبر RPC الذري ofra_submit_order
    if (url.pathname === '/api/orders' && request.method === 'POST') {
      if (!env.SUPABASE_SERVICE_ROLE_KEY) {
        return jsonResponse(
          { ok: false, error: 'Missing SUPABASE_SERVICE_ROLE_KEY in Worker variables' },
          500
        );
      }

      let body;
      try {
        body = await request.json();
      } catch {
        return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400);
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
      const receiptMatch = rawReceipt.match(
        /(receipts\/[^\s?#]+\.(?:jpe?g|png|webp))(?:$|[?#])/i
      );
      const normalizedReceipt = receiptMatch
        ? decodeURIComponent(receiptMatch[1])
        : /^https?:\/\//i.test(rawReceipt)
          ? rawReceipt
          : null;

      if (paymentMethod === 'transfer_wallet' && !normalizedReceipt) {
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

      const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY.trim();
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
              details: rpcData,
            },
            422
          );
        }

        return jsonResponse(
          {
            ok: false,
            persisted: false,
            error: rawError || 'Failed to submit order',
            details: rpcData,
          },
          rpcRes.status >= 400 ? rpcRes.status : 400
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