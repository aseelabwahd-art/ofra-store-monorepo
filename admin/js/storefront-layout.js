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
    if (!Array.isArray(state.bannerGallery)) state.bannerGallery = [];
    state.bannerGallery.push(url);
    inp.value = '';
    renderBannerGalleryList();
}

function removeBannerGalleryImage(idx) {
    if (!Array.isArray(state.bannerGallery)) return;
    state.bannerGallery.splice(idx, 1);
    renderBannerGalleryList();
}

function renderBannerGalleryList() {
    const box = document.getElementById('b_gallery_list');
    if (!box) return;
    const imgs = Array.isArray(state.bannerGallery) ? state.bannerGallery : [];
    if (!imgs.length) {
        box.innerHTML = '<span style="font-size:12px;color:#666">لا توجد صور إضافية بعد.</span>';
        return;
    }
    box.innerHTML = imgs.map((u, i) => `
        <div style="position:relative;display:inline-flex;align-items:center;gap:4px;background:#fff;border:1px solid #ddd;border-radius:8px;padding:4px">
            ${safeUrl(u) ? `<img src="${safeUrl(u)}" style="width:52px;height:52px;object-fit:cover;border-radius:6px" />` : ''}
            <button type="button" onclick="removeBannerGalleryImage(${i})" style="border:none;background:#fdecea;color:#c62828;border-radius:6px;padding:2px 6px;cursor:pointer;font-weight:700">✕</button>
        </div>
    `).join('');
}

function populateBannerSectionSelect(selectedId = '') {
    const sel = document.getElementById('b_section_id');
    if (!sel) return;
    sel.innerHTML = '<option value="">-- عام / بدون قسم محدد --</option>' +
        (state.sections || []).map(s => `<option value="${escapeHtml(String(s.id))}" ${String(s.id) === String(selectedId) ? 'selected' : ''}>${escapeHtml(s.title_ar || s.section_type || s.id)}</option>`).join('');
}

async function loadBanners() {
    const rows = await sbFetch('banners?select=*&order=sort_order.asc.nullslast');
    state.banners = rows;
    populateBannerSectionSelect(document.getElementById('b_section_id')?.value || '');
    const secMap = new Map((state.sections || []).map(s => [String(s.id), s.title_ar || s.section_type || 'قسم']));
    const tb = document.getElementById('bannersTable');
    if (!tb) return;

    tb.innerHTML = rows.map(b => {
        const gallery = Array.isArray(b.gallery_images) ? b.gallery_images : [];
        const totalImgs = (b.desktop_image_url ? 1 : 0) + gallery.length;
        const secName = b.section_id ? (secMap.get(String(b.section_id)) || 'قسم مرتبط') : 'عام';
        return `
            <tr>
                <td><strong>${escapeHtml(b.title_ar || (b.media_type === 'video' ? 'بانر فيديو' : 'بانر'))}</strong></td>
                <td>${escapeHtml(secName)}</td>
                <td>${b.media_type === 'video' ? 'فيديو' : `${totalImgs} صورة`}</td>
                <td>${escapeHtml(b.slide_interval_sec || 5)} ث</td>
                <td>${b.is_active ? '<span class="badge">ظاهر</span>' : '<span class="badge" style="background:#eee;color:#555">مخفي</span>'}</td>
                <td class="row-actions">
                    <button class="btn btn-outline" onclick='editBanner(${JSON.stringify(b)})'>تعديل</button>
                    <button class="btn btn-outline" onclick="toggleBannerVisibility('${escapeHtml(String(b.id))}', ${!b.is_active})">${b.is_active ? 'إخفاء' : 'إظهار'}</button>
                    <button class="btn btn-danger" onclick="deleteBanner('${escapeHtml(String(b.id))}')">حذف</button>
                </td>
            </tr>
        `;
    }).join('');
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
    state.bannerGallery = Array.isArray(b.gallery_images) ? [...b.gallery_images] : [];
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
    state.bannerGallery = [];
    toggleBannerMediaInputs();
    renderBannerGalleryList();
}

