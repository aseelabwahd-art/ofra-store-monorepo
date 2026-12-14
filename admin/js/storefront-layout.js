let editingSectionId = null;
let editingCategoryId = null;
let cachedSections = [];
let cachedCategories = [];
let cachedBrands = [];
let cachedProducts = [];
let expandedParentCategoryId = null;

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

function ensureSectionCustomizationFields() {
    const secTab = document.getElementById('tab-sections');
    if (!secTab) return;
    const grid = secTab.querySelector('.grid-3');
    if (!grid) return;

    const specs = [
        {
            id: 'hs_display_mode',
            label: 'طريقة عرض العناصر (شبكة / سحب أفقي / تمرير تلقائي)',
            type: 'select',
            options: [
                { v: 'grid', t: 'شبكة عادية (Grid)' },
                { v: 'horizontal', t: 'سحب أفقي يدوي (Horizontal)' },
                { v: 'marquee_rtl', t: 'متحرك أفقي من اليمين لليسار (Marquee)' },
            ],
            def: 'grid',
        },
        {
            id: 'hs_marquee_speed',
            label: 'سرعة التمرير التلقائي (بالثواني)',
            type: 'number',
            def: '28',
        },
        {
            id: 'hs_text_color',
            label: 'لون نص عنوان القسم',
            type: 'text',
            def: '#111111',
        },
        {
            id: 'hs_font_family',
            label: 'خط عنوان القسم',
            type: 'text',
            def: 'Cairo',
        },
    ];

    specs.forEach(sp => {
        if (document.getElementById(sp.id)) return;
        const wrap = document.createElement('div');
        const lbl = document.createElement('label');
        lbl.textContent = sp.label;
        let inp;
        if (sp.type === 'select') {
            inp = document.createElement('select');
            sp.options.forEach(o => {
                const opt = document.createElement('option');
                opt.value = o.v;
                opt.textContent = o.t;
                inp.appendChild(opt);
            });
            inp.value = sp.def;
        } else {
            inp = document.createElement('input');
            inp.type = sp.type;
            inp.value = sp.def;
        }
        inp.id = sp.id;
        wrap.appendChild(lbl);
        wrap.appendChild(inp);
        grid.appendChild(wrap);
    });
}

function ensureCategoryCustomizationFields() {
    const catTab = document.getElementById('tab-categories');
    if (!catTab) return;
    const grid = catTab.querySelector('.grid-3');
    if (!grid) return;

    if (!document.getElementById('cat_home_section_id')) {
        const wrap = document.createElement('div');
        const lbl = document.createElement('label');
        lbl.textContent = 'ربط الفئة بقسم الواجهة الرئيسية';
        const sel = document.createElement('select');
        sel.id = 'cat_home_section_id';
        sel.innerHTML = '<option value="">-- بدون ربط بقسم --</option>';
        wrap.appendChild(lbl);
        wrap.appendChild(sel);
        grid.appendChild(wrap);
    }

    if (!document.getElementById('c_text_color')) {
        const wrap = document.createElement('div');
        const lbl = document.createElement('label');
        lbl.textContent = 'لون نص عنوان الفئة';
        const inp = document.createElement('input');
        inp.id = 'c_text_color';
        inp.type = 'text';
        inp.value = '#111111';
        wrap.appendChild(lbl);
        wrap.appendChild(inp);
        grid.appendChild(wrap);
    }

    if (!document.getElementById('c_font_family')) {
        const wrap = document.createElement('div');
        const lbl = document.createElement('label');
        lbl.textContent = 'خط عنوان الفئة';
        const inp = document.createElement('input');
        inp.id = 'c_font_family';
        inp.type = 'text';
        inp.value = 'Cairo';
        wrap.appendChild(lbl);
        wrap.appendChild(inp);
        grid.appendChild(wrap);
    }
}

function formatSectionModeLabel(mode, speed) {
    if (mode === 'marquee_rtl') return `متحرك أفقي (يمين لليسار • ${speed || 28}ث)`;
    if (mode === 'horizontal') return 'سحب أفقي يدوي';
    return 'شبكة عادية';
}

