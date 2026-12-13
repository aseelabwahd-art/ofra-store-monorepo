let editingSectionId = null;

function sbHeaders(extra = {}) {
    const token = (typeof authSession !== 'undefined' && authSession && authSession.access_token) ? authSession.access_token : SB_KEY;
    return {
        apikey: SB_KEY,
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        ...extra,
    };
}

function getSectionDisplayPrefs() {
    try {
        const raw = localStorage.getItem('ofra_section_display_prefs_v1');
        return raw ? JSON.parse(raw) : {};
    } catch (_) {
        return {};
    }
}

function saveSectionDisplayPref(secId, displayMode, marqueeSpeed) {
    if (!secId) return;
    const prefs = getSectionDisplayPrefs();
    prefs[String(secId)] = {
        display_mode: displayMode || 'grid',
        marquee_speed: Math.max(5, Number(marqueeSpeed || 28)),
    };
    localStorage.setItem('ofra_section_display_prefs_v1', JSON.stringify(prefs));
}

function getCategorySectionPrefs() {
    try {
        const raw = localStorage.getItem('ofra_category_section_prefs_v1');
        return raw ? JSON.parse(raw) : {};
    } catch (_) {
        return {};
    }
}

function saveCategorySectionPref(catId, sectionId) {
    if (!catId) return;
    const prefs = getCategorySectionPrefs();
    prefs[String(catId)] = sectionId ? String(sectionId) : '';
    localStorage.setItem('ofra_category_section_prefs_v1', JSON.stringify(prefs));
}

async function sbFetch(path, options = {}) {
    const res = await fetch(`${SB_URL}/rest/v1/${path}`, {
        ...options,
        headers: sbHeaders(options.headers || {}),
    });
    if (!res.ok) {
        const err = await res.text();
        throw new Error(err || `HTTP ${res.status}`);
    }
    if (res.status === 204) return [];
    const text = await res.text();
    return text ? JSON.parse(text) : [];
}

function formatSectionModeLabel(mode, speed) {
    if (mode === 'marquee_rtl') return `متحرك أفقي (يمين لليسار • ${speed || 28}ث)`;
    if (mode === 'horizontal') return 'سحب أفقي يدوي';
    return 'شبكة عادية';
}

function formatLinkedItemsForSection(secId) {
    const cats = (cachedCategories || []).filter(c => {
        const prefs = getCategorySectionPrefs();
        const mapped = Object.prototype.hasOwnProperty.call(prefs, String(c.id))
            ? prefs[String(c.id)]
            : (c.home_section_id ? String(c.home_section_id) : '');
        return mapped === String(secId);
    });
    const brands = (cachedBrands || []).filter(b =>
        Array.isArray(b.home_section_ids) && b.home_section_ids.map(String).includes(String(secId))
    );
    const prods = (cachedProducts || []).filter(p =>
        Array.isArray(p.home_section_ids) && p.home_section_ids.map(String).includes(String(secId))
    );
    const parts = [];
    if (cats.length) parts.push(`فئات: ${cats.map(c => c.name_ar).join('، ')}`);
    if (brands.length) parts.push(`براندات: ${brands.map(b => b.name_ar).join('، ')}`);
    if (prods.length) parts.push(`منتجات: ${prods.length}`);
    return parts.join(' | ') || '—';
}

async function loadHomeSections() {
    const tbody = document.querySelector('#homeSectionsTable tbody');
    if (!tbody) return;
    const rows = await sbFetch('home_sections?select=*&order=sort_order.asc.nullslast');
    cachedSections = rows;
    const prefs = getSectionDisplayPrefs();
    tbody.innerHTML = rows.map(sec => {
        const p = prefs[String(sec.id)] || {};
        const dMode = sec.display_mode || p.display_mode || 'grid';
        const mSpeed = sec.marquee_speed || p.marquee_speed || 28;
        return `
      <tr>
        <td><strong>${escapeHtml(sec.title_ar)}</strong></td>
        <td>${escapeHtml(sec.section_type)}</td>
        <td>${escapeHtml(formatSectionModeLabel(dMode, mSpeed))}</td>
        <td>${escapeHtml(formatLinkedItemsForSection(sec.id))}</td>
        <td>${sec.sort_order ?? 0}</td>
        <td>${sec.is_active ? 'نشط' : 'مخفي'}</td>
        <td>
          <button type="button" class="btn btn-outline" onclick='editHomeSection(${JSON.stringify(sec).replace(/'/g, "&#39;")})'>تعديل</button>
          <button type="button" class="btn btn-danger" onclick="deleteHomeSection('${sec.id}')">حذف</button>
        </td>
      </tr>
    `;
    }).join('');
    refreshHomeSectionsDropdowns(rows);
}