async function saveBanner() {
    const id = (document.getElementById('b_id')?.value || '').trim();
    const media_type = document.getElementById('b_media_type')?.value || 'image';
    const desktop_image_url = (document.getElementById('b_desktop_image_url')?.value || '').trim() || null;
    const mobile_image_url = (document.getElementById('b_mobile_image_url')?.value || '').trim() || null;
    const video_url = (document.getElementById('b_video_url')?.value || '').trim() || null;
    const gallery_images = Array.isArray(state.bannerGallery) ? state.bannerGallery.filter(Boolean) : [];
    const section_id = (document.getElementById('b_section_id')?.value || '').trim() || null;

    if (media_type === 'video' && !video_url) return showToast('أدخل رابط الفيديو أو ارفع ملف فيديو');
    if (media_type === 'image' && !desktop_image_url && !mobile_image_url && !gallery_images.length) {
        return showToast('أدخل صورة للبانر أو أضف صوراً إضافية');
    }

    const payload = {
        title_ar: (document.getElementById('b_title_ar')?.value || '').trim() || null,
        section_id,
        slide_interval_sec: Math.max(1, Number(document.getElementById('b_slide_interval_sec')?.value || 5)),
        media_type,
        desktop_image_url,
        mobile_image_url,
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
    loadBanners();
}

async function toggleBannerVisibility(id, nextState) {
    const res = await fetch(`${SB_URL}/rest/v1/banners?id=eq.${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: sbHeaders({ 'Content-Type': 'application/json', Prefer: 'return=minimal' }),
        body: JSON.stringify({ is_active: Boolean(nextState) }),
    });
    if (!res.ok) return showToast('تعذر تغيير حالة البانر');
    showToast(nextState ? 'تم إظهار البانر في المتجر' : 'تم إخفاء البانر من المتجر');
    loadBanners();
}

async function deleteBanner(id) {
    const res = await fetch(`${SB_URL}/rest/v1/banners?id=eq.${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: sbHeaders(),
    });
    if (!res.ok) return showToast('تعذر حذف البانر');
    showToast('تم حذف البانر');
    loadBanners();
}

async function loadHomeSections() {
    const rows = await sbFetch('home_sections?select=*&order=sort_order.asc.nullslast');
    state.sections = rows;
    populateBannerSectionSelect(document.getElementById('b_section_id')?.value || '');
    refreshProductSectionMultiSelect();
    refreshBrandSectionMultiSelect();

    const tb = document.getElementById('sectionsTable');
    if (!tb) return;
    tb.innerHTML = rows.map(s => `
        <tr>
            <td><strong>${escapeHtml(s.title_ar || '')}</strong></td>
            <td>${escapeHtml(s.section_type || '')}</td>
            <td>${escapeHtml(s.sort_order ?? 1)}</td>
            <td>${s.is_active ? '<span class="badge">ظاهر</span>' : 'مخفي'}</td>
            <td class="row-actions">
                <button class="btn btn-outline" onclick='editHomeSection(${JSON.stringify(s)})'>تعديل</button>
                <button class="btn btn-danger" onclick="deleteHomeSection('${escapeHtml(String(s.id))}')">حذف</button>
            </td>
        </tr>
    `).join('');
}

function editHomeSection(s) {
    document.getElementById('hs_id').value = s.id || '';
    document.getElementById('hs_title_ar').value = s.title_ar || '';
    document.getElementById('hs_title_en').value = s.title_en || '';
    document.getElementById('hs_section_type').value = s.section_type || 'products';
    document.getElementById('hs_filter_rule').value = s.filter_rule || '';
    document.getElementById('hs_items_limit').value = s.items_limit ?? 12;
    document.getElementById('hs_bg_color').value = s.bg_color || '#FFFFFF';
    document.getElementById('hs_sort_order').value = s.sort_order ?? 1;
    document.getElementById('hs_is_active').value = String(s.is_active ?? true);
}

function resetHomeSectionForm() {
    ['hs_id', 'hs_title_ar', 'hs_title_en', 'hs_target_value'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
    });
    document.getElementById('hs_section_type').value = 'products';
    document.getElementById('hs_filter_rule').value = '';
    document.getElementById('hs_items_limit').value = 12;
    document.getElementById('hs_bg_color').value = '#FFFFFF';
    document.getElementById('hs_sort_order').value = 1;
    document.getElementById('hs_is_active').value = 'true';
}