function formatLinkedItemsForSection(secId) {
    const prefs = getCategorySectionPrefs();
    const cats = (cachedCategories || []).filter(c => {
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

function getSectionsTableBody() {
    return document.querySelector('#sectionsTable tbody')
        || document.getElementById('sectionsTable')
        || document.querySelector('#homeSectionsTable tbody');
}

function getCategoriesTableBody() {
    return document.querySelector('#categoriesTable tbody')
        || document.getElementById('categoriesTable');
}

async function loadHomeSections() {
    ensureSectionCustomizationFields();
    const tbody = getSectionsTableBody();
    const rows = await sbFetch('home_sections?select=*&order=sort_order.asc.nullslast');
    cachedSections = Array.isArray(rows) ? rows : [];
    window.state = window.state || {};
    window.state.sections = cachedSections;

    if (tbody) {
        const prefs = getSectionDisplayPrefs();
        tbody.innerHTML = cachedSections.map(sec => {
            const p = prefs[String(sec.id)] || {};
            const dMode = sec.display_mode || p.display_mode || 'grid';
            const mSpeed = sec.marquee_speed || p.marquee_speed || 28;
            const linkedInfo = formatLinkedItemsForSection(sec.id);
            return `
              <tr>
                <td>
                  <strong>${escapeHtml(sec.title_ar)}</strong>
                  ${linkedInfo !== '—' ? `<div style="font-size:11.5px;color:#666;margin-top:2px">${escapeHtml(linkedInfo)}</div>` : ''}
                </td>
                <td>${escapeHtml(sec.section_type)} (${escapeHtml(formatSectionModeLabel(dMode, mSpeed))})</td>
                <td>${sec.sort_order ?? 0}</td>
                <td>${sec.is_active ? 'ظاهر' : 'مخفي'}</td>
                <td class="row-actions">
                  <button type="button" class="btn btn-outline" onclick='editHomeSection(${JSON.stringify(sec).replace(/'/g, "&#39;")})'>تعديل</button>
                  <button type="button" class="btn btn-danger" onclick="deleteHomeSection('${escapeHtml(String(sec.id))}')">حذف</button>
                </td>
              </tr>
            `;
        }).join('');
    }
    refreshHomeSectionsDropdowns(cachedSections);
}

function refreshHomeSectionsDropdowns(rows) {
    const bannerSec = document.getElementById('b_section_id');
    if (bannerSec) {
        const cur = bannerSec.value;
        bannerSec.innerHTML = '<option value="">-- عام / بدون قسم محدد --</option>' +
            rows.map(s => `<option value="${escapeHtml(String(s.id))}">${escapeHtml(s.title_ar)}</option>`).join('');
        bannerSec.value = cur;
    }

    const catSec = document.getElementById('cat_home_section_id');
    if (catSec) {
        const curCat = catSec.value;
        catSec.innerHTML = '<option value="">-- بدون ربط بقسم --</option>' +
            rows.map(s => `<option value="${escapeHtml(String(s.id))}">${escapeHtml(s.title_ar)}</option>`).join('');
        catSec.value = curCat;
    }

    const pMulti = document.getElementById('p_home_sections');
    if (pMulti && pMulti.tagName === 'SELECT') {
        const selectedSet = new Set(Array.from(pMulti.selectedOptions || []).map(o => o.value));
        pMulti.innerHTML = rows.map(s => `<option value="${escapeHtml(String(s.id))}" ${selectedSet.has(String(s.id)) ? 'selected' : ''}>${escapeHtml(s.title_ar)}</option>`).join('');
    }

    const brMulti = document.getElementById('br_home_sections');
    if (brMulti && brMulti.tagName === 'SELECT') {
        const selectedSet = new Set(Array.from(brMulti.selectedOptions || []).map(o => o.value));
        brMulti.innerHTML = rows.map(s => `<option value="${escapeHtml(String(s.id))}" ${selectedSet.has(String(s.id)) ? 'selected' : ''}>${escapeHtml(s.title_ar)}</option>`).join('');
    }

    const pBox = document.getElementById('p_home_sections_box');
    if (pBox) {
        const checked = new Set(Array.from(pBox.querySelectorAll('input:checked')).map(i => i.value));
        pBox.innerHTML = rows.map(s => `
          <label class="inline-check"><input type="checkbox" value="${escapeHtml(String(s.id))}" ${checked.has(String(s.id)) ? 'checked' : ''} /> ${escapeHtml(s.title_ar)}</label>
        `).join('');
    }

    const brBox = document.getElementById('br_home_sections_box');
    if (brBox) {
        const checked = new Set(Array.from(brBox.querySelectorAll('input:checked')).map(i => i.value));
        brBox.innerHTML = rows.map(s => `
          <label class="inline-check"><input type="checkbox" value="${escapeHtml(String(s.id))}" ${checked.has(String(s.id)) ? 'checked' : ''} /> ${escapeHtml(s.title_ar)}</label>
        `).join('');
    }
}

function editHomeSection(sec) {
    ensureSectionCustomizationFields();
    editingSectionId = sec.id;
    const prefs = getSectionDisplayPrefs()[String(sec.id)] || {};
    if (document.getElementById('hs_id')) document.getElementById('hs_id').value = sec.id || '';
    if (document.getElementById('hs_title_ar')) document.getElementById('hs_title_ar').value = sec.title_ar || '';
    if (document.getElementById('hs_title_en')) document.getElementById('hs_title_en').value = sec.title_en || '';
    const typeEl = document.getElementById('hs_section_type') || document.getElementById('hs_type');
    if (typeEl) typeEl.value = sec.section_type || 'products';
    if (document.getElementById('hs_display_mode')) document.getElementById('hs_display_mode').value = sec.display_mode || prefs.display_mode || 'grid';
    if (document.getElementById('hs_marquee_speed')) document.getElementById('hs_marquee_speed').value = sec.marquee_speed || prefs.marquee_speed || 28;
    const ruleEl = document.getElementById('hs_filter_rule') || document.getElementById('hs_rule');
    if (ruleEl) ruleEl.value = sec.filter_rule || '';
    const limEl = document.getElementById('hs_items_limit') || document.getElementById('hs_limit');
    if (limEl) limEl.value = sec.items_limit ?? 12;
    const sortEl = document.getElementById('hs_sort_order') || document.getElementById('hs_sort');
    if (sortEl) sortEl.value = sec.sort_order ?? 1;
    const bgEl = document.getElementById('hs_bg_color') || document.getElementById('hs_bg');
    if (bgEl) bgEl.value = sec.bg_color || '#FFFFFF';
    if (document.getElementById('hs_text_color')) document.getElementById('hs_text_color').value = sec.text_color || '#111111';
    if (document.getElementById('hs_font_family')) document.getElementById('hs_font_family').value = sec.font_family || 'Cairo';
    const actEl = document.getElementById('hs_is_active') || document.getElementById('hs_active');
    if (actEl) {
        if (actEl.tagName === 'SELECT') actEl.value = String(Boolean(sec.is_active));
        else actEl.checked = Boolean(sec.is_active);
    }
}

function resetHomeSectionForm() {
    ensureSectionCustomizationFields();
    editingSectionId = null;
    if (document.getElementById('hs_id')) document.getElementById('hs_id').value = '';
    if (document.getElementById('hs_title_ar')) document.getElementById('hs_title_ar').value = '';
    if (document.getElementById('hs_title_en')) document.getElementById('hs_title_en').value = '';
    if (document.getElementById('hs_display_mode')) document.getElementById('hs_display_mode').value = 'grid';
    if (document.getElementById('hs_marquee_speed')) document.getElementById('hs_marquee_speed').value = 28;
    if (document.getElementById('hs_text_color')) document.getElementById('hs_text_color').value = '#111111';
    if (document.getElementById('hs_font_family')) document.getElementById('hs_font_family').value = 'Cairo';
    const limEl = document.getElementById('hs_items_limit') || document.getElementById('hs_limit');
    if (limEl) limEl.value = 12;
    const sortEl = document.getElementById('hs_sort_order') || document.getElementById('hs_sort');
    if (sortEl) sortEl.value = 1;
    const actEl = document.getElementById('hs_is_active') || document.getElementById('hs_active');
    if (actEl) {
        if (actEl.tagName === 'SELECT') actEl.value = 'true';
        else actEl.checked = true;
    }
}

async function saveHomeSection(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    ensureSectionCustomizationFields();
    const secIdInput = (document.getElementById('hs_id')?.value || '').trim();
    const targetId = editingSectionId || secIdInput || null;
    const typeEl = document.getElementById('hs_section_type') || document.getElementById('hs_type');
    const ruleEl = document.getElementById('hs_filter_rule') || document.getElementById('hs_rule');
    const limEl = document.getElementById('hs_items_limit') || document.getElementById('hs_limit');
    const sortEl = document.getElementById('hs_sort_order') || document.getElementById('hs_sort');
    const bgEl = document.getElementById('hs_bg_color') || document.getElementById('hs_bg');
    const actEl = document.getElementById('hs_is_active') || document.getElementById('hs_active');

    const displayMode = document.getElementById('hs_display_mode')?.value || 'grid';
    const marqueeSpeed = Math.max(5, Number(document.getElementById('hs_marquee_speed')?.value || 28));
    const isActive = actEl ? (actEl.tagName === 'SELECT' ? actEl.value === 'true' : Boolean(actEl.checked)) : true;

    const payload = {
        title_ar: (document.getElementById('hs_title_ar')?.value || '').trim(),
        title_en: (document.getElementById('hs_title_en')?.value || '').trim() || null,
        section_type: typeEl?.value || 'products',
        display_mode: displayMode,
        marquee_speed: marqueeSpeed,
        filter_rule: (ruleEl?.value || '').trim() || null,
        items_limit: Number(limEl?.value || 12),
        sort_order: Number(sortEl?.value || 1),
        bg_color: (bgEl?.value || '').trim() || '#FFFFFF',
        text_color: (document.getElementById('hs_text_color')?.value || '').trim() || '#111111',
        font_family: (document.getElementById('hs_font_family')?.value || '').trim() || 'Cairo',
        is_active: isActive,
        updated_at: new Date().toISOString(),
    };

    let savedId = targetId;
    if (targetId) {
        await sbFetch(`home_sections?id=eq.${encodeURIComponent(String(targetId))}`, {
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
    if (typeof showToast === 'function') showToast('تم حفظ القسم بنجاح');
}

async function deleteHomeSection(id) {
    if (!confirm('حذف هذا القسم؟')) return;
    await sbFetch(`home_sections?id=eq.${encodeURIComponent(String(id))}`, { method: 'DELETE' });
    await loadHomeSections();
    if (typeof showToast === 'function') showToast('تم حذف القسم');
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

function openSubcategoriesModal(parentId) {
    expandedParentCategoryId = String(parentId);
    const byId = new Map(cachedCategories.map(r => [String(r.id), r]));
    const parentCat = byId.get(expandedParentCategoryId);
    const directSubs = cachedCategories.filter(c => String(c.parent_id || '') === expandedParentCategoryId);

    let modal = document.getElementById('subcategoriesModal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'subcategoriesModal';
        modal.className = 'admin-modal-backdrop';
        modal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;z-index:9999;padding:16px;';
        document.body.appendChild(modal);
    }

    const rowsHtml = directSubs.length
        ? directSubs.map(s => {
            const nestedCount = cachedCategories.filter(x => String(x.parent_id || '') === String(s.id)).length;
            return `
              <tr>
                <td><strong>${escapeHtml(s.name_ar)}</strong>${nestedCount ? ` <span style="font-size:11.5px;color:#666">(${nestedCount} متفرع)</span>` : ''}</td>
                <td>${s.sort_order ?? 1}</td>
                <td>${s.is_active !== false ? 'نشط' : 'غير نشط'}</td>
                <td class="row-actions">
                  ${nestedCount ? `<button type="button" class="btn btn-outline" onclick="openSubcategoriesModal('${escapeHtml(String(s.id))}')">المتفرعة</button>` : ''}
                  <button type="button" class="btn btn-outline" onclick='closeSubcategoriesModal();editCategory(${JSON.stringify(s).replace(/'/g, "&#39;")})'>تعديل</button>
                  <button type="button" class="btn btn-danger" onclick="deleteCategory('${escapeHtml(String(s.id))}')">حذف</button>
                </td>
              </tr>
            `;
        }).join('')
        : '<tr><td colspan="4" style="text-align:center">لا توجد فئات فرعية مرتبطة بهذا القسم</td></tr>';

    modal.innerHTML = `
      <div style="background:#fff;border-radius:14px;max-width:720px;width:100%;padding:18px;max-height:85vh;overflow:auto;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <h3 style="margin:0">الأقسام الفرعية التابعة لـ: ${escapeHtml(parentCat ? buildCategoryPathLabel(parentCat, byId) : '')}</h3>
          <button type="button" class="btn btn-outline" onclick="closeSubcategoriesModal()">إغلاق ✕</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>القسم الفرعي</th><th>الترتيب</th><th>الحالة</th><th>إجراءات</th></tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
      </div>
    `;
    modal.classList.remove('hidden');
    modal.style.display = 'flex';
}

function closeSubcategoriesModal() {
    const modal = document.getElementById('subcategoriesModal');
    if (modal) {
        modal.classList.add('hidden');
        modal.style.display = 'none';
    }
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
        prodCat.innerHTML = '<option value="">-- اختر الفئة --</option>' +
            opts.map(o => `<option value="${escapeHtml(String(o.id))}">${escapeHtml(o.label)}</option>`).join('');
        prodCat.value = cur;
    }

    const parentSel = document.getElementById('c_parent_id') || document.getElementById('cat_parent_id');
    if (parentSel) {
        const curParent = parentSel.value;
        const excluded = editingCategoryId ? getAllDescendantIds(editingCategoryId, rows) : new Set();
        parentSel.innerHTML = '<option value="">-- فئة رئيسية (بدون أب) --</option>' +
            opts.filter(o => !excluded.has(String(o.id))).map(o => `<option value="${escapeHtml(String(o.id))}">${escapeHtml(o.label)}</option>`).join('');
        parentSel.value = excluded.has(String(curParent)) ? '' : curParent;
    }
}

async function loadCategories() {
    ensureCategoryCustomizationFields();
    const tbody = getCategoriesTableBody();
    const rows = await sbFetch('categories?select=*&order=sort_order.asc.nullslast');
    cachedCategories = Array.isArray(rows) ? rows : [];
    window.state = window.state || {};
    window.state.categories = cachedCategories;

    if (tbody) {
        const rootCategories = cachedCategories.filter(c => !c.parent_id);
        const secById = new Map((cachedSections || []).map(s => [String(s.id), s.title_ar]));
        const catSecPrefs = getCategorySectionPrefs();

        tbody.innerHTML = rootCategories.map(c => {
            const subCount = cachedCategories.filter(sub => String(sub.parent_id || '') === String(c.id)).length;
            const secId = Object.prototype.hasOwnProperty.call(catSecPrefs, String(c.id))
                ? catSecPrefs[String(c.id)]
                : (c.home_section_id ? String(c.home_section_id) : '');
            const secName = secId ? (secById.get(String(secId)) || 'قسم مرتبط') : '';
            return `
              <tr>
                <td>
                  <button type="button" class="btn btn-outline" style="font-weight:700" onclick="openSubcategoriesModal('${escapeHtml(String(c.id))}')">
                    ${escapeHtml(c.name_ar)} (${subCount} فرعي)
                  </button>
                </td>
                <td>رئيسية${secName ? ` • ${escapeHtml(secName)}` : ''}</td>
                <td>${c.sort_order ?? 1}</td>
                <td>${c.is_active !== false ? 'نشط' : 'غير نشط'}</td>
                <td class="row-actions">
                  <button type="button" class="btn btn-outline" onclick='editCategory(${JSON.stringify(c).replace(/'/g, "&#39;")})'>تعديل</button>
                  <button type="button" class="btn btn-danger" onclick="deleteCategory('${escapeHtml(String(c.id))}')">حذف</button>
                </td>
              </tr>
            `;
        }).join('');
    }
    refreshCategoryDropdowns(cachedCategories);
}

function editCategory(cat) {
    ensureCategoryCustomizationFields();
    editingCategoryId = cat.id;
    const catSecPrefs = getCategorySectionPrefs();
    if (document.getElementById('c_id')) document.getElementById('c_id').value = cat.id || '';
    if (document.getElementById('c_name_ar')) document.getElementById('c_name_ar').value = cat.name_ar || '';
    if (document.getElementById('c_name_en')) document.getElementById('c_name_en').value = cat.name_en || '';
    if (document.getElementById('c_slug')) document.getElementById('c_slug').value = cat.slug || '';
    if (document.getElementById('c_icon_url')) document.getElementById('c_icon_url').value = cat.icon_url || '';
    if (document.getElementById('c_banner_url')) document.getElementById('c_banner_url').value = cat.banner_url || '';
    if (document.getElementById('c_text_color')) document.getElementById('c_text_color').value = cat.text_color || cat.title_color || '#111111';
    if (document.getElementById('c_font_family')) document.getElementById('c_font_family').value = cat.font_family || 'Cairo';
    const sortEl = document.getElementById('c_sort_order') || document.getElementById('cat_sort');
    if (sortEl) sortEl.value = cat.sort_order ?? 1;
    if (document.getElementById('c_is_featured')) document.getElementById('c_is_featured').value = String(Boolean(cat.is_featured));
    if (document.getElementById('c_is_active')) document.getElementById('c_is_active').value = String(cat.is_active !== false);

    refreshCategoryDropdowns(cachedCategories || []);
    const pSel = document.getElementById('c_parent_id') || document.getElementById('cat_parent_id');
    if (pSel) pSel.value = cat.parent_id || '';
    const sSel = document.getElementById('cat_home_section_id');
    if (sSel) {
        sSel.value = Object.prototype.hasOwnProperty.call(catSecPrefs, String(cat.id))
            ? catSecPrefs[String(cat.id)]
            : (cat.home_section_id || '');
    }
}

function resetCategoryForm() {
    ensureCategoryCustomizationFields();
    editingCategoryId = null;
    ['c_id', 'c_name_ar', 'c_name_en', 'c_slug', 'c_icon_url', 'c_banner_url'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
    });
    if (document.getElementById('c_text_color')) document.getElementById('c_text_color').value = '#111111';
    if (document.getElementById('c_font_family')) document.getElementById('c_font_family').value = 'Cairo';
    const sortEl = document.getElementById('c_sort_order') || document.getElementById('cat_sort');
    if (sortEl) sortEl.value = 1;
    if (document.getElementById('c_is_featured')) document.getElementById('c_is_featured').value = 'false';
    if (document.getElementById('c_is_active')) document.getElementById('c_is_active').value = 'true';
    refreshCategoryDropdowns(cachedCategories || []);
}

async function saveCategory(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    ensureCategoryCustomizationFields();
    const cidInput = (document.getElementById('c_id')?.value || '').trim();
    const targetId = editingCategoryId || cidInput || null;
    const pSel = document.getElementById('c_parent_id') || document.getElementById('cat_parent_id');
    const selectedParent = pSel?.value || null;
    const selectedSection = document.getElementById('cat_home_section_id')?.value || '';
    const sortEl = document.getElementById('c_sort_order') || document.getElementById('cat_sort');
    const nameAr = (document.getElementById('c_name_ar')?.value || '').trim();
    const slugVal = (document.getElementById('c_slug')?.value || '').trim()
        || nameAr.toLowerCase().replace(/\s+/g, '-').replace(/[^\u0600-\u06FFa-z0-9_-]/g, '')
        || `cat-${Date.now()}`;

    const payload = {
        name_ar: nameAr,
        name_en: (document.getElementById('c_name_en')?.value || '').trim() || null,
        slug: slugVal,
        icon_url: (document.getElementById('c_icon_url')?.value || '').trim() || null,
        banner_url: (document.getElementById('c_banner_url')?.value || '').trim() || null,
        text_color: (document.getElementById('c_text_color')?.value || '').trim() || '#111111',
        font_family: (document.getElementById('c_font_family')?.value || '').trim() || 'Cairo',
        parent_id: selectedParent,
        home_section_id: selectedSection || null,
        sort_order: Number(sortEl?.value || 1),
        is_featured: document.getElementById('c_is_featured')?.value === 'true',
        is_active: document.getElementById('c_is_active')?.value !== 'false',
        updated_at: new Date().toISOString(),
    };

    let savedCatId = targetId;
    if (targetId) {
        await sbFetch(`categories?id=eq.${encodeURIComponent(String(targetId))}`, { method: 'PATCH', body: JSON.stringify(payload) });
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
    if (expandedParentCategoryId) openSubcategoriesModal(expandedParentCategoryId);
    if (typeof showToast === 'function') showToast('تم حفظ الفئة بنجاح');
}

async function deleteCategory(id) {
    if (!confirm('حذف هذه الفئة؟')) return;
    await sbFetch(`categories?id=eq.${encodeURIComponent(String(id))}`, { method: 'DELETE' });
    await loadCategories();
    await loadHomeSections();
    if (expandedParentCategoryId) openSubcategoriesModal(expandedParentCategoryId);
    if (typeof showToast === 'function') showToast('تم حذف الفئة');
}