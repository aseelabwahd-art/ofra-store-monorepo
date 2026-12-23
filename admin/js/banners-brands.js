(function () {
    'use strict';

    let cachedBanners = window.cachedBanners || [];
    let cachedBrands = window.cachedBrands || [];
    let editingBannerId = null;
    let editingBrandId = null;

    window.state = window.state || {};
    window.state.banners = window.state.banners || [];
    window.state.brands = window.state.brands || [];
    window.state.sections = window.state.sections || [];

    const esc = (v) => {
        if (typeof window.escapeHtml === 'function') return window.escapeHtml(String(v ?? ''));
        return String(v ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    };

    const toast = (msg, isErr) => {
        if (typeof window.showToast === 'function') {
            window.showToast(msg, isErr);
        } else {
            (isErr ? console.error : console.log)(msg);
        }
    };

    function isSafeColor(val) {
        if (!val) return false;
        const s = String(val).trim();
        return /^#[0-9A-Fa-f]{3}([0-9A-Fa-f]{3})?([0-9A-Fa-f]{2})?$/.test(s) || /^rgb(a)?\(/i.test(s);
    }

    function normalizeHexColor(val, fallback) {
        const s = String(val || '').trim();
        if (!s) return fallback;
        if (/^#[0-9A-Fa-f]{6}$/.test(s)) return s.toUpperCase();
        if (/^#[0-9A-Fa-f]{3}$/.test(s)) {
            return ('#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3]).toUpperCase();
        }
        return s;
    }

    function getClient() {
        const url = (document.getElementById('sbUrl')?.value || window.SB_URL || localStorage.getItem('ofra_sb_url') || '').trim();
        const key = (document.getElementById('sbKey')?.value || window.SB_KEY || localStorage.getItem('ofra_sb_key') || '').trim();
        if (!url || !key) return null;
        if (window._ofraBbClient && window._ofraBbUrl === url && window._ofraBbKey === key) {
            return window._ofraBbClient;
        }
        if (typeof window.supabase !== 'undefined' && typeof window.supabase.createClient === 'function') {
            window._ofraBbClient = window.supabase.createClient(url, key);
            window._ofraBbUrl = url;
            window._ofraBbKey = key;
            return window._ofraBbClient;
        }
        return null;
    }

    async function sbFetchSafe(path, options) {
        const method = (options?.method || 'GET').toUpperCase();
        const parsedBody = options?.body
            ? (typeof options.body === 'string' ? JSON.parse(options.body) : options.body)
            : undefined;

        if (method === 'GET') {
            if (typeof window.sbFetch === 'function') {
                return await window.sbFetch(path);
            }
            if (typeof window.sbReq === 'function') {
                const res = await window.sbReq(path, 'GET');
                return Array.isArray(res?.data) ? res.data : (res?.data ?? []);
            }
        } else if (typeof window.sbReq === 'function') {
            const extraHeaders = method === 'DELETE'
                ? {}
                : { Prefer: 'return=representation' };
            const res = await window.sbReq(path, method, parsedBody, extraHeaders);
            if (path.startsWith('banners') && ['PATCH', 'POST'].includes(method) && !res?.data?.length) {
                throw new Error('لم يتم حفظ البانر، تحقق من الصلاحيات ومعرّف البانر');
            }
            return Array.isArray(res?.data) ? res.data : (res?.data ?? res);
        }

        const client = getClient();
        if (!client) {
            throw new Error('لم يتم الاتصال بقاعدة بيانات Supabase بعد');
        }

        const [tablePart, queryPart] = String(path).split('?');
        const q = new URLSearchParams(queryPart || '');
        const idEq = q.get('id');

        if (method === 'GET') {
            let query = client.from(tablePart).select(q.get('select') || '*');
            const order = q.get('order');
            if (order) {
                const [col, dir] = order.split('.');
                if (col) query = query.order(col, { ascending: dir !== 'desc' });
            }
            const { data, error } = await query;
            if (error) throw error;
            return data || [];
        }

        const payload = parsedBody || {};
        if (method === 'POST') {
            const { data, error } = await client.from(tablePart).insert(payload).select();
            if (error) throw error;
            return data;
        }
        if (method === 'PATCH') {
            let query = client.from(tablePart).update(payload);
            if (idEq && idEq.startsWith('eq.')) {
                query = query.eq('id', idEq.slice(3));
            }
            const { data, error } = await query.select();
            if (error) throw error;
            return data;
        }
        if (method === 'DELETE') {
            let query = client.from(tablePart).delete();
            if (idEq && idEq.startsWith('eq.')) {
                query = query.eq('id', idEq.slice(3));
            }
            const { data, error } = await query;
            if (error) throw error;
            return data;
        }
        throw new Error('عملية غير مدعومة');
    }

    function getAvailableSections() {
        if (Array.isArray(window.cachedSections) && window.cachedSections.length) {
            return window.cachedSections;
        }
        if (Array.isArray(window.state?.sections) && window.state.sections.length) {
            return window.state.sections;
        }
        if (typeof storeData !== 'undefined' && Array.isArray(storeData?.sections)) {
            return storeData.sections;
        }
        return [];
    }

    function populateBannerSectionSelect(sections) {
        const sel = document.getElementById('b_section_id');
        if (!sel) return;
        const list = Array.isArray(sections) ? sections : getAvailableSections();
        const cur = sel.value;
        sel.innerHTML = '<option value="">-- بدون قسم (بانر عام) --</option>' +
            list.map(s => `<option value="${esc(String(s.id))}">${esc(s.title_ar || s.title_en || s.id)}</option>`).join('');
        if (cur) {
            if (!Array.from(sel.options).some(o => o.value === cur)) sel.add(new Option('قسم غير متاح: ' + cur, cur));
            sel.value = cur;
        }
    }

    function populateBrandSectionsMultiSelect(sections) {
        const multi = document.getElementById('br_home_sections');
        if (!multi) return;
        const list = Array.isArray(sections) ? sections : getAvailableSections();
        const prev = Array.from(multi.selectedOptions || []).map(o => String(o.value));
        multi.innerHTML = list
            .map(s => `<option value="${esc(String(s.id))}">${esc(s.title_ar || s.title_en || s.id)}</option>`)
            .join('');
        Array.from(multi.options).forEach((o) => {
            if (prev.includes(String(o.value))) o.selected = true;
        });
    }

    function triggerStorefrontRefreshIfAvailable() {
        try {
            if (typeof window.renderAllStorefront === 'function') {
                window.renderAllStorefront();
            } else if (typeof window.refreshStorefront === 'function') {
                window.refreshStorefront();
            }
        } catch (_) { }
    }

    function ensureBannerCustomizationFields() {
        const bannerTab = document.getElementById('tab-banners');
        if (bannerTab) {
            const grid = bannerTab.querySelector('.grid-3');
            if (grid) {
                const specs = [
                    {
                        id: 'b_title_color',
                        name: 'banner_title_color',
                        label: 'لون نص عنوان البانر',
                        type: 'text',
                        def: '#FFFFFF',
                    },
                    {
                        id: 'b_font_family',
                        name: 'banner_font_family',
                        label: 'شكل خط عنوان البانر',
                        type: 'text',
                        def: 'Cairo',
                    },
                ];

                let added = false;
                specs.forEach(sp => {
                    if (document.getElementById(sp.id)) return;
                    const wrap = document.createElement('div');
                    const lbl = document.createElement('label');
                    lbl.setAttribute('for', sp.id);
                    lbl.textContent = sp.label;

                    const inp = document.createElement('input');
                    inp.id = sp.id;
                    inp.name = sp.name;
                    inp.type = sp.type;
                    inp.value = sp.def;

                    wrap.appendChild(lbl);
                    wrap.appendChild(inp);
                    grid.appendChild(wrap);
                    added = true;
                });

                if (added && window.OfraCustomizationPatch && typeof window.OfraCustomizationPatch.enhanceInputs === 'function') {
                    window.OfraCustomizationPatch.enhanceInputs();
                }
            }
        }

        const secSel = document.getElementById('b_section_id');
        if (secSel && secSel.options.length <= 1) {
            populateBannerSectionSelect(getAvailableSections());
        }
    }

    function ensureBrandCustomizationFields() {
        const brandTab = document.getElementById('tab-brands');
        if (brandTab) {
            const grid = brandTab.querySelector('.grid-3');
            if (grid) {
                const specs = [
                    {
                        id: 'br_title_color',
                        name: 'brand_title_color',
                        label: 'لون نص عنوان البراند',
                        type: 'text',
                        def: '#111111',
                    },
                    {
                        id: 'br_font_family',
                        name: 'brand_font_family',
                        label: 'شكل خط عنوان البراند',
                        type: 'text',
                        def: 'Cairo',
                    },
                ];

                let added = false;
                specs.forEach(sp => {
                    if (document.getElementById(sp.id)) return;
                    const wrap = document.createElement('div');
                    const lbl = document.createElement('label');
                    lbl.setAttribute('for', sp.id);
                    lbl.textContent = sp.label;

                    const inp = document.createElement('input');
                    inp.id = sp.id;
                    inp.name = sp.name;
                    inp.type = sp.type;
                    inp.value = sp.def;

                    wrap.appendChild(lbl);
                    wrap.appendChild(inp);
                    grid.appendChild(wrap);
                    added = true;
                });

                if (added && window.OfraCustomizationPatch && typeof window.OfraCustomizationPatch.enhanceInputs === 'function') {
                    window.OfraCustomizationPatch.enhanceInputs();
                }
            }
        }

        const multi = document.getElementById('br_home_sections');
        if (multi && multi.options.length === 0) {
            populateBrandSectionsMultiSelect(getAvailableSections());
        }
    }

    function getBannerGalleryList() {
        if (!Array.isArray(window.bannerGalleryImages)) window.bannerGalleryImages = [];
        return window.bannerGalleryImages;
    }

    function renderBannerGalleryList() {
        const box = document.getElementById('b_gallery_list');
        if (!box) return;
        const list = getBannerGalleryList();
        box.innerHTML = list.map((img, idx) => {
            const raw = typeof img === 'string' ? img : (img?.url || img?.src || '');
            const clean = typeof safeUrl === 'function' ? safeUrl(raw) : raw;
            return `
              <span class="badge" style="display:inline-flex;align-items:center;gap:6px">
                ${clean ? `<img src="${esc(clean)}" alt="" style="width:28px;height:28px;object-fit:cover;border-radius:4px" />` : ''}
                <span>صورة ${idx + 1}</span>
                <a href="#" onclick="event.preventDefault();window.bannerGalleryImages.splice(${idx},1);renderBannerGalleryList()">✕</a>
              </span>
            `;
        }).join('');
    }

    function addBannerGalleryImage() {
        const inp = document.getElementById('b_new_gallery_img');
        const val = (inp?.value || '').trim();
        if (!val) return;
        getBannerGalleryList().push(val);
        inp.value = '';
        renderBannerGalleryList();
    }

    function toggleBannerMediaInputs() {
        const type = document.getElementById('b_media_type')?.value || 'image';
        const isVideo = type === 'video';
        document.getElementById('b_img_desktop_wrap')?.classList.toggle('hidden', isVideo);
        document.getElementById('b_img_mobile_wrap')?.classList.toggle('hidden', isVideo);
        document.getElementById('b_video_wrap')?.classList.toggle('hidden', !isVideo);
    }

    function resetBannerForm() {
        ensureBannerCustomizationFields();
        editingBannerId = null;
        [
            'b_id', 'b_title_ar', 'b_title_en', 'b_subtitle_ar', 'b_subtitle_en',
            'b_desktop_image_url', 'b_mobile_image_url', 'b_video_url',
            'b_target_value', 'b_new_gallery_img', 'b_link_url',
            'b_cta_text_ar', 'b_cta_text_en', 'b_title_font_size',
            'b_cta_bg_color', 'b_cta_text_color', 'b_text_position'
        ].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.value = '';
        });
        if (document.getElementById('b_title_color')) document.getElementById('b_title_color').value = '#FFFFFF';
        if (document.getElementById('b_font_family')) document.getElementById('b_font_family').value = 'Cairo';
        if (document.getElementById('b_section_id')) document.getElementById('b_section_id').value = '';
        document.getElementById('b_slide_mode').value = 'auto';
        if (document.getElementById('b_slide_interval_sec')) document.getElementById('b_slide_interval_sec').value = 5;
        if (document.getElementById('b_media_type')) document.getElementById('b_media_type').value = 'image';
        if (document.getElementById('b_position')) document.getElementById('b_position').value = 'hero';
        if (document.getElementById('b_target_type')) document.getElementById('b_target_type').value = '';
        if (document.getElementById('b_sort_order')) document.getElementById('b_sort_order').value = 1;
        if (document.getElementById('b_is_active')) document.getElementById('b_is_active').value = 'true';
        if (document.getElementById('b_show_cta')) document.getElementById('b_show_cta').value = 'false';
        window.bannerGalleryImages = [];
        renderBannerGalleryList();
        toggleBannerMediaInputs();
    }

    function editBanner(b) {
        ensureBannerCustomizationFields();
        populateBannerSectionSelect(getAvailableSections());
        const item = typeof b === 'string' ? JSON.parse(b) : (b || {});
        editingBannerId = item.id || null;
        const setVal = (id, v) => {
            const el = document.getElementById(id);
            if (el && el.tagName === 'SELECT' && v && !Array.from(el.options).some(o => o.value === String(v))) {
                el.add(new Option('قيمة حالية: ' + v, v));
            }
            if (el) el.value = v ?? '';
        };
        setVal('b_id', item.id || '');
        setVal('b_title_ar', item.title_ar || item.title || '');
        setVal('b_title_en', item.title_en || '');
        setVal('b_subtitle_ar', item.subtitle_ar || '');
        setVal('b_subtitle_en', item.subtitle_en || '');
        const col = normalizeHexColor(item.title_color || item.text_color || '#FFFFFF', '#FFFFFF');
        setVal('b_title_color', col);
        setVal('b_font_family', item.font_family || item.title_font_family || 'Cairo');
        setVal('b_section_id', item.section_id || item.home_section_id || '');
        setVal('b_slide_mode', item.slide_mode || 'auto');
        setVal('b_slide_interval_sec', item.slide_interval_sec || item.slide_interval_ms / 1000 || 5);
        setVal('b_media_type', item.media_type || (item.video_url ? 'video' : 'image'));
        setVal('b_desktop_image_url', item.desktop_image_url || item.image_url || '');
        setVal('b_mobile_image_url', item.mobile_image_url || '');
        setVal('b_video_url', item.video_url || '');
        setVal('b_position', item.position || item.placement || 'hero');
        setVal('b_target_type', item.target_type || '');
        setVal('b_target_value', item.target_value || '');
        setVal('b_link_url', item.link_url || '');
        setVal('b_cta_text_ar', item.cta_text_ar || '');
        setVal('b_cta_text_en', item.cta_text_en || '');
        setVal('b_title_font_size', item.title_font_size || '');
        setVal('b_cta_bg_color', item.cta_bg_color || '');
        setVal('b_cta_text_color', item.cta_text_color || '');
        setVal('b_text_position', item.text_position || '');
        setVal('b_sort_order', item.sort_order ?? 1);
        setVal('b_is_active', String(item.is_active !== false));
        setVal('b_show_cta', String(Boolean(item.show_cta)));

        const extraImgs = [item.gallery_images, item.images, item.extra_images].find(a => Array.isArray(a) && a.length);
        window.bannerGalleryImages = [...(extraImgs || [])];
        renderBannerGalleryList();
        toggleBannerMediaInputs();
        document.getElementById('tab-banners')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    function editBannerById(id) {
        const list = Array.isArray(window.cachedBanners) && window.cachedBanners.length ? window.cachedBanners : cachedBanners;
        const found = list.find(item => String(item.id) === String(id));
        if (found) editBanner(found);
    }

    function buildBannerPayload() {
        const secRaw = (document.getElementById('b_section_id')?.value || '').trim();
        const secVal = secRaw || null;
        const rawColor = (document.getElementById('b_title_color')?.value || '').trim();
        const safeColor = isSafeColor(rawColor) ? normalizeHexColor(rawColor, '#FFFFFF') : '#FFFFFF';
        const fontVal = (document.getElementById('b_font_family')?.value || '').trim() || 'Cairo';
        const desktopUrl = (document.getElementById('b_desktop_image_url')?.value || '').trim();
        const mobileUrl = (document.getElementById('b_mobile_image_url')?.value || '').trim();
        const galleryList = Array.isArray(getBannerGalleryList()) ? [...getBannerGalleryList()] : [];
        const slideSec = Number(document.getElementById('b_slide_interval_sec').value);
        const posVal = (document.getElementById('b_position')?.value || '').trim() || 'hero';

        const payload = {
            title_ar: (document.getElementById('b_title_ar')?.value || '').trim() || null,
            title_en: (document.getElementById('b_title_en')?.value || '').trim() || null,
            subtitle_ar: (document.getElementById('b_subtitle_ar')?.value || '').trim() || null,
            subtitle_en: (document.getElementById('b_subtitle_en')?.value || '').trim() || null,
            desktop_image_url: desktopUrl,
            mobile_image_url: mobileUrl || desktopUrl,
            position: posVal,
            target_type: (document.getElementById('b_target_type')?.value || '').trim() || null,
            target_value: (document.getElementById('b_target_value')?.value || '').trim() || null,
            link_url: (document.getElementById('b_link_url')?.value || '').trim() || null,
            sort_order: Number(document.getElementById('b_sort_order')?.value || 1),
            is_active: document.getElementById('b_is_active')?.value !== 'false',
            section_id: secVal,
            gallery_images: galleryList,
            slide_mode: document.getElementById('b_slide_mode').value,
            slide_interval_sec: slideSec,
            slide_interval_ms: slideSec * 1000,
            media_type: (document.getElementById('b_media_type')?.value || '').trim() || 'image',
            video_url: (document.getElementById('b_video_url')?.value || '').trim() || null,
            text_color: safeColor,
            title_color: safeColor,
            font_family: fontVal,
            title_font_family: fontVal,
            title_font_size: (document.getElementById('b_title_font_size')?.value || '').trim() || null,
            text_position: (document.getElementById('b_text_position')?.value || '').trim() || null,
            cta_text_ar: (document.getElementById('b_cta_text_ar')?.value || '').trim() || null,
            cta_text_en: (document.getElementById('b_cta_text_en')?.value || '').trim() || null,
            cta_bg_color: (document.getElementById('b_cta_bg_color')?.value || '').trim() || null,
            cta_text_color: (document.getElementById('b_cta_text_color')?.value || '').trim() || null,
            show_cta: document.getElementById('b_show_cta')?.value === 'true',
            updated_at: new Date().toISOString(),
        };
        // A partial form must never clear fields maintained by another editor.
        for (const key of ['title_en', 'subtitle_ar', 'subtitle_en', 'title_font_size', 'text_position', 'cta_text_ar', 'cta_text_en', 'cta_bg_color', 'cta_text_color', 'show_cta']) {
            if (!document.getElementById('b_' + key)) delete payload[key];
        }
        return payload;
    }

    async function saveBanner() {
        ensureBannerCustomizationFields();
        const id = editingBannerId || (document.getElementById('b_id')?.value || '').trim() || null;
        try {
            const payload = buildBannerPayload();
            if (!Number.isSafeInteger(payload.slide_interval_sec) || payload.slide_interval_sec < 1 || payload.slide_interval_sec > 86400) throw new Error('مدة العرض يجب أن تكون عدداً صحيحاً');
            if (payload.media_type === 'video') {
                if (!payload.video_url) throw new Error('أدخل رابط الفيديو');
                const videoUrl = new URL(payload.video_url);
                if (!['https:', 'http:'].includes(videoUrl.protocol)) throw new Error('رابط الفيديو غير صالح');
            }
            if (payload.media_type !== 'video' && !payload.desktop_image_url && !payload.mobile_image_url && !getBannerGalleryList().length) throw new Error('أدخل صورة واحدة على الأقل للبانر');
            if (payload.target_type && payload.target_type !== 'url' && !payload.target_value) throw new Error('حدّد قيمة الهدف');
            if (payload.target_type === 'url' || (!payload.target_type && payload.link_url)) {
                const url = new URL(payload.target_type ? payload.target_value || payload.link_url : payload.link_url);
                if (!['https:', 'http:'].includes(url.protocol)) throw new Error('رابط غير صالح');
            }
            // Older databases do not expose slide_mode until migration 06 runs.
            if (!cachedBanners.some(row => Object.hasOwn(row, 'slide_mode')) && cachedBanners.length) {
                if (payload.slide_mode === 'auto') delete payload.slide_mode;
                else throw new Error('طبّق 06_storefront_banner_mode.sql ثم أعد تحميل البانرات لتفعيل السحب');
            }
            if (id) {
                await sbFetchSafe(`banners?id=eq.${encodeURIComponent(String(id))}`, { method: 'PATCH', body: JSON.stringify(payload) });
            } else {
                await sbFetchSafe('banners', { method: 'POST', body: JSON.stringify(payload) });
            }
            resetBannerForm();
            await loadBanners();
            triggerStorefrontRefreshIfAvailable();
            toast('تم حفظ البانر');
        } catch (err) {
            toast('تعذر حفظ البانر: ' + (err?.message || err), true);
            throw err;
        }
    }

    async function toggleBannerActive(id, nextActive) {
        try {
            await sbFetchSafe(`banners?id=eq.${encodeURIComponent(String(id))}`, {
                method: 'PATCH',
                body: JSON.stringify({ is_active: Boolean(nextActive), updated_at: new Date().toISOString() }),
            });
            await loadBanners();
            triggerStorefrontRefreshIfAvailable();
            toast(nextActive ? 'تم إظهار البانر' : 'تم إخفاء البانر');
        } catch (err) {
            toast('تعذر تحديث حالة البانر: ' + (err?.message || err), true);
        }
    }

    async function deleteBanner(id) {
        if (!confirm('حذف هذا البانر؟')) return;
        try {
            await sbFetchSafe(`banners?id=eq.${encodeURIComponent(String(id))}`, { method: 'DELETE' });
            await loadBanners();
            triggerStorefrontRefreshIfAvailable();
            toast('تم حذف البانر');
        } catch (err) {
            toast('تعذر حذف البانر: ' + (err?.message || err), true);
        }
    }

    async function loadBanners() {
        if (typeof window.loadHomeSections === 'function' && !getAvailableSections().length) {
            try { await window.loadHomeSections(); } catch (error) { console.error(error); toast('تعذر تحميل الأقسام: ' + error.message, true); }
        }
        populateBannerSectionSelect(getAvailableSections());
        ensureBannerCustomizationFields();

        const tbody = document.querySelector('#bannersTable tbody') || document.getElementById('bannersTable');
        const rows = await sbFetchSafe('banners?select=*&order=sort_order.asc.nullslast');
        cachedBanners = Array.isArray(rows) ? rows : [];
        window.cachedBanners = cachedBanners;
        window.state = window.state || {};
        window.state.banners = cachedBanners;

        const sections = getAvailableSections();

        if (!tbody) return;
        const secById = new Map(sections.map(s => [String(s.id), s.title_ar]));
        tbody.innerHTML = cachedBanners.map(b => {
            const title = b.title_ar || b.title_en || b.title || 'بانر بدون عنوان';
            const secName = secById.get(String(b.section_id || b.home_section_id || '')) || 'عام';
            const galCount = Array.isArray(b.gallery_images) ? b.gallery_images.length : (Array.isArray(b.images) ? b.images.length : 0);
            const totalImgs = galCount + (b.desktop_image_url || b.mobile_image_url || b.image_url ? 1 : 0);
            const isActive = b.is_active !== false;
            const fontLabel = b.font_family ? ` • ${b.font_family}` : '';
            const colorVal = b.title_color || b.text_color || '#FFFFFF';
            return `
              <tr>
                <td>
                  <strong>${esc(title)}</strong>
                  <div style="font-size:11.5px;color:#666;margin-top:2px">لون: ${esc(colorVal)}${esc(fontLabel)}</div>
                </td>
                <td>${esc(secName)}</td>
                <td>${totalImgs}</td>
                <td>${esc(b.slide_interval_sec || 5)} ث</td>
                <td>${isActive ? 'ظاهر' : 'مخفي'}</td>
                <td class="row-actions">
                  <button type="button" class="btn btn-outline" onclick="toggleBannerActive('${esc(String(b.id))}', ${!isActive})">${isActive ? 'إخفاء' : 'إظهار'}</button>
                  <button type="button" class="btn btn-outline" onclick="editBannerById('${esc(String(b.id))}')">تعديل</button>
                  <button type="button" class="btn btn-danger" onclick="deleteBanner('${esc(String(b.id))}')">حذف</button>
                </td>
              </tr>
            `;
        }).join('');
    }

    function resetBrandForm() {
        document.getElementById('br_fit').value = 'contain';
        ensureBrandCustomizationFields();
        editingBrandId = null;
        ['br_id', 'br_name_ar', 'br_name_en', 'br_slug', 'br_logo_url', 'br_banner_url', 'br_image_url'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.value = '';
        });
        if (document.getElementById('br_bg_color')) document.getElementById('br_bg_color').value = '#FFFFFF';
        if (document.getElementById('br_title_color')) document.getElementById('br_title_color').value = '#111111';
        if (document.getElementById('br_font_family')) document.getElementById('br_font_family').value = 'Cairo';
        if (document.getElementById('br_sort_order')) document.getElementById('br_sort_order').value = 1;
        if (document.getElementById('br_is_featured')) document.getElementById('br_is_featured').value = 'false';
        if (document.getElementById('br_is_active')) document.getElementById('br_is_active').value = 'true';
        const multi = document.getElementById('br_home_sections');
        if (multi && multi.options) {
            Array.from(multi.options).forEach(o => { o.selected = false; });
        }
    }

    function editBrand(br) {
        ensureBrandCustomizationFields();
        populateBrandSectionsMultiSelect(getAvailableSections());
        const item = typeof br === 'string' ? JSON.parse(br) : (br || {});
        editingBrandId = item.id || null;
        document.getElementById('br_fit').value = item.logo_fit || 'contain';
        if (document.getElementById('br_id')) document.getElementById('br_id').value = item.id || '';
        if (document.getElementById('br_name_ar')) document.getElementById('br_name_ar').value = item.name_ar || '';
        if (document.getElementById('br_name_en')) document.getElementById('br_name_en').value = item.name_en || '';
        if (document.getElementById('br_slug')) document.getElementById('br_slug').value = item.slug || '';
        const col = normalizeHexColor(item.title_color || item.text_color || '#111111', '#111111');
        if (document.getElementById('br_title_color')) document.getElementById('br_title_color').value = col;
        if (document.getElementById('br_font_family')) document.getElementById('br_font_family').value = item.font_family || 'Cairo';
        if (document.getElementById('br_logo_url')) document.getElementById('br_logo_url').value = item.logo_url || item.icon_url || '';
        if (document.getElementById('br_banner_url')) document.getElementById('br_banner_url').value = item.banner_url || '';
        if (document.getElementById('br_image_url')) document.getElementById('br_image_url').value = item.image_url || '';
        if (document.getElementById('br_sort_order')) document.getElementById('br_sort_order').value = item.sort_order ?? 1;
        if (document.getElementById('br_is_featured')) document.getElementById('br_is_featured').value = String(Boolean(item.is_featured));
        if (document.getElementById('br_is_active')) document.getElementById('br_is_active').value = String(item.is_active !== false);

        const secIds = new Set(Array.isArray(item.home_section_ids) ? item.home_section_ids.map(String) : []);
        const multi = document.getElementById('br_home_sections');
        if (multi && multi.options) {
            Array.from(multi.options).forEach(o => { o.selected = secIds.has(String(o.value)); });
        }
        document.getElementById('tab-brands')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    function editBrandById(id) {
        const list = Array.isArray(window.cachedBrands) && window.cachedBrands.length ? window.cachedBrands : cachedBrands;
        const found = list.find(item => String(item.id) === String(id));
        if (found) editBrand(found);
    }

    function buildBrandPayload() {
        const id = editingBrandId || (document.getElementById('br_id')?.value || '').trim() || null;
        const nameAr = (document.getElementById('br_name_ar')?.value || '').trim();
        const slugVal = (document.getElementById('br_slug')?.value || '').trim()
            || nameAr.toLowerCase().replace(/\s+/g, '-').replace(/[^\u0600-\u06FFa-z0-9_-]/g, '')
            || `brand-${Date.now()}`;
        const multi = document.getElementById('br_home_sections');
        const selectedSecs = multi ? Array.from(multi.selectedOptions || []).map(o => o.value) : [];
        const rawBgColor = (document.getElementById('br_bg_color')?.value || '').trim();
        const safeBgColor = isSafeColor(rawBgColor) ? normalizeHexColor(rawBgColor, '#FFFFFF') : '#FFFFFF';
        const rawColor = (document.getElementById('br_title_color')?.value || '').trim();
        const safeColor = isSafeColor(rawColor) ? normalizeHexColor(rawColor, '#111111') : '#111111';
        const existingItem = id
            ? (cachedBrands.find(b => String(b.id) === String(id)) || (window.cachedBrands || []).find(b => String(b.id) === String(id)) || null)
            : null;
        const logoInput = (document.getElementById('br_logo_url')?.value || '').trim();
        const imageInput = (document.getElementById('br_image_url')?.value || '').trim();
        const resolvedLogo = logoInput || imageInput || existingItem?.logo_url || existingItem?.image_url || '';

        return {
            name_ar: nameAr,
            name_en: (document.getElementById('br_name_en')?.value || '').trim() || null,
            slug: slugVal,
            logo_url: resolvedLogo,
            banner_url: (document.getElementById('br_banner_url')?.value || '').trim() || null,
            sort_order: Number(document.getElementById('br_sort_order')?.value || 1),
            is_featured: document.getElementById('br_is_featured')?.value === 'true',
            is_active: document.getElementById('br_is_active')?.value !== 'false',
            home_section_ids: selectedSecs,
            ...(existingItem?.logo_fit || document.getElementById('br_fit').value === 'cover'
                ? { logo_fit: document.getElementById('br_fit').value } : {}),
            logo_bg_color: safeBgColor,
            text_color: safeColor,
            title_color: safeColor,
            font_family: (document.getElementById('br_font_family')?.value || '').trim() || 'Cairo',
            image_url: imageInput || (existingItem?.image_url ?? null),
            updated_at: new Date().toISOString(),
        };
    }

    async function saveBrand() {
        ensureBrandCustomizationFields();
        const id = editingBrandId || (document.getElementById('br_id')?.value || '').trim() || null;
        const payload = buildBrandPayload();

        try {
            if (!payload.name_ar) throw new Error('أدخل اسم البراند');
            if (id) {
                await sbFetchSafe(`brands?id=eq.${encodeURIComponent(String(id))}`, { method: 'PATCH', body: JSON.stringify(payload) });
            } else {
                await sbFetchSafe('brands', { method: 'POST', body: JSON.stringify(payload) });
            }
            resetBrandForm();
            await loadBrands();
            triggerStorefrontRefreshIfAvailable();
            toast('تم حفظ البراند');
        } catch (err) {
            toast('تعذر حفظ البراند: ' + (err?.message || err), true);
            throw err;
        }
    }

    async function deleteBrand(id) {
        if (!confirm('حذف هذا البراند؟')) return;
        try {
            await sbFetchSafe(`brands?id=eq.${encodeURIComponent(String(id))}`, { method: 'DELETE' });
            await loadBrands();
            triggerStorefrontRefreshIfAvailable();
            toast('تم حذف البراند');
        } catch (err) {
            toast('تعذر حذف البراند: ' + (err?.message || err), true);
        }
    }

    async function loadBrands() {
        if (typeof window.loadHomeSections === 'function' && !getAvailableSections().length) {
            try { await window.loadHomeSections(); } catch (error) { console.error(error); toast('تعذر تحميل الأقسام: ' + error.message, true); }
        }
        populateBrandSectionsMultiSelect(getAvailableSections());
        ensureBrandCustomizationFields();

        const tbody = document.querySelector('#brandsTable tbody') || document.getElementById('brandsTable');
        const rows = await sbFetchSafe('brands?select=*&order=sort_order.asc.nullslast');
        cachedBrands = Array.isArray(rows) ? rows : [];
        window.cachedBrands = cachedBrands;
        window.state = window.state || {};
        window.state.brands = cachedBrands;

        if (typeof window.syncCategoryHomeSectionOptions === 'function') {
            window.syncCategoryHomeSectionOptions();
        }

        const prodBrandSel = document.getElementById('p_brand_id');
        if (prodBrandSel) {
            const cur = prodBrandSel.value;
            prodBrandSel.innerHTML = '<option value="">-- اختر البراند --</option>' +
                cachedBrands.map(b => `<option value="${esc(String(b.id))}">${esc(b.name_ar)}</option>`).join('');
            prodBrandSel.value = cur;
        }

        if (!tbody) return;
        tbody.innerHTML = cachedBrands.map(br => {
            const rawLogo = br.logo_url || br.icon_url || br.image_url || '';
            const cleanLogo = typeof safeUrl === 'function' ? safeUrl(rawLogo) : rawLogo;
            const fontLabel = br.font_family ? ` • ${br.font_family}` : '';
            const bgVal = br.logo_bg_color || br.bg_color || '#FFFFFF';
            const colorVal = br.title_color || br.text_color || '#111111';
            return `
              <tr>
                <td>${cleanLogo ? `<img src="${esc(cleanLogo)}" alt="" style="width:40px;height:40px;object-fit:cover;border-radius:50%;border:1px solid #eee;background:${esc(bgVal)}" />` : '—'}</td>
                <td>
                  <strong>${esc(br.name_ar)}</strong>
                  <div style="font-size:11.5px;color:#666;margin-top:2px">خلفية: ${esc(bgVal)} • نص: ${esc(colorVal)}${esc(fontLabel)}</div>
                </td>
                <td>${esc(br.sort_order ?? 1)}</td>
                <td>${br.is_active !== false ? 'نشط' : 'غير نشط'}</td>
                <td class="row-actions">
                  <button type="button" class="btn btn-outline" onclick="manageBrandProducts('${esc(String(br.id))}')">ربط وفك منتجات</button>
                  <button type="button" class="btn btn-outline" onclick="startBrandProduct('${esc(String(br.id))}')">إضافة منتج</button>
                  <button type="button" class="btn btn-outline" onclick="editBrandById('${esc(String(br.id))}')">تعديل</button>
                  <button type="button" class="btn btn-danger" onclick="deleteBrand('${esc(String(br.id))}')">حذف</button>
                </td>
              </tr>
            `;
        }).join('');
    }

    // Guard against overwriting a newer assignment from another editor.
    async function setBrandLink(productId, brandId, link) {
        const brand = encodeURIComponent(brandId);
        const guard = link ? 'is.null' : 'eq.' + brand;
        const result = await window.sbReq('products?id=eq.' + encodeURIComponent(productId) +
            '&brand_id=' + guard, 'PATCH', { brand_id: link ? brandId : null }, { Prefer: 'return=representation' });
        if (result.data?.length !== 1) throw new Error('تغيّر ارتباط المنتج، حدّث القائمة');
    }

    window.manageBrandProducts = function (brandId) {
        const el = suffix => document.getElementById('brand-products' + suffix);
        const dialog = el(''), scope = el('-scope'), list = el('-list');
        const previous = el('-prev'), next = el('-next');
        const brand = cachedBrands.find(b => String(b.id) === brandId);
        el('-title').textContent = brand?.name_ar || brandId;
        scope.value = 'linked';
        let offset = 0;
        const size = 20;
        async function load() {
            const link = scope.value === 'free';
            scope.disabled = previous.disabled = next.disabled = true;
            list.textContent = 'جارٍ التحميل…';
            try {
                const filter = link ? 'is.null' : 'eq.' + encodeURIComponent(brandId);
                const { data } = await window.sbReq('products?select=id,name_ar,sku&brand_id=' + filter +
                    '&order=name_ar.asc,id.asc&offset=' + offset + '&limit=' + (size + 1));
                if (!dialog.open) return;
                list.textContent = data.length ? '' : 'لا توجد منتجات';
                for (const item of data.slice(0, size)) {
                    const line = document.createElement('div');
                    line.className = 'row-actions';
                    const action = document.createElement('button');
                    action.type = 'button';
                    action.className = 'btn btn-outline';
                    action.textContent = link ? 'ربط' : 'فك الارتباط';
                    action.onclick = async () => {
                        action.disabled = true;
                        try {
                            await setBrandLink(item.id, brandId, link);
                            if (data.length === 1 && offset) offset -= size;
                            if (dialog.open) await load();
                        } catch (error) {
                            action.disabled = false;
                            line.append(document.createTextNode(error.message));
                        }
                    };
                    line.append(action, document.createTextNode([item.name_ar, item.sku].filter(Boolean).join(' · ')));
                    list.append(line);
                }
                next.disabled = data.length <= size;
            } catch (error) {
                list.textContent = error.message;
            } finally {
                previous.disabled = offset === 0;
                scope.disabled = false;
            }
        }
        scope.onchange = () => { offset = 0; load(); };
        previous.onclick = () => { offset -= size; load(); };
        next.onclick = () => { offset += size; load(); };
        dialog.showModal();
        load();
    };

    window.startBrandProduct = function (brandId) {
        if (document.getElementById('p_id')?.value || document.getElementById('p_name_ar')?.value) {
            if (!window.confirm('فتح نموذج منتج جديد سيستبدل التعديل الحالي. متابعة؟')) return;
        }
        window.switchTab('products', document.querySelector('.nav-btn[onclick*="products"]'));
        window.resetProductForm();
        document.getElementById('p_brand_id').value = brandId;
        document.getElementById('p_name_ar').focus();
    };
    window.ensureBannerCustomizationFields = ensureBannerCustomizationFields;
    window.ensureBrandCustomizationFields = ensureBrandCustomizationFields;
    window.populateBannerSectionSelect = populateBannerSectionSelect;
    window.populateBrandSectionsMultiSelect = populateBrandSectionsMultiSelect;
    window.getBannerGalleryList = getBannerGalleryList;
    window.renderBannerGalleryList = renderBannerGalleryList;
    window.addBannerGalleryImage = addBannerGalleryImage;
    window.toggleBannerMediaInputs = toggleBannerMediaInputs;
    window.resetBannerForm = resetBannerForm;
    window.editBanner = editBanner;
    window.editBannerById = editBannerById;
    window.buildBannerPayload = buildBannerPayload;
    window.saveBanner = saveBanner;
    window.toggleBannerActive = toggleBannerActive;
    window.deleteBanner = deleteBanner;
    window.loadBanners = loadBanners;
    window.resetBrandForm = resetBrandForm;
    window.editBrand = editBrand;
    window.editBrandById = editBrandById;
    window.buildBrandPayload = buildBrandPayload;
    window.saveBrand = saveBrand;
    window.deleteBrand = deleteBrand;
    window.loadBrands = loadBrands;

    (function initBannerAndBrandControls() {
        const initFields = () => {
            ensureBannerCustomizationFields();
            ensureBrandCustomizationFields();
            populateBannerSectionSelect(getAvailableSections());
            populateBrandSectionsMultiSelect(getAvailableSections());
        };
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', initFields);
        } else {
            initFields();
        }
    })();

    // config.js owns data loading. Only synchronize the dependent controls here.
    const previousRefresh = window.refreshTabData;
    window.refreshTabData = async function (tabName) {
        if (typeof previousRefresh === 'function') await previousRefresh(tabName);
        if (tabName === 'banners' || tabName === 'sections') {
            ensureBannerCustomizationFields();
            populateBannerSectionSelect(getAvailableSections());
        }
        if (tabName === 'brands' || tabName === 'sections') {
            ensureBrandCustomizationFields();
            populateBrandSectionsMultiSelect(getAvailableSections());
        }
    };
})();