async function saveHomeSection() {
    const id = (document.getElementById('hs_id')?.value || '').trim();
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
        headers: sbHeaders({ 'Content-Type': 'application/json', Prefer: 'return=minimal' }),
        body: JSON.stringify(payload),
    });
    if (!res.ok) return showToast(`تعذر حفظ القسم: ${await res.text()}`);
    showToast(id ? 'تم تحديث القسم' : 'تم إضافة القسم');
    resetHomeSectionForm();
    loadHomeSections();
}

async function deleteHomeSection(id) {
    const res = await fetch(`${SB_URL}/rest/v1/home_sections?id=eq.${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: sbHeaders(),
    });
    if (!res.ok) return showToast('تعذر حذف القسم');
    showToast('تم حذف القسم');
    loadHomeSections();
}

async function loadCategories() {
    const rows = await sbFetch('categories?select=*&order=sort_order.asc.nullslast');
    state.categories = rows;
    const byId = new Map(rows.map(c => [String(c.id), c]));

    const parentSel = document.getElementById('c_parent_id');
    const prodCatSel = document.getElementById('p_category_id');
    const editingCatId = document.getElementById('c_id')?.value || '';

    if (parentSel) {
        parentSel.innerHTML = '<option value="">-- فئة رئيسية (بدون أب) --</option>' +
            rows.filter(c => String(c.id) !== String(editingCatId))
                .map(c => `<option value="${escapeHtml(String(c.id))}">${escapeHtml(c.name_ar)}</option>`).join('');
    }
    if (prodCatSel) {
        const cur = prodCatSel.value;
        prodCatSel.innerHTML = '<option value="">-- اختر الفئة --</option>' +
            rows.map(c => `<option value="${escapeHtml(String(c.id))}">${escapeHtml(c.name_ar)}</option>`).join('');
        prodCatSel.value = cur;
    }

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
    tb.innerHTML = rows.map(c => {
        const info = getDepthAndPath(c);
        return `
            <tr>
                <td style="padding-right:${8 + info.depth * 18}px"><strong>${escapeHtml(c.name_ar)}</strong></td>
                <td><span class="badge">${escapeHtml(info.levelLabel)}</span> <span style="font-size:12px;color:#555">${escapeHtml(info.path)}</span></td>
                <td>${escapeHtml(c.sort_order ?? 1)}</td>
                <td>${c.is_active ? '<span class="badge">نشط</span>' : 'غير نشط'}</td>
                <td class="row-actions">
                    <button class="btn btn-outline" onclick='editCategory(${JSON.stringify(c)})'>تعديل</button>
                    <button class="btn btn-danger" onclick="deleteCategory('${escapeHtml(String(c.id))}')">حذف</button>
                </td>
            </tr>
        `;
    }).join('');
}

function editCategory(c) {
    document.getElementById('c_id').value = c.id || '';
    document.getElementById('c_name_ar').value = c.name_ar || '';
    document.getElementById('c_name_en').value = c.name_en || '';
    document.getElementById('c_slug').value = c.slug || '';
    loadCategories();
    setTimeout(() => {
        const pSel = document.getElementById('c_parent_id');
        if (pSel) pSel.value = c.parent_id ? String(c.parent_id) : '';
    }, 0);
    document.getElementById('c_icon_url').value = c.icon_url || '';
    document.getElementById('c_banner_url').value = c.banner_url || '';
    document.getElementById('c_sort_order').value = c.sort_order ?? 1;
    document.getElementById('c_is_featured').value = String(c.is_featured ?? false);
    document.getElementById('c_is_active').value = String(c.is_active ?? true);
}

function resetCategoryForm() {
    ['c_id', 'c_name_ar', 'c_name_en', 'c_slug', 'c_icon_url', 'c_banner_url'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
    });
    const pSel = document.getElementById('c_parent_id');
    if (pSel) pSel.value = '';
    document.getElementById('c_sort_order').value = 1;
    document.getElementById('c_is_featured').value = 'false';
    document.getElementById('c_is_active').value = 'true';
    loadCategories();
}

async function saveCategory() {
    const id = (document.getElementById('c_id')?.value || '').trim();
    const name_ar = (document.getElementById('c_name_ar')?.value || '').trim();
    const slug = (document.getElementById('c_slug')?.value || '').trim() || slugify(name_ar);
    const parent_id = (document.getElementById('c_parent_id')?.value || '').trim() || null;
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
        headers: sbHeaders({ 'Content-Type': 'application/json', Prefer: 'return=minimal' }),
        body: JSON.stringify(payload),
    });
    if (!res.ok) return showToast(`تعذر حفظ الفئة: ${await res.text()}`);
    showToast(id ? 'تم تحديث الفئة' : 'تم إضافة الفئة');
    resetCategoryForm();
}

async function deleteCategory(id) {
    const res = await fetch(`${SB_URL}/rest/v1/categories?id=eq.${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: sbHeaders(),
    });
    if (!res.ok) return showToast('تعذر حذف الفئة');
    showToast('تم حذف الفئة');
    loadCategories();
}

