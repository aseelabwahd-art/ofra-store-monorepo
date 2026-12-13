function escapeHtml(val) {
    return String(val ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function slugify(text) {
    return String(text || '')
        .trim()
        .toLowerCase()
        .replace(/[^\w\u0600-\u06FF-]+/g, '-')
        .replace(/^-+|-+$/g, '') || `item-${Date.now()}`;
}

const SEC_DISPLAY_PREFS_KEY = 'ofra_section_display_prefs_v1';
const CAT_SECTION_PREFS_KEY = 'ofra_category_section_prefs_v1';

function readJsonStore(key, fallback = {}) {
    try {
        const raw = localStorage.getItem(key);
        const parsed = raw ? JSON.parse(raw) : fallback;
        return parsed && typeof parsed === 'object' ? parsed : fallback;
    } catch (_) {
        return fallback;
    }
}

function writeJsonStore(key, obj) {
    try {
        localStorage.setItem(key, JSON.stringify(obj || {}));
    } catch (_) { }
}

function getSectionDisplayPref(secId, fallbackMode = 'grid', fallbackSpeed = 28) {
    const map = readJsonStore(SEC_DISPLAY_PREFS_KEY, {});
    const item = secId ? map[String(secId)] : null;
    return {
        display_mode: item?.display_mode || fallbackMode || 'grid',
        marquee_speed: Math.max(5, Number(item?.marquee_speed || fallbackSpeed || 28)),
    };
}

function setSectionDisplayPref(secId, display_mode, marquee_speed) {
    if (!secId) return;
    const map = readJsonStore(SEC_DISPLAY_PREFS_KEY, {});
    map[String(secId)] = {
        display_mode: display_mode || 'grid',
        marquee_speed: Math.max(5, Number(marquee_speed || 28)),
    };
    writeJsonStore(SEC_DISPLAY_PREFS_KEY, map);
}

function getCategorySectionPref(catId, fallbackSecId = '') {
    const map = readJsonStore(CAT_SECTION_PREFS_KEY, {});
    if (catId && Object.prototype.hasOwnProperty.call(map, String(catId))) {
        return map[String(catId)] || '';
    }
    return fallbackSecId ? String(fallbackSecId) : '';
}

function setCategorySectionPref(catId, homeSectionId) {
    if (!catId) return;
    const map = readJsonStore(CAT_SECTION_PREFS_KEY, {});
    if (homeSectionId) {
        map[String(catId)] = String(homeSectionId);
    } else {
        delete map[String(catId)];
    }
    writeJsonStore(CAT_SECTION_PREFS_KEY, map);
}

function renameBrandSectionLabel() {
    const sel = document.getElementById('br_home_sections');
    if (!sel) return;
    const container = sel.closest('.form-group, .field, .col, div') || sel.parentElement;
    if (!container) return;
    const lbl = container.querySelector('label') || container.previousElementSibling;
    if (lbl && /بانر|الأقسام|البراندات/i.test(lbl.textContent || '')) {
        lbl.textContent = 'إضافة البراند إلى الأقسام في الواجهة الرئيسية:';
    }
}

function ensureSectionLayoutFields() {
    if (document.getElementById('hs_display_mode')) return;
    const typeEl = document.getElementById('hs_section_type');
    const limitEl = document.getElementById('hs_items_limit');
    const anchor = (limitEl && (limitEl.closest('.form-group, .field, .col, div') || limitEl.parentElement)) ||
        (typeEl && (typeEl.closest('.form-group, .field, .col, div') || typeEl.parentElement));

    const wrap = document.createElement('div');
    wrap.id = 'hs_layout_fields_wrap';
    wrap.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin:10px 0';
    wrap.innerHTML = `
        <div>
            <label for="hs_display_mode" style="display:block;font-size:12.5px;font-weight:700;margin-bottom:4px">طريقة عرض المنتجات في القسم</label>
            <select id="hs_display_mode" style="width:100%;padding:8px;border:1px solid #ccc;border-radius:8px;font-family:inherit" onchange="toggleSectionMarqueeSpeedField()">
                <option value="grid">صفوف وأعمدة (مع سهم عرض الكل)</option>
                <option value="horizontal">شريط أفقي بالسحب (مع سهم عرض الكل)</option>
                <option value="marquee_rtl">شريط متحرك من اليمين إلى اليسار</option>
            </select>
        </div>
        <div id="hs_marquee_speed_box" style="display:none">
            <label for="hs_marquee_speed" style="display:block;font-size:12.5px;font-weight:700;margin-bottom:4px">سرعة الشريط المتحرك (ثانية للدورة)</label>
            <input id="hs_marquee_speed" type="number" min="5" max="180" value="28" style="width:100%;padding:8px;border:1px solid #ccc;border-radius:8px;font-family:inherit" />
        </div>
    `;

    if (anchor && anchor.parentElement) {
        anchor.insertAdjacentElement('afterend', wrap);
    } else {
        const form = typeEl?.closest('form') || document.getElementById('sectionsTable')?.closest('section,div');
        if (form) form.prepend(wrap);
    }
}

function toggleSectionMarqueeSpeedField() {
    ensureSectionLayoutFields();
    const mode = document.getElementById('hs_display_mode')?.value || 'grid';
    const box = document.getElementById('hs_marquee_speed_box');
    if (box) box.style.display = mode === 'marquee_rtl' ? 'block' : 'none';
}

function ensureCategorySectionField() {
    if (document.getElementById('c_home_section_id')) return;
    const nameEl = document.getElementById('c_name_ar');
    const anchor = (nameEl && (nameEl.closest('.form-group, .field, .col, div') || nameEl.parentElement)) || null;

    const wrap = document.createElement('div');
    wrap.id = 'c_home_section_wrap';
    wrap.style.cssText = 'margin:10px 0';
    wrap.innerHTML = `
        <label for="c_home_section_id" style="display:block;font-size:12.5px;font-weight:700;margin-bottom:4px">إضافة الفئة إلى الأقسام في الواجهة الرئيسية:</label>
        <select id="c_home_section_id" style="width:100%;padding:8px;border:1px solid #ccc;border-radius:8px;font-family:inherit">
            <option value="">-- بدون ربط بقسم محدد --</option>
        </select>
    `;

    if (anchor && anchor.parentElement) {
        anchor.insertAdjacentElement('afterend', wrap);
    } else {
        const form = nameEl?.closest('form') || document.getElementById('categoriesTable')?.closest('section,div');
        if (form) form.prepend(wrap);
    }
}

function populateCategorySectionSelect(selectedId = '') {
    ensureCategorySectionField();
    const sel = document.getElementById('c_home_section_id');
    if (!sel) return;
    const sections = Array.isArray(window.state?.sections) ? window.state.sections : [];
    const currentVal = selectedId !== undefined && selectedId !== null && selectedId !== '' ? String(selectedId) : sel.value;
    sel.innerHTML = '<option value="">-- بدون ربط بقسم محدد --</option>' +
        sections.map(s => `<option value="${escapeHtml(String(s.id))}" ${String(s.id) === currentVal ? 'selected' : ''}>${escapeHtml(s.title_ar || s.title_en || s.section_type || s.id)}</option>`).join('');
}

function toggleBannerMediaInputs() {
    const type = document.getElementById('b_media_type')?.value || 'image';
    const isVideo = type === 'video';
    document.getElementById('b_video_wrap')?.classList.toggle('hidden', !isVideo);
    document.getElementById('b_img_desktop_wrap')?.classList.toggle('hidden', isVideo);
    document.getElementById('b_img_mobile_wrap')?.classList.toggle('hidden', isVideo);
}

function addBannerGalleryImage() {
    const inp = document.getElementById('b_new_gallery_img');
    const url = (inp?.value || '').trim();
    if (!url) return;
    window.state = window.state || {};
    if (!Array.isArray(window.state.bannerGallery)) window.state.bannerGallery = [];
    window.state.bannerGallery.push(url);
    inp.value = '';
    renderBannerGalleryList();
}

function removeBannerGalleryImage(idx) {
    if (!Array.isArray(window.state?.bannerGallery)) return;
    window.state.bannerGallery.splice(idx, 1);
    renderBannerGalleryList();
}

function renderBannerGalleryList() {
    const box = document.getElementById('b_gallery_list');
    if (!box) return;
    const imgs = Array.isArray(window.state?.bannerGallery) ? window.state.bannerGallery : [];
    if (!imgs.length) {
        box.innerHTML = '<span style="font-size:12px;color:#666">لا توجد صور إضافية بعد.</span>';
        return;
    }
    box.innerHTML = imgs.map((u, i) => {
        const safeSrc = typeof safeUrl === 'function' ? safeUrl(u) : u;
        return `
        <div style="position:relative;display:inline-flex;align-items:center;gap:4px;background:#fff;border:1px solid #ddd;border-radius:8px;padding:4px">
            ${safeSrc ? `<img src="${escapeHtml(safeSrc)}" style="width:52px;height:52px;object-fit:cover;border-radius:6px" />` : ''}
            <button type="button" onclick="removeBannerGalleryImage(${i})" style="border:none;background:#fdecea;color:#c62828;border-radius:6px;padding:2px 6px;cursor:pointer;font-weight:700">✕</button>
        </div>
    `;
    }).join('');
}

function populateBannerSectionSelect(selectedId = '') {
    const sel = document.getElementById('b_section_id');
    if (!sel) return;
    const sections = Array.isArray(window.state?.sections) ? window.state.sections : [];
    sel.innerHTML = '<option value="">-- عام / بدون قسم محدد --</option>' +
        sections.map(s => `<option value="${escapeHtml(String(s.id))}" ${String(s.id) === String(selectedId) ? 'selected' : ''}>${escapeHtml(s.title_ar || s.section_type || s.id)}</option>`).join('');
}

function getBannersTableTarget() {
    const direct =
        document.getElementById('bannersTable') ||
        document.getElementById('bannersTableBody') ||
        document.getElementById('bannersList');
    if (!direct) return null;
    if (direct.tagName === 'TBODY') return direct;
    if (direct.tagName === 'TABLE') {
        let tbody = direct.querySelector('tbody');
        if (!tbody) {
            tbody = document.createElement('tbody');
            direct.appendChild(tbody);
        }
        return tbody;
    }
    return direct;
}

async function loadBanners() {
    try {
        const rows = await sbFetch('banners?select=*&order=sort_order.asc.nullslast');
        window.state = window.state || {};
        window.state.banners = Array.isArray(rows) ? rows : [];
        populateBannerSectionSelect(document.getElementById('b_section_id')?.value || '');
        const secMap = new Map((window.state.sections || []).map(s => [String(s.id), s.title_ar || s.section_type || 'قسم']));

        const tb = getBannersTableTarget();
        if (!tb) return;

        if (!window.state.banners.length) {
            tb.innerHTML = '<tr><td colspan="6" style="text-align:center;padding:14px;color:#666">لا توجد بانرات محفوظة حالياً.</td></tr>';
            return;
        }

        tb.innerHTML = window.state.banners.map((b, idx) => {
            const gallery = Array.isArray(b.gallery_images) ? b.gallery_images : [];
            const hasMainImg = Boolean(b.desktop_image_url || b.mobile_image_url || b.image_url);
            const totalImgs = (hasMainImg ? 1 : 0) + gallery.length;
            const secName = b.section_id ? (secMap.get(String(b.section_id)) || 'قسم مرتبط') : 'عام';
            const isActive = b.is_active !== false && b.is_active !== 'false';

            return `
                <tr>
                    <td><strong>${escapeHtml(b.title_ar || b.title_en || (b.media_type === 'video' ? 'بانر فيديو' : 'بانر'))}</strong></td>
                    <td>${escapeHtml(secName)}</td>
                    <td>${b.media_type === 'video' ? 'فيديو' : `${totalImgs} صورة`}</td>
                    <td>${escapeHtml(b.slide_interval_sec || 5)} ث</td>
                    <td>${isActive ? '<span class="badge">ظاهر</span>' : '<span class="badge" style="background:#eee;color:#555">مخفي</span>'}</td>
                    <td class="row-actions">
                        <button type="button" class="btn btn-outline" onclick="editBannerByIndex(${idx})">تعديل</button>
                        <button type="button" class="btn btn-outline" onclick="toggleBannerVisibility('${escapeHtml(String(b.id))}', ${!isActive})">${isActive ? 'إخفاء' : 'إظهار'}</button>
                        <button type="button" class="btn btn-danger" onclick="deleteBanner('${escapeHtml(String(b.id))}')">حذف</button>
                    </td>
                </tr>
            `;
        }).join('');
    } catch (err) {
        console.error('loadBanners error:', err);
    }
}

function editBannerByIndex(idx) {
    const b = (window.state?.banners || [])[idx];
    if (b) editBanner(b);
}

function editBanner(b) {
    document.getElementById('b_id').value = b.id || '';
    document.getElementById('b_title_ar').value = b.title_ar || '';
    populateBannerSectionSelect(b.section_id || '');
    document.getElementById('b_slide_interval_sec').value = b.slide_interval_sec || 5;
    document.getElementById('b_media_type').value = b.media_type || 'image';
    toggleBannerMediaInputs();
    document.getElementById('b_desktop_image_url').value = b.desktop_image_url || '';
    document.getElementById('b_mobile_image_url').value = b.mobile_image_url || '';
    document.getElementById('b_video_url').value = b.video_url || '';
    document.getElementById('b_position').value = b.position || '';
    document.getElementById('b_target_type').value = b.target_type || '';
    document.getElementById('b_target_value').value = b.target_value || '';
    document.getElementById('b_sort_order').value = b.sort_order ?? 1;
    document.getElementById('b_is_active').value = String(b.is_active ?? true);
    window.state.bannerGallery = Array.isArray(b.gallery_images) ? [...b.gallery_images] : [];
    renderBannerGalleryList();
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function resetBannerForm() {
    ['b_id', 'b_title_ar', 'b_desktop_image_url', 'b_mobile_image_url', 'b_video_url', 'b_target_value', 'b_new_gallery_img'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
    });
    const secSel = document.getElementById('b_section_id');
    if (secSel) secSel.value = '';
    const posSel = document.getElementById('b_position');
    if (posSel) posSel.value = '';
    const targetTypeSel = document.getElementById('b_target_type');
    if (targetTypeSel) targetTypeSel.value = '';
    document.getElementById('b_slide_interval_sec').value = 5;
    document.getElementById('b_media_type').value = 'image';
    document.getElementById('b_sort_order').value = 1;
    document.getElementById('b_is_active').value = 'true';
    window.state.bannerGallery = [];
    toggleBannerMediaInputs();
    renderBannerGalleryList();
}

function sbHeaders(extra = {}) {
    const key = (typeof SB_KEY !== 'undefined' && SB_KEY) || (document.getElementById('sbKey')?.value || '').trim();
    return {
        apikey: key,
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
        ...extra,
    };
}

async function saveBanner() {
    const id = (document.getElementById('b_id')?.value || '').trim();
    const media_type = document.getElementById('b_media_type')?.value || 'image';
    const desktop_image_url = (document.getElementById('b_desktop_image_url')?.value || '').trim() || null;
    const mobile_image_url = (document.getElementById('b_mobile_image_url')?.value || '').trim() || null;
    const video_url = (document.getElementById('b_video_url')?.value || '').trim() || null;
    const gallery_images = Array.isArray(window.state?.bannerGallery) ? window.state.bannerGallery.filter(Boolean) : [];
    const section_id = (document.getElementById('b_section_id')?.value || '').trim() || null;

    if (media_type === 'video' && !video_url) return showToast('أدخل رابط الفيديو أو ارفع ملف فيديو');
    if (media_type === 'image' && !desktop_image_url && !mobile_image_url && !gallery_images.length) {
        return showToast('أدخل صورة للبانر أو أضف صوراً إضافية');
    }

    const fallbackImg =
        desktop_image_url ||
        (gallery_images && gallery_images[0]) ||
        video_url ||
        '';
    const final_mobile_image_url = mobile_image_url || fallbackImg;

    const payload = {
        title_ar: (document.getElementById('b_title_ar')?.value || '').trim() || null,
        section_id,
        slide_interval_sec: Math.max(1, Number(document.getElementById('b_slide_interval_sec')?.value || 5)),
        media_type,
        desktop_image_url,
        mobile_image_url: final_mobile_image_url,
        video_url,
        gallery_images,
        position: (document.getElementById('b_position')?.value || '').trim() || 'hero',
        target_type: (document.getElementById('b_target_type')?.value || '').trim() || null,
        target_value: (document.getElementById('b_target_value')?.value || '').trim() || null,
        sort_order: Number(document.getElementById('b_sort_order')?.value || 1),
        is_active: document.getElementById('b_is_active')?.value === 'true',
    };

    const url = id ? `${SB_URL}/rest/v1/banners?id=eq.${encodeURIComponent(id)}` : `${SB_URL}/rest/v1/banners`;
    const res = await fetch(url, {
        method: id ? 'PATCH' : 'POST',
        headers: sbHeaders({ 'Content-Type': 'application/json', Prefer: 'return=minimal' }),
        body: JSON.stringify(payload),
    });
    if (!res.ok) return showToast(`تعذر حفظ البانر: ${await res.text()}`);
    showToast(id ? 'تم تحديث البانر' : 'تم إضافة البانر');
    resetBannerForm();
    await loadBanners();
}

async function toggleBannerVisibility(id, nextState) {
    const res = await fetch(`${SB_URL}/rest/v1/banners?id=eq.${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: sbHeaders({ 'Content-Type': 'application/json', Prefer: 'return=minimal' }),
        body: JSON.stringify({ is_active: Boolean(nextState) }),
    });
    if (!res.ok) return showToast('تعذر تغيير حالة البانر');
    showToast(nextState ? 'تم إظهار البانر في المتجر' : 'تم إخفاء البانر من المتجر');
    await loadBanners();
}

async function deleteBanner(id) {
    const res = await fetch(`${SB_URL}/rest/v1/banners?id=eq.${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: sbHeaders(),
    });
    if (!res.ok) return showToast('تعذر حذف البانر');
    showToast('تم حذف البانر');
    await loadBanners();
}

async function loadHomeSections() {
    ensureSectionLayoutFields();
    try {
        const rows = await sbFetch('home_sections?select=*&order=sort_order.asc.nullslast');
        window.state = window.state || {};
        window.state.sections = (Array.isArray(rows) ? rows : []).map(sec => {
            const pref = getSectionDisplayPref(sec.id, sec.display_mode || 'grid', sec.marquee_speed || 28);
            return {
                ...sec,
                display_mode: sec.display_mode || pref.display_mode,
                marquee_speed: sec.marquee_speed || pref.marquee_speed,
            };
        });
        populateBannerSectionSelect(document.getElementById('b_section_id')?.value || '');
        populateCategorySectionSelect();
        if (typeof refreshProductSectionMultiSelect === 'function') refreshProductSectionMultiSelect();
        refreshBrandSectionMultiSelect();

        const modeLabels = {
            horizontal: 'شريط أفقي',
            marquee_rtl: 'شريط متحرك (يمين ← يسار)',
            grid: 'صفوف وأعمدة',
        };

        const tb = document.getElementById('sectionsTable');
        if (!tb) return;
        tb.innerHTML = window.state.sections.map(s => {
            const modeLabel = modeLabels[s.display_mode] || 'صفوف وأعمدة';
            const speedBadge = s.display_mode === 'marquee_rtl' ? ` (${escapeHtml(s.marquee_speed || 28)}ث)` : '';
            return `
                <tr>
                    <td><strong>${escapeHtml(s.title_ar || '')}</strong></td>
                    <td>${escapeHtml(s.section_type || '')} · <span style="font-size:12px;color:#555">${escapeHtml(modeLabel + speedBadge)}</span></td>
                    <td>${escapeHtml(s.sort_order ?? 1)}</td>
                    <td>${s.is_active ? '<span class="badge">ظاهر</span>' : 'مخفي'}</td>
                    <td class="row-actions">
                        <button type="button" class="btn btn-outline" onclick='editHomeSection(${JSON.stringify(s)})'>تعديل</button>
                        <button type="button" class="btn btn-danger" onclick="deleteHomeSection('${escapeHtml(String(s.id))}')">حذف</button>
                    </td>
                </tr>
            `;
        }).join('');
    } catch (err) {
        console.error('loadHomeSections error:', err);
    }
}

function editHomeSection(s) {
    ensureSectionLayoutFields();
    const pref = getSectionDisplayPref(s.id, s.display_mode || 'grid', s.marquee_speed || 28);
    document.getElementById('hs_id').value = s.id || '';
    document.getElementById('hs_title_ar').value = s.title_ar || '';
    document.getElementById('hs_title_en').value = s.title_en || '';
    document.getElementById('hs_section_type').value = s.section_type || 'products';
    document.getElementById('hs_filter_rule').value = s.filter_rule || '';
    document.getElementById('hs_items_limit').value = s.items_limit ?? 12;
    const modeEl = document.getElementById('hs_display_mode');
    if (modeEl) modeEl.value = s.display_mode || pref.display_mode || 'grid';
    const speedEl = document.getElementById('hs_marquee_speed');
    if (speedEl) speedEl.value = s.marquee_speed ?? pref.marquee_speed ?? 28;
    toggleSectionMarqueeSpeedField();
    document.getElementById('hs_bg_color').value = s.bg_color || '#FFFFFF';
    document.getElementById('hs_sort_order').value = s.sort_order ?? 1;
    document.getElementById('hs_is_active').value = String(s.is_active ?? true);
}

function resetHomeSectionForm() {
    ensureSectionLayoutFields();
    ['hs_id', 'hs_title_ar', 'hs_title_en', 'hs_target_value'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
    });
    document.getElementById('hs_section_type').value = 'products';
    document.getElementById('hs_filter_rule').value = '';
    document.getElementById('hs_items_limit').value = 12;
    const modeEl = document.getElementById('hs_display_mode');
    if (modeEl) modeEl.value = 'grid';
    const speedEl = document.getElementById('hs_marquee_speed');
    if (speedEl) speedEl.value = 28;
    toggleSectionMarqueeSpeedField();
    document.getElementById('hs_bg_color').value = '#FFFFFF';
    document.getElementById('hs_sort_order').value = 1;
    document.getElementById('hs_is_active').value = 'true';
}

async function saveHomeSection() {
    ensureSectionLayoutFields();
    const id = (document.getElementById('hs_id')?.value || '').trim();
    const display_mode = (document.getElementById('hs_display_mode')?.value || 'grid').trim();
    const marquee_speed = Math.max(5, Number(document.getElementById('hs_marquee_speed')?.value || 28));

    const payload = {
        title_ar: (document.getElementById('hs_title_ar')?.value || '').trim() || null,
        title_en: (document.getElementById('hs_title_en')?.value || '').trim() || null,
        section_type: (document.getElementById('hs_section_type')?.value || '').trim() || 'products',
        filter_rule: (document.getElementById('hs_filter_rule')?.value || '').trim() || null,
        items_limit: Number(document.getElementById('hs_items_limit')?.value || 12),
        bg_color: (document.getElementById('hs_bg_color')?.value || '').trim() || '#FFFFFF',
        sort_order: Number(document.getElementById('hs_sort_order')?.value || 1),
        is_active: document.getElementById('hs_is_active')?.value === 'true',
    };

    const url = id ? `${SB_URL}/rest/v1/home_sections?id=eq.${encodeURIComponent(id)}` : `${SB_URL}/rest/v1/home_sections`;
    const res = await fetch(url, {
        method: id ? 'PATCH' : 'POST',
        headers: sbHeaders({ 'Content-Type': 'application/json', Prefer: id ? 'return=minimal' : 'return=representation' }),
        body: JSON.stringify(payload),
    });
    if (!res.ok) return showToast(`تعذر حفظ القسم: ${await res.text()}`);

    let savedId = id;
    if (!savedId) {
        try {
            const created = await res.json();
            savedId = Array.isArray(created) ? created[0]?.id : created?.id;
        } catch (_) { }
    }
    if (savedId) {
        setSectionDisplayPref(savedId, display_mode, marquee_speed);
    }

    showToast(id ? 'تم تحديث القسم' : 'تم إضافة القسم');
    resetHomeSectionForm();
    await loadHomeSections();
}

async function deleteHomeSection(id) {
    const res = await fetch(`${SB_URL}/rest/v1/home_sections?id=eq.${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: sbHeaders(),
    });
    if (!res.ok) return showToast('تعذر حذف القسم');
    const map = readJsonStore(SEC_DISPLAY_PREFS_KEY, {});
    delete map[String(id)];
    writeJsonStore(SEC_DISPLAY_PREFS_KEY, map);
    showToast('تم حذف القسم');
    await loadHomeSections();
}

async function loadCategories() {
    ensureCategorySectionField();
    try {
        const rows = await sbFetch('categories?select=*&order=sort_order.asc.nullslast');
        window.state = window.state || {};
        window.state.categories = (Array.isArray(rows) ? rows : []).map(cat => ({
            ...cat,
            home_section_id: getCategorySectionPref(cat.id, cat.home_section_id || ''),
        }));
        const byId = new Map(window.state.categories.map(c => [String(c.id), c]));
        const secMap = new Map((window.state.sections || []).map(s => [String(s.id), s.title_ar || s.title_en || 'قسم']));

        const parentSel = document.getElementById('c_parent_id');
        const prodCatSel = document.getElementById('p_category_id');
        const editingCatId = document.getElementById('c_id')?.value || '';

        if (parentSel) {
            parentSel.innerHTML = '<option value="">-- فئة رئيسية (بدون أب) --</option>' +
                window.state.categories.filter(c => String(c.id) !== String(editingCatId))
                    .map(c => `<option value="${escapeHtml(String(c.id))}">${escapeHtml(c.name_ar)}</option>`).join('');
        }
        if (prodCatSel) {
            const cur = prodCatSel.value;
            prodCatSel.innerHTML = '<option value="">-- اختر الفئة --</option>' +
                window.state.categories.map(c => `<option value="${escapeHtml(String(c.id))}">${escapeHtml(c.name_ar)}</option>`).join('');
            prodCatSel.value = cur;
        }
        populateCategorySectionSelect();

        const getDepthAndPath = (cat) => {
            let depth = 0;
            const names = [cat.name_ar];
            let cur = cat;
            const guard = new Set([String(cat.id)]);
            while (cur && cur.parent_id && byId.has(String(cur.parent_id)) && !guard.has(String(cur.parent_id))) {
                guard.add(String(cur.parent_id));
                cur = byId.get(String(cur.parent_id));
                depth += 1;
                names.unshift(cur.name_ar);
            }
            const levelLabel = depth === 0 ? 'فئة رئيسية' : depth === 1 ? 'فئة فرعية' : 'فئة متفرعة';
            return { depth, levelLabel, path: names.join(' ← ') };
        };

        const tb = document.getElementById('categoriesTable');
        if (!tb) return;
        tb.innerHTML = window.state.categories.map(c => {
            const info = getDepthAndPath(c);
            const secName = c.home_section_id ? (secMap.get(String(c.home_section_id)) || '') : '';
            return `
                <tr>
                    <td style="padding-right:${8 + info.depth * 18}px"><strong>${escapeHtml(c.name_ar)}</strong>${secName ? `<div style="font-size:11px;color:#8a6d2b">قسم: ${escapeHtml(secName)}</div>` : ''}</td>
                    <td><span class="badge">${escapeHtml(info.levelLabel)}</span> <span style="font-size:12px;color:#555">${escapeHtml(info.path)}</span></td>
                    <td>${escapeHtml(c.sort_order ?? 1)}</td>
                    <td>${c.is_active ? '<span class="badge">نشط</span>' : 'غير نشط'}</td>
                    <td class="row-actions">
                        <button type="button" class="btn btn-outline" onclick='editCategory(${JSON.stringify(c)})'>تعديل</button>
                        <button type="button" class="btn btn-danger" onclick="deleteCategory('${escapeHtml(String(c.id))}')">حذف</button>
                    </td>
                </tr>
            `;
        }).join('');
    } catch (err) {
        console.error('loadCategories error:', err);
    }
}

function editCategory(c) {
    ensureCategorySectionField();
    const prefSecId = getCategorySectionPref(c.id, c.home_section_id || '');
    document.getElementById('c_id').value = c.id || '';
    document.getElementById('c_name_ar').value = c.name_ar || '';
    document.getElementById('c_name_en').value = c.name_en || '';
    document.getElementById('c_slug').value = c.slug || '';
    loadCategories().then(() => {
        const pSel = document.getElementById('c_parent_id');
        if (pSel) pSel.value = c.parent_id ? String(c.parent_id) : '';
        populateCategorySectionSelect(prefSecId);
    });
    document.getElementById('c_icon_url').value = c.icon_url || '';
    document.getElementById('c_banner_url').value = c.banner_url || '';
    document.getElementById('c_sort_order').value = c.sort_order ?? 1;
    document.getElementById('c_is_featured').value = String(c.is_featured ?? false);
    document.getElementById('c_is_active').value = String(c.is_active ?? true);
}

function resetCategoryForm() {
    ensureCategorySectionField();
    ['c_id', 'c_name_ar', 'c_name_en', 'c_slug', 'c_icon_url', 'c_banner_url'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
    });
    const pSel = document.getElementById('c_parent_id');
    if (pSel) pSel.value = '';
    const sSel = document.getElementById('c_home_section_id');
    if (sSel) sSel.value = '';
    document.getElementById('c_sort_order').value = 1;
    document.getElementById('c_is_featured').value = 'false';
    document.getElementById('c_is_active').value = 'true';
    loadCategories();
}

async function saveCategory() {
    ensureCategorySectionField();
    const id = (document.getElementById('c_id')?.value || '').trim();
    const name_ar = (document.getElementById('c_name_ar')?.value || '').trim();
    const slug = (document.getElementById('c_slug')?.value || '').trim() || slugify(name_ar);
    const parent_id = (document.getElementById('c_parent_id')?.value || '').trim() || null;
    const home_section_id = (document.getElementById('c_home_section_id')?.value || '').trim() || '';
    if (!name_ar || !slug) return showToast('أدخل اسم الفئة');

    const payload = {
        name_ar,
        name_en: (document.getElementById('c_name_en')?.value || '').trim() || null,
        slug,
        parent_id,
        icon_url: (document.getElementById('c_icon_url')?.value || '').trim() || null,
        banner_url: (document.getElementById('c_banner_url')?.value || '').trim() || null,
        sort_order: Number(document.getElementById('c_sort_order')?.value || 1),
        is_featured: document.getElementById('c_is_featured')?.value === 'true',
        is_active: document.getElementById('c_is_active')?.value === 'true',
    };
    const url = id ? `${SB_URL}/rest/v1/categories?id=eq.${encodeURIComponent(id)}` : `${SB_URL}/rest/v1/categories`;
    const res = await fetch(url, {
        method: id ? 'PATCH' : 'POST',
        headers: sbHeaders({ 'Content-Type': 'application/json', Prefer: id ? 'return=minimal' : 'return=representation' }),
        body: JSON.stringify(payload),
    });
    if (!res.ok) return showToast(`تعذر حفظ الفئة: ${await res.text()}`);

    let savedId = id;
    if (!savedId) {
        try {
            const created = await res.json();
            savedId = Array.isArray(created) ? created[0]?.id : created?.id;
        } catch (_) { }
    }
    if (savedId) {
        setCategorySectionPref(savedId, home_section_id);
    }

    showToast(id ? 'تم تحديث الفئة' : 'تم إضافة الفئة');
    resetCategoryForm();
}

async function deleteCategory(id) {
    const res = await fetch(`${SB_URL}/rest/v1/categories?id=eq.${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: sbHeaders(),
    });
    if (!res.ok) return showToast('تعذر حذف الفئة');
    const map = readJsonStore(CAT_SECTION_PREFS_KEY, {});
    delete map[String(id)];
    writeJsonStore(CAT_SECTION_PREFS_KEY, map);
    showToast('تم حذف الفئة');
    await loadCategories();
}

function refreshBrandSectionMultiSelect(selectedIds = []) {
    renameBrandSectionLabel();
    const sel = document.getElementById('br_home_sections');
    if (!sel) return;
    const setIds = new Set((selectedIds || []).map(String));
    sel.innerHTML = (window.state?.sections || []).map(s =>
        `<option value="${escapeHtml(String(s.id))}" ${setIds.has(String(s.id)) ? 'selected' : ''}>${escapeHtml(s.title_ar || s.section_type || s.id)}</option>`
    ).join('');
}

async function loadBrands() {
    renameBrandSectionLabel();
    try {
        const rows = await sbFetch('brands?select=*&order=sort_order.asc.nullslast');
        window.state = window.state || {};
        window.state.brands = Array.isArray(rows) ? rows : [];
        refreshBrandSectionMultiSelect();

        const prodBrandSel = document.getElementById('p_brand_id');
        if (prodBrandSel) {
            const cur = prodBrandSel.value;
            prodBrandSel.innerHTML = '<option value="">-- اختر البراند --</option>' +
                window.state.brands.map(b => `<option value="${escapeHtml(String(b.id))}">${escapeHtml(b.name_ar)}</option>`).join('');
            prodBrandSel.value = cur;
        }
        const tb = document.getElementById('brandsTable');
        if (!tb) return;
        tb.innerHTML = window.state.brands.map(b => {
            const safeLogo = typeof safeUrl === 'function' ? safeUrl(b.logo_url) : b.logo_url;
            return `
                <tr>
                    <td>${safeLogo ? `<img src="${escapeHtml(safeLogo)}" class="prod-thumb" style="border-radius:50%" />` : '<div class="prod-empty-thumb">-</div>'}</td>
                    <td><strong>${escapeHtml(b.name_ar)}</strong></td>
                    <td>${escapeHtml(b.sort_order ?? 1)}</td>
                    <td>${b.is_active ? '<span class="badge">نشط</span>' : 'غير نشط'}</td>
                    <td class="row-actions">
                        <button type="button" class="btn btn-outline" onclick='editBrand(${JSON.stringify(b)})'>تعديل</button>
                        <button type="button" class="btn btn-danger" onclick="deleteBrand('${escapeHtml(String(b.id))}')">حذف</button>
                    </td>
                </tr>
            `;
        }).join('');
    } catch (err) {
        console.error('loadBrands error:', err);
    }
}

function editBrand(b) {
    document.getElementById('br_id').value = b.id || '';
    document.getElementById('br_name_ar').value = b.name_ar || '';
    document.getElementById('br_name_en').value = b.name_en || '';
    document.getElementById('br_slug').value = b.slug || '';
    document.getElementById('br_logo_url').value = b.logo_url || '';
    document.getElementById('br_banner_url').value = b.banner_url || '';
    document.getElementById('br_sort_order').value = b.sort_order ?? 1;
    document.getElementById('br_is_featured').value = String(b.is_featured ?? false);
    document.getElementById('br_is_active').value = String(b.is_active ?? true);
    refreshBrandSectionMultiSelect(Array.isArray(b.home_section_ids) ? b.home_section_ids : []);
}

function resetBrandForm() {
    ['br_id', 'br_name_ar', 'br_name_en', 'br_slug', 'br_logo_url', 'br_banner_url'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
    });
    document.getElementById('br_sort_order').value = 1;
    document.getElementById('br_is_featured').value = 'false';
    document.getElementById('br_is_active').value = 'true';
    refreshBrandSectionMultiSelect([]);
}