function refreshHomeSectionsDropdowns(rows) {
    const bannerSec = document.getElementById('b_section_id');
    if (bannerSec) {
        const cur = bannerSec.value;
        bannerSec.innerHTML = '<option value="">-- بانر رئيسي أعلى المتجر --</option>' +
            rows.map(s => `<option value="${s.id}">${escapeHtml(s.title_ar)}</option>`).join('');
        bannerSec.value = cur;
    }

    const catSec = document.getElementById('cat_home_section_id');
    if (catSec) {
        const curCat = catSec.value;
        catSec.innerHTML = '<option value="">-- بدون ربط بقسم --</option>' +
            rows.map(s => `<option value="${s.id}">${escapeHtml(s.title_ar)}</option>`).join('');
        catSec.value = curCat;
    }

    const pBox = document.getElementById('p_home_sections_box');
    if (pBox) {
        const checked = new Set(Array.from(pBox.querySelectorAll('input:checked')).map(i => i.value));
        pBox.innerHTML = rows.map(s => `
      <label class="inline-check"><input type="checkbox" value="${s.id}" ${checked.has(String(s.id)) ? 'checked' : ''} /> ${escapeHtml(s.title_ar)}</label>
    `).join('');
    }

    const brBox = document.getElementById('br_home_sections_box');
    if (brBox) {
        const checked = new Set(Array.from(brBox.querySelectorAll('input:checked')).map(i => i.value));
        brBox.innerHTML = rows.map(s => `
      <label class="inline-check"><input type="checkbox" value="${s.id}" ${checked.has(String(s.id)) ? 'checked' : ''} /> ${escapeHtml(s.title_ar)}</label>
    `).join('');
    }
}

function editHomeSection(sec) {
    editingSectionId = sec.id;
    const prefs = getSectionDisplayPrefs()[String(sec.id)] || {};
    document.getElementById('hs_title_ar').value = sec.title_ar || '';
    document.getElementById('hs_title_en').value = sec.title_en || '';
    document.getElementById('hs_type').value = sec.section_type || 'products';
    document.getElementById('hs_display_mode').value = sec.display_mode || prefs.display_mode || 'grid';
    document.getElementById('hs_marquee_speed').value = sec.marquee_speed || prefs.marquee_speed || 28;
    document.getElementById('hs_rule').value = sec.filter_rule || '';
    document.getElementById('hs_limit').value = sec.items_limit ?? 12;
    document.getElementById('hs_sort').value = sec.sort_order ?? 0;
    document.getElementById('hs_bg').value = sec.bg_color || '#FFFFFF';
    document.getElementById('hs_text_color').value = sec.text_color || '#111111';
    document.getElementById('hs_font_family').value = sec.font_family || 'Cairo';
    document.getElementById('hs_active').checked = Boolean(sec.is_active);
}

function resetHomeSectionForm() {
    editingSectionId = null;
    document.getElementById('homeSectionForm')?.reset();
    document.getElementById('hs_display_mode').value = 'grid';
    document.getElementById('hs_marquee_speed').value = 28;
    document.getElementById('hs_bg').value = '#FFFFFF';
    document.getElementById('hs_text_color').value = '#111111';
    document.getElementById('hs_font_family').value = 'Cairo';
    document.getElementById('hs_active').checked = true;
}