function refreshBrandSectionMultiSelect(selectedIds = []) {
    const sel = document.getElementById('br_home_sections');
    if (!sel) return;
    const setIds = new Set((selectedIds || []).map(String));
    sel.innerHTML = (state.sections || []).map(s =>
        `<option value="${escapeHtml(String(s.id))}" ${setIds.has(String(s.id)) ? 'selected' : ''}>${escapeHtml(s.title_ar || s.section_type || s.id)}</option>`
    ).join('');
}

async function loadBrands() {
    const rows = await sbFetch('brands?select=*&order=sort_order.asc.nullslast');
    state.brands = rows;
    refreshBrandSectionMultiSelect();

    const prodBrandSel = document.getElementById('p_brand_id');
    if (prodBrandSel) {
        const cur = prodBrandSel.value;
        prodBrandSel.innerHTML = '<option value="">-- اختر البراند --</option>' +
            rows.map(b => `<option value="${escapeHtml(String(b.id))}">${escapeHtml(b.name_ar)}</option>`).join('');
        prodBrandSel.value = cur;
    }
    const tb = document.getElementById('brandsTable');
    if (!tb) return;
    tb.innerHTML = rows.map(b => `
        <tr>
            <td>${safeUrl(b.logo_url) ? `<img src="${safeUrl(b.logo_url)}" class="prod-thumb" style="border-radius:50%" />` : '<div class="prod-empty-thumb">-</div>'}</td>
            <td><strong>${escapeHtml(b.name_ar)}</strong></td>
            <td>${escapeHtml(b.sort_order ?? 1)}</td>
            <td>${b.is_active ? '<span class="badge">نشط</span>' : 'غير نشط'}</td>
            <td class="row-actions">
                <button class="btn btn-outline" onclick='editBrand(${JSON.stringify(b)})'>تعديل</button>
                <button class="btn btn-danger" onclick="deleteBrand('${escapeHtml(String(b.id))}')">حذف</button>
            </td>
        </tr>
    `).join('');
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
    loadBrands();
}

async function deleteBrand(id) {
    const res = await fetch(`${SB_URL}/rest/v1/brands?id=eq.${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: sbHeaders(),
    });
    if (!res.ok) return showToast('تعذر حذف البراند');
    showToast('تم حذف البراند');
    loadBrands();
}