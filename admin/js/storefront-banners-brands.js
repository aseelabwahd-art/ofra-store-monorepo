// إدارة البانرات والبراندات - مفصول من storefront-layout.js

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