async function saveHomeSection(e) {
    e.preventDefault();
    const displayMode = document.getElementById('hs_display_mode').value || 'grid';
    const marqueeSpeed = Math.max(5, Number(document.getElementById('hs_marquee_speed').value || 28));
    const payload = {
        title_ar: document.getElementById('hs_title_ar').value.trim(),
        title_en: document.getElementById('hs_title_en').value.trim() || null,
        section_type: document.getElementById('hs_type').value,
        display_mode: displayMode,
        marquee_speed: marqueeSpeed,
        filter_rule: document.getElementById('hs_rule').value.trim() || null,
        items_limit: Number(document.getElementById('hs_limit').value || 12),
        sort_order: Number(document.getElementById('hs_sort').value || 0),
        bg_color: document.getElementById('hs_bg').value || '#FFFFFF',
        text_color: document.getElementById('hs_text_color').value || '#111111',
        font_family: document.getElementById('hs_font_family').value || 'Cairo',
        is_active: document.getElementById('hs_active').checked,
    };

    let savedId = editingSectionId;
    if (editingSectionId) {
        await sbFetch(`home_sections?id=eq.${editingSectionId}`, {
            method: 'PATCH',
            body: JSON.stringify(payload),
        });
    } else {
        const created = await sbFetch('home_sections', {
            method: 'POST',
            headers: { Prefer: 'return=representation' },
            body: JSON.stringify(payload),
        });
        if (Array.isArray(created) && created[0]?.id) savedId = created[0].id;
    }
    saveSectionDisplayPref(savedId, displayMode, marqueeSpeed);
    resetHomeSectionForm();
    await loadHomeSections();
    alert('تم حفظ القسم بنجاح');
}

async function deleteHomeSection(id) {
    if (!confirm('حذف هذا القسم؟')) return;
    await sbFetch(`home_sections?id=eq.${id}`, { method: 'DELETE' });
    await loadHomeSections();
}

function getAllDescendantIds(rootId, rows) {
    const result = new Set([String(rootId)]);
    let added = true;
    while (added) {
        added = false;
        rows.forEach(r => {
            if (r.parent_id && result.has(String(r.parent_id)) && !result.has(String(r.id))) {
                result.add(String(r.id));
                added = true;
            }
        });
    }
    return result;
}

function buildCategoryPathLabel(cat, byId) {
    const names = [cat.name_ar || ''];
    const visited = new Set([String(cat.id)]);
    let cur = cat;
    while (cur && cur.parent_id && byId.has(String(cur.parent_id)) && !visited.has(String(cur.parent_id))) {
        visited.add(String(cur.parent_id));
        cur = byId.get(String(cur.parent_id));
        if (cur) names.unshift(cur.name_ar || '');
    }
    return names.join(' ← ');
}

function refreshCategoryDropdowns(rows) {
    const byId = new Map(rows.map(r => [String(r.id), r]));
    const opts = rows.map(c => ({
        id: c.id,
        label: buildCategoryPathLabel(c, byId),
    })).sort((a, b) => a.label.localeCompare(b.label, 'ar'));

    const prodCat = document.getElementById('p_category_id');
    if (prodCat) {
        const cur = prodCat.value;
        prodCat.innerHTML = '<option value="">-- بدون فئة --</option>' +
            opts.map(o => `<option value="${o.id}">${escapeHtml(o.label)}</option>`).join('');
        prodCat.value = cur;
    }

    const parentSel = document.getElementById('cat_parent_id');
    if (parentSel) {
        const curParent = parentSel.value;
        const excluded = editingCategoryId ? getAllDescendantIds(editingCategoryId, rows) : new Set();
        parentSel.innerHTML = '<option value="">-- فئة رئيسية (بدون أب) --</option>' +
            opts.filter(o => !excluded.has(String(o.id))).map(o => `<option value="${o.id}">${escapeHtml(o.label)}</option>`).join('');
        parentSel.value = excluded.has(String(curParent)) ? '' : curParent;
    }
}

async function loadCategories() {
    const tbody = document.querySelector('#categoriesTable tbody');
    if (!tbody) return;
    const rows = await sbFetch('categories?select=*&order=sort_order.asc.nullslast');
    cachedCategories = rows;
    const byId = new Map(rows.map(r => [String(r.id), r]));
    const secById = new Map((cachedSections || []).map(s => [String(s.id), s.title_ar]));
    const catSecPrefs = getCategorySectionPrefs();

    tbody.innerHTML = rows.map(c => {
        const parentName = c.parent_id ? (byId.get(String(c.parent_id))?.name_ar || 'فئة رئيسية') : 'رئيسية';
        const secId = Object.prototype.hasOwnProperty.call(catSecPrefs, String(c.id))
            ? catSecPrefs[String(c.id)]
            : (c.home_section_id ? String(c.home_section_id) : '');
        const secName = secId ? (secById.get(String(secId)) || 'قسم مرتبط') : '—';
        return `
      <tr>
        <td>${c.icon_url ? `<img src="${escapeHtml(c.icon_url)}" class="thumb-sm" />` : '—'}</td>
        <td><strong>${escapeHtml(buildCategoryPathLabel(c, byId))}</strong></td>
        <td>${escapeHtml(parentName)}</td>
        <td>${escapeHtml(secName)}</td>
        <td>${c.sort_order ?? 0}</td>
        <td>
          <button type="button" class="btn btn-outline" onclick='editCategory(${JSON.stringify(c).replace(/'/g, "&#39;")})'>تعديل</button>
          <button type="button" class="btn btn-danger" onclick="deleteCategory('${c.id}')">حذف</button>
        </td>
      </tr>
    `;
    }).join('');
    refreshCategoryDropdowns(rows);
}

function editCategory(cat) {
    editingCategoryId = cat.id;
    const catSecPrefs = getCategorySectionPrefs();
    document.getElementById('cat_name_ar').value = cat.name_ar || '';
    document.getElementById('cat_name_en').value = cat.name_en || '';
    document.getElementById('cat_icon_url').value = cat.icon_url || '';
    document.getElementById('cat_sort').value = cat.sort_order ?? 0;
    refreshCategoryDropdowns(cachedCategories || []);
    const pSel = document.getElementById('cat_parent_id');
    if (pSel) pSel.value = cat.parent_id || '';
    const sSel = document.getElementById('cat_home_section_id');
    if (sSel) {
        sSel.value = Object.prototype.hasOwnProperty.call(catSecPrefs, String(cat.id))
            ? catSecPrefs[String(cat.id)]
            : (cat.home_section_id || '');
    }
}

function resetCategoryForm() {
    editingCategoryId = null;
    document.getElementById('categoryForm')?.reset();
    refreshCategoryDropdowns(cachedCategories || []);
    const pSel = document.getElementById('cat_parent_id');
    if (pSel) pSel.value = '';
    const sSel = document.getElementById('cat_home_section_id');
    if (sSel) sSel.value = '';
}

async function saveCategory(e) {
    e.preventDefault();
    const selectedParent = document.getElementById('cat_parent_id')?.value || null;
    const selectedSection = document.getElementById('cat_home_section_id')?.value || '';
    const payload = {
        name_ar: document.getElementById('cat_name_ar').value.trim(),
        name_en: document.getElementById('cat_name_en').value.trim() || null,
        icon_url: document.getElementById('cat_icon_url').value.trim() || null,
        parent_id: selectedParent,
        home_section_id: selectedSection || null,
        sort_order: Number(document.getElementById('cat_sort').value || 0),
        is_active: true,
    };
    let savedCatId = editingCategoryId;
    if (editingCategoryId) {
        await sbFetch(`categories?id=eq.${editingCategoryId}`, { method: 'PATCH', body: JSON.stringify(payload) });
    } else {
        const created = await sbFetch('categories', {
            method: 'POST',
            headers: { Prefer: 'return=representation' },
            body: JSON.stringify(payload),
        });
        if (Array.isArray(created) && created[0]?.id) savedCatId = created[0].id;
    }
    saveCategorySectionPref(savedCatId, selectedSection);
    resetCategoryForm();
    await loadCategories();
    await loadHomeSections();
    alert('تم حفظ الفئة بنجاح');
}

async function deleteCategory(id) {
    if (!confirm('حذف هذه الفئة؟')) return;
    await sbFetch(`categories?id=eq.${id}`, { method: 'DELETE' });
    await loadCategories();
    await loadHomeSections();
}