async function saveBrand() {
    const id = (document.getElementById('br_id')?.value || '').trim();
    const name_ar = (document.getElementById('br_name_ar')?.value || '').trim();
    const slug = (document.getElementById('br_slug')?.value || '').trim() || slugify(name_ar);
    if (!name_ar || !slug) return showToast('أدخل اسم البراند');

    const secSel = document.getElementById('br_home_sections');
    const home_section_ids = secSel ? Array.from(secSel.selectedOptions).map(o => o.value) : [];

    const payload = {
        name_ar,
        name_en: (document.getElementById('br_name_en')?.value || '').trim() || null,
        slug,
        logo_url: (document.getElementById('br_logo_url')?.value || '').trim() || null,
        banner_url: (document.getElementById('br_banner_url')?.value || '').trim() || null,
        sort_order: Number(document.getElementById('br_sort_order')?.value || 1),
        is_featured: document.getElementById('br_is_featured')?.value === 'true',
        is_active: document.getElementById('br_is_active')?.value === 'true',
        home_section_ids,
    };
    const url = id ? `${SB_URL}/rest/v1/brands?id=eq.${encodeURIComponent(id)}` : `${SB_URL}/rest/v1/brands`;
    const res = await fetch(url, {
        method: id ? 'PATCH' : 'POST',
        headers: sbHeaders({ 'Content-Type': 'application/json', Prefer: 'return=minimal' }),
        body: JSON.stringify(payload),
    });
    if (!res.ok) return showToast(`تعذر حفظ البراند: ${await res.text()}`);
    showToast(id ? 'تم تحديث البراند' : 'تم إضافة البراند');
    resetBrandForm();
    await loadBrands();
}

async function deleteBrand(id) {
    const res = await fetch(`${SB_URL}/rest/v1/brands?id=eq.${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: sbHeaders(),
    });
    if (!res.ok) return showToast('تعذر حذف البراند');
    showToast('تم حذف البراند');
    await loadBrands();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        ensureSectionLayoutFields();
        ensureCategorySectionField();
        toggleSectionMarqueeSpeedField();
        renameBrandSectionLabel();
    });
} else {
    ensureSectionLayoutFields();
    ensureCategorySectionField();
    toggleSectionMarqueeSpeedField();
    renameBrandSectionLabel();
}