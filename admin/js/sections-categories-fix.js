(function () {
    'use strict';

    window.state = window.state || {};
    window.state.categories = window.state.categories || [];
    window.state.sections = window.state.sections || [];
    window.state.brands = window.state.brands || [];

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

    function getClient() {
        const url = (document.getElementById('sbUrl')?.value || window.SB_URL || localStorage.getItem('ofra_sb_url') || '').trim();
        const key = (document.getElementById('sbKey')?.value || window.SB_KEY || localStorage.getItem('ofra_sb_key') || '').trim();
        if (!url || !key) return null;
        if (window._ofraFixSbClient && window._ofraFixSbUrl === url && window._ofraFixSbKey === key) {
            return window._ofraFixSbClient;
        }
        if (typeof window.supabase !== 'undefined' && typeof window.supabase.createClient === 'function') {
            window._ofraFixSbClient = window.supabase.createClient(url, key);
            window._ofraFixSbUrl = url;
            window._ofraFixSbKey = key;
            return window._ofraFixSbClient;
        }
        return null;
    }

    async function apiGet(path) {
        if (typeof window.sbFetch === 'function') {
            return await window.sbFetch(path);
        }
        if (typeof window.sbReq === 'function') {
            const res = await window.sbReq(path, 'GET');
            return Array.isArray(res?.data) ? res.data : (res?.data || []);
        }
        const client = getClient();
        if (!client) return [];
        const [tablePart, queryPart] = String(path).split('?');
        const q = new URLSearchParams(queryPart || '');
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

    async function apiWrite(path, method, payload) {
        if (typeof window.sbReq === 'function') {
            const response = await window.sbReq(path, method, payload, {Prefer:'return=representation'});
            if (!response?.data?.length) throw new Error('لم يتم تعديل أي صف. تحقق من صلاحيات المدير');
            return response;
        }
        const client = getClient();
        if (!client) {
            throw new Error('لم يتم الاتصال بقاعدة بيانات Supabase بعد');
        }
        const [tablePart, queryPart] = String(path).split('?');
        const q = new URLSearchParams(queryPart || '');
        const idEq = q.get('id');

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

    function triggerStorefrontRefreshIfAvailable() {
        try {
            if (typeof window.renderAllStorefront === 'function') {
                window.renderAllStorefront();
            } else if (typeof window.refreshStorefront === 'function') {
                window.refreshStorefront();
            }
        } catch (_) { }
    }

    function populateSectionMultiSelects(sections) {
        const list = Array.isArray(sections) ? sections : [];
        const opts = list
            .map(s => `<option value="${esc(String(s.id))}">${esc(s.title_ar || s.title_en || s.id)}</option>`)
            .join('');

        ['br_home_sections', 'p_home_sections', 'be_home_sections'].forEach((id) => {
            const sel = document.getElementById(id);
            if (!sel) return;
            const prev = Array.from(sel.selectedOptions || []).map(o => String(o.value));
            sel.innerHTML = opts;
            Array.from(sel.options).forEach((o) => {
                if (prev.includes(String(o.value))) o.selected = true;
            });
        });

        const catSecSel = document.getElementById('c_home_section_id');
        if (catSecSel) {
            const cur = catSecSel.value;
            catSecSel.innerHTML = '<option value="">-- بدون ربط بقسم --</option>' + opts;
            catSecSel.value = cur;
        }

        const parentSecSel = document.getElementById('hs_parent_section_id');
        if (parentSecSel) {
            const cur = parentSecSel.value;
            const mainSecs = list.filter(s => !(s.parent_section_id ?? s.parent_id));
            parentSecSel.innerHTML = '<option value="">-- اختر القسم الرئيسي --</option>' +
                mainSecs.map(s => `<option value="${esc(String(s.id))}">${esc(s.title_ar || s.title_en || s.id)}</option>`).join('');
            parentSecSel.value = cur;
        }
    }

    function sectionChoices(kind, rows, ids) {
        const field = document.getElementById('hs_' + kind + '_ids');
        const chosen = new Set((ids ?? Array.from(field.selectedOptions, o => o.value)).map(String));
        field.replaceChildren();
        for (const row of rows) {
            const id = String(row.id);
            field.add(new Option(row.name_ar || row.name_en || id, id, false, chosen.delete(id)));
        }
        // Preserve saved links while lists are still loading.
        for (const id of chosen) field.add(new Option(id, id, false, true));
    }

    const groupLabels = {brands:'البراندات',categories:'الفئات',branches:'الأقسام الفرعية',products:'المنتجات'};
    function renderLayout(config = {}) {
        const box = document.getElementById('hs_layout');
        if (!box || !document.createElement) return;
        box.replaceChildren();
        const order = Array.isArray(config?.order) ? config.order : [];
        for (const key of new Set([...order, ...Object.keys(groupLabels)])) {
            if (!Object.hasOwn(groupLabels,key)) continue;
            const row = document.createElement('div');
            row.dataset.group = key;
            row.className = 'staff-line';
            const label = document.createElement('label');
            label.textContent = groupLabels[key];
            row.append(label);
            if (key === 'products') {
                label.append(' — طريقة العرض من حقل المنتجات أعلاه');
            } else {
                const select = document.createElement('select');
                for (const [mode, title] of Object.entries({horizontal:'تمرير أفقي',grid:'شبكة',marquee:'تمرير تلقائي'})) {
                    select.add(new Option(title,mode));
                }
                select.value = config?.modes?.[key] || 'horizontal';
                select.onchange = window.syncSectionFormVisibility;
                label.append(select);
            }
            for (const up of [true,false]) {
                const button = document.createElement('button');
                button.type = 'button';
                button.className = 'btn btn-outline';
                button.textContent = up ? '↑' : '↓';
                button.title = (up ? 'رفع ' : 'خفض ') + groupLabels[key];
                button.onclick = () => {
                    const sibling = up ? row.previousElementSibling : row.nextElementSibling;
                    if (sibling) up ? sibling.before(row) : sibling.after(row);
                };
                row.append(button);
            }
            box.append(row);
        }
    }

    function layoutChanges(existing) {
        const rows = Array.from(document.querySelectorAll?.('#hs_layout [data-group]') || []);
        if (!rows.length) return {};
        const order = rows.map(row => row.dataset.group);
        const modes = {};
        for (const row of rows) {
            const select = row.querySelector('select');
            if (select) modes[row.dataset.group] = select.value;
        }
        if (!existing?.element_layout && order.join() === Object.keys(groupLabels).join() &&
            Object.values(modes).every(m => m === 'horizontal')) return {};
        return {element_layout:{...existing?.element_layout,order,modes}};
    }

    function showSectionLinks(sec = {}) {
        renderLayout(sec.element_layout);
        for (const kind of ['category','brand']) {
            const rows = kind === 'brand' ? window.state.brands : window.state.categories;
            const ids = sec[kind + '_ids'] || [];
            const filter = sec.filter_rule === 'by_' + kind ? sec[kind + '_id'] : null;
            sectionChoices(kind, rows || [], ids.filter(id => id !== filter));
        }
    }

    function populateFilterBrandSelect(brands) {
        sectionChoices('brand', brands || []);
        const sel = document.getElementById('hs_filter_brand_id');
        if (!sel) return;
        const list = Array.isArray(brands) ? brands : [];
        const cur = sel.value;
        const firstOpt = sel.querySelector('option[value=""]')?.outerHTML || '<option value="">-- اختر البراند --</option>';
        sel.innerHTML = firstOpt + list
            .map(b => `<option value="${esc(String(b.id))}">${esc(b.name_ar || b.name_en || b.id)}</option>`)
            .join('');
        sel.value = cur;
    }

    window.syncCategoryHomeSectionOptions = function syncCategoryHomeSectionOptions() {
        populateSectionMultiSelects(window.state?.sections || []);
        populateFilterBrandSelect(window.state?.brands || []);
    };

    // ==================== الفئات (Categories: الرئيسية فقط + نافذة الفئات الفرعية) ====================
    function getCatParentId(c) {
        return c?.parent_id ?? c?.parent_category_id ?? null;
    }

    function ensureSubcategoriesModal() {
        let modal = document.getElementById('subcategoriesModal');
        if (modal) return modal;

        modal = document.createElement('div');
        modal.id = 'subcategoriesModal';
        modal.className = 'admin-modal-backdrop hidden';
        modal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.55);display:none;align-items:center;justify-content:center;z-index:9999;padding:16px';
        modal.innerHTML = `
            <div style="background:#fff;border-radius:14px;max-width:760px;width:100%;max-height:86vh;display:flex;flex-direction:column;overflow:hidden;text-align:right">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:14px 18px;border-bottom:1px solid #eee">
                    <div>
                        <strong id="subcategoriesModalTitle" style="font-size:15px">الفئات الفرعية</strong>
                        <div id="subcategoriesModalPath" style="font-size:12px;color:#666;margin-top:2px"></div>
                    </div>
                    <div class="row-actions">
                        <button type="button" class="btn btn-gold" id="subcatAddChildBtn">+ إضافة فئة فرعية هنا</button>
                        <button type="button" class="btn btn-outline" onclick="closeSubcategoriesModal()">إغلاق ✕</button>
                    </div>
                </div>
                <div id="subcategoriesModalBody" style="padding:16px;overflow-y:auto"></div>
            </div>
        `;
        modal.addEventListener('click', (e) => {
            if (e.target === modal) window.closeSubcategoriesModal();
        });
        document.body.appendChild(modal);
        return modal;
    }

    window.closeSubcategoriesModal = function closeSubcategoriesModal() {
        const modal = document.getElementById('subcategoriesModal');
        if (!modal) return;
        modal.classList.remove('open');
        modal.classList.add('hidden');
        modal.style.display = 'none';
    };

    window.openNewSubcategoryForParent = function openNewSubcategoryForParent(parentId) {
        window.closeSubcategoriesModal();
        window.resetCategoryForm();
        const parentSel = document.getElementById('c_parent_id');
        if (parentSel && parentId) {
            parentSel.value = String(parentId);
        }
        document.getElementById('tab-categories')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    window.openSubcategoriesModal = function openSubcategoriesModal(parentId) {
        const cats = Array.isArray(window.state?.categories) ? window.state.categories : [];
        const byId = new Map(cats.map(c => [String(c.id), c]));
        const parentCat = byId.get(String(parentId));
        if (!parentCat) return;

        const trail = [];
        let cursor = parentCat;
        const seen = new Set();
        while (cursor && !seen.has(String(cursor.id))) {
            seen.add(String(cursor.id));
            trail.unshift(cursor.name_ar || cursor.name_en || cursor.id);
            const pid = getCatParentId(cursor);
            cursor = pid ? byId.get(String(pid)) : null;
        }

        const children = cats.filter(c => String(getCatParentId(c) ?? '') === String(parentCat.id));
        const modal = ensureSubcategoriesModal();
        const titleEl = document.getElementById('subcategoriesModalTitle');
        const pathEl = document.getElementById('subcategoriesModalPath');
        const bodyEl = document.getElementById('subcategoriesModalBody');
        const addBtn = document.getElementById('subcatAddChildBtn');

        if (titleEl) {
            titleEl.textContent = `الفئات الفرعية التابعة لـ: ${parentCat.name_ar || parentCat.name_en || ''}`;
        }
        if (pathEl) {
            pathEl.textContent = `المسار: ${trail.join(' ← ')} (${children.length} فئة فرعية)`;
        }
        if (addBtn) {
            addBtn.onclick = () => window.openNewSubcategoryForParent(parentCat.id);
        }

        if (!bodyEl) return;
        if (!children.length) {
            bodyEl.innerHTML = '<div style="padding:18px;text-align:center;color:#666">لا توجد فئات فرعية مسجلة تحت هذه الفئة حالياً.</div>';
        } else {
            bodyEl.innerHTML = `
                <div class="table-wrap">
                    <table>
                        <thead>
                            <tr>
                                <th>الفئة الفرعية</th>
                                <th>الترتيب</th>
                                <th>الحالة</th>
                                <th>إجراءات</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${children.map((ch) => {
                const nestedCount = cats.filter(x => String(getCatParentId(x) ?? '') === String(ch.id)).length;
                const imgSrc = ch.icon_url || ch.banner_url || ch.image_url || '';
                const safeJson = esc(JSON.stringify(ch));
                return `
                                    <tr>
                                        <td>
                                            <div style="display:flex;align-items:center;gap:8px">
                                                ${imgSrc ? `<img src="${esc(imgSrc)}" alt="" style="width:34px;height:34px;object-fit:cover;border-radius:8px;border:1px solid #eee" />` : '—'}
                                                <div>
                                                    <strong>${esc(ch.name_ar || ch.name_en || '')}</strong>
                                                    ${ch.slug ? `<div style="font-size:11.5px;color:#666">${esc(ch.slug)}</div>` : ''}
                                                </div>
                                            </div>
                                        </td>
                                        <td>${esc(ch.sort_order ?? 1)}</td>
                                        <td>${ch.is_active !== false ? 'نشط' : 'غير نشط'}</td>
                                        <td class="row-actions">
                                            <button type="button" class="btn btn-outline" onclick="openSubcategoriesModal('${esc(String(ch.id))}')">الفئات الفرعية (${nestedCount})</button>
                                            <button type="button" class="btn btn-outline" onclick="closeSubcategoriesModal(); editCategory(${safeJson})">تعديل</button>
                                            <button type="button" class="btn btn-danger" onclick="deleteCategory('${esc(String(ch.id))}', '${esc(String(parentCat.id))}')">حذف</button>
                                        </td>
                                    </tr>
                                `;
            }).join('')}
                        </tbody>
                    </table>
                </div>
            `;
        }

        modal.classList.remove('hidden');
        modal.classList.add('open');
        modal.style.display = 'flex';
    };

    window.resetCategoryForm = function resetCategoryForm() {
        const setVal = (id, v) => {
            const el = document.getElementById(id);
            if (el) el.value = v;
        };
        setVal('c_id', ''); setVal('c_filter_tag', '');
        setVal('c_name_ar', '');
        setVal('c_name_en', '');
        setVal('c_slug', '');
        setVal('c_parent_id', '');
        setVal('c_home_section_id', '');
        setVal('c_icon_url', '');
        setVal('c_banner_url', '');
        setVal('c_sort_order', '1');
        setVal('c_is_featured', 'false');
        setVal('c_title_color', '#111111');
        setVal('c_title_color_picker', '#111111');
        setVal('c_font_family', 'Cairo');
        setVal('c_is_active', 'true');
    };

    window.editCategory = function editCategory(catObj) {
        const cat = typeof catObj === 'string' ? JSON.parse(catObj) : (catObj || {});
        const setVal = (id, v) => {
            const el = document.getElementById(id);
            if (el) el.value = v ?? '';
        };
        setVal('c_id', cat.id || ''); setVal('c_filter_tag', cat.filter_tag || '');
        setVal('c_name_ar', cat.name_ar || cat.name || '');
        setVal('c_name_en', cat.name_en || '');
        setVal('c_slug', cat.slug || '');
        setVal('c_parent_id', getCatParentId(cat) ?? '');
        setVal('c_home_section_id', cat.home_section_id ?? cat.section_id ?? '');
        setVal('c_icon_url', cat.icon_url || cat.image_url || '');
        setVal('c_banner_url', cat.banner_url || '');
        setVal('c_sort_order', cat.sort_order ?? 1);
        setVal('c_is_featured', String(Boolean(cat.is_featured)));
        const col = cat.title_color || cat.text_color || '#111111';
        setVal('c_title_color', col);
        if (/^#[0-9A-Fa-f]{6}$/.test(col)) setVal('c_title_color_picker', col);
        setVal('c_font_family', cat.font_family || cat.title_font || 'Cairo');
        setVal('c_is_active', String(cat.is_active !== false));
        document.getElementById('tab-categories')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    window.saveCategory = async function saveCategory() {
        const id = (document.getElementById('c_id')?.value || '').trim();
        const nameAr = (document.getElementById('c_name_ar')?.value || '').trim();
        const nameEn = (document.getElementById('c_name_en')?.value || '').trim();
        let slug = (document.getElementById('c_slug')?.value || '').trim();
        if (!nameAr) {
            toast('يرجى إدخال اسم الفئة بالعربي', true);
            return;
        }
        if (!slug) {
            slug = nameAr.toLowerCase().replace(/\s+/g, '-').replace(/[^؀-ۿa-z0-9\-_]/g, '') || ('cat-' + Date.now());
        }
        const parentVal = (document.getElementById('c_parent_id')?.value || '').trim() || null;
        const ancestors = new Set(id ? [String(id)] : []);
        for (let next = parentVal; next;) {
            if (ancestors.has(String(next))) return toast('لا يمكن جعل الفئة فرعاً لنفسها', true);
            ancestors.add(String(next));
            const parent = window.state.categories.find(c => String(c.id) === String(next));
            next = parent && getCatParentId(parent);
        }
        const secVal = (document.getElementById('c_home_section_id')?.value || '').trim() || null;
        const iconUrl = (document.getElementById('c_icon_url')?.value || '').trim() || null;
        const bannerUrl = (document.getElementById('c_banner_url')?.value || '').trim() || null;
        const titleColor = (document.getElementById('c_title_color')?.value || '').trim() || '#111111';
        const fontFamily = (document.getElementById('c_font_family')?.value || '').trim() || 'Cairo';

        const payload = {
            name_ar: nameAr,
            name_en: nameEn || null,
            slug,
            parent_id: parentVal,
            parent_category_id: parentVal,
            home_section_id: secVal,
            ...(document.getElementById('c_filter_tag').value.trim() || window.state.categories.find(c=>String(c.id)===id)?.filter_tag
                ? {filter_tag: document.getElementById('c_filter_tag').value.trim() || null} : {}),
            icon_url: iconUrl,
            image_url: iconUrl || bannerUrl,
            banner_url: bannerUrl,
            sort_order: Number(document.getElementById('c_sort_order')?.value || 1),
            is_featured: document.getElementById('c_is_featured')?.value === 'true',
            title_color: titleColor,
            text_color: titleColor,
            font_family: fontFamily,
            is_active: document.getElementById('c_is_active')?.value !== 'false',
            updated_at: new Date().toISOString()
        };

        try {
            if (id) {
                await apiWrite(`categories?id=eq.${encodeURIComponent(id)}`, 'PATCH', payload);
            } else {
                await apiWrite('categories', 'POST', payload);
            }
            window.resetCategoryForm();
            await window.loadCategories();
            triggerStorefrontRefreshIfAvailable();
            toast('تم حفظ الفئة بنجاح');
        } catch (err) {
            toast('تعذر حفظ الفئة: ' + (err?.message || err), true);
        }
    };

    window.deleteCategory = async function deleteCategory(id, reopenParentId) {
        if (!id) return;
        try {
            await apiWrite(`categories?id=eq.${encodeURIComponent(String(id))}`, 'DELETE');
            await window.loadCategories();
            if (reopenParentId) {
                window.openSubcategoriesModal(reopenParentId);
            }
            triggerStorefrontRefreshIfAvailable();
            toast('تم حذف الفئة');
        } catch (err) {
            toast('تعذر حذف الفئة: ' + (err?.message || err), true);
        }
    };

    window.loadCategories = async function loadCategories() {
        const tbody = document.getElementById('categoriesTable') || document.querySelector('#categoriesTable tbody');
        const rows = await apiGet('categories?select=*&order=sort_order.asc.nullslast');
        const cats = Array.isArray(rows) ? rows : [];
        window.state.categories = cats;
        sectionChoices('category', cats);

        const parentSel = document.getElementById('c_parent_id');
        if (parentSel) {
            const cur = parentSel.value;
            const editId = (document.getElementById('c_id')?.value || '').trim();
            parentSel.innerHTML = '<option value="">-- فئة رئيسية (بدون أب) --</option>' +
                cats
                    .filter(c => String(c.id) !== editId)
                    .map(c => `<option value="${esc(String(c.id))}">${esc(c.name_ar || c.name_en || c.id)}</option>`)
                    .join('');
            parentSel.value = cur;
        }

        ['hs_filter_category_id', 'p_category_id', 'be_category_id'].forEach((id) => {
            const sel = document.getElementById(id);
            if (!sel) return;
            const cur = sel.value;
            const firstOpt = sel.querySelector('option[value=""]')?.outerHTML || '<option value="">-- اختر الفئة --</option>';
            sel.innerHTML = firstOpt + cats.map(c => `<option value="${esc(String(c.id))}">${esc(c.name_ar || c.name_en || c.id)}</option>`).join('');
            sel.value = cur;
        });

        if (!tbody) return;
        const rootCats = cats.filter(c => !getCatParentId(c));
        if (!rootCats.length) {
            tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:14px">لا توجد فئات رئيسية مسجلة حالياً</td></tr>';
            return;
        }

        tbody.innerHTML = rootCats.map((c) => {
            const subCount = cats.filter(ch => String(getCatParentId(ch) ?? '') === String(c.id)).length;
            const imgSrc = c.icon_url || c.banner_url || c.image_url || '';
            const safeJson = esc(JSON.stringify(c));
            return `
                <tr>
                    <td>
                        <div style="display:flex;align-items:center;gap:8px">
                            ${imgSrc ? `<img src="${esc(imgSrc)}" alt="" style="width:36px;height:36px;object-fit:cover;border-radius:8px;border:1px solid #eee" />` : '—'}
                            <div>
                                <strong>${esc(c.name_ar || c.name_en || '')}</strong>
                                ${c.slug ? `<div style="font-size:11.5px;color:#666">${esc(c.slug)}</div>` : ''}
                            </div>
                        </div>
                    </td>
                    <td>رئيسية</td>
                    <td>${esc(c.sort_order ?? 1)}</td>
                    <td>${c.is_active !== false ? 'نشط' : 'غير نشط'}</td>
                    <td class="row-actions">
                        <button type="button" class="btn btn-outline" onclick="openSubcategoriesModal('${esc(String(c.id))}')">إظهار الفئات الفرعية (${subCount})</button>
                        <button type="button" class="btn btn-outline" onclick='editCategory(${safeJson})'>تعديل</button>
                        <button type="button" class="btn btn-danger" onclick="deleteCategory('${esc(String(c.id))}')">حذف</button>
                    </td>
                </tr>
            `;
        }).join('');
    };

    // ==================== الأقسام (Home Sections) ====================
    function ensureSectionsTableContainer() {
        const secTab = document.getElementById('tab-sections');
        if (!secTab) return null;
        let tbody = document.getElementById('sectionsTable');
        if (!tbody) {
            const card = document.createElement('div');
            card.className = 'card';
            card.style.marginTop = '16px';
            card.innerHTML = `
                <h3>أقسام الواجهة الرئيسية المسجلة</h3>
                <div class="table-wrap">
                    <table>
                        <thead>
                            <tr>
                                <th>العنوان</th>
                                <th>النوع / الفلتر</th>
                                <th>الترتيب والحد</th>
                                <th>الحالة</th>
                                <th>إجراءات</th>
                            </tr>
                        </thead>
                        <tbody id="sectionsTable"></tbody>
                    </table>
                </div>
            `;
            secTab.appendChild(card);
            tbody = document.getElementById('sectionsTable');
        }
        return tbody;
    }

    window.syncSectionFormVisibility = function syncSectionFormVisibility() {
        const branchMode = document.getElementById('hs_branch_mode')?.value || 'main';
        const parentWrap = document.getElementById('hs_parent_wrap');
        if (parentWrap) parentWrap.classList.toggle('hidden', branchMode !== 'sub');

        const rule = document.getElementById('hs_filter_rule')?.value || 'none';
        const toggle = (id, show) => {
            const el = document.getElementById(id);
            if (el) el.classList.toggle('hidden', !show);
        };
        toggle('hs_filter_category_wrap', rule === 'by_category');
        toggle('hs_filter_brand_wrap', rule === 'by_brand');
        toggle('hs_filter_branch_wrap', rule === 'by_branch');

        const displayMode = document.getElementById('hs_display_mode')?.value || 'grid';
        const speedWrap = document.getElementById('hs_speed_wrap');
        if (speedWrap) speedWrap.classList.toggle('hidden', displayMode !== 'marquee' && !document.querySelector?.('#hs_layout option[value=marquee]:checked'));
    };

    renderLayout();
    window.resetHomeSectionForm = function resetHomeSectionForm() {
        const setVal = (id, v) => {
            const el = document.getElementById(id);
            if (el) el.value = v;
        };
        showSectionLinks();
        setVal('hs_id', ''); document.getElementById('hs_show_banner').checked = true; document.getElementById('hs_show_brands').checked = true;
        setVal('hs_title_ar', '');
        setVal('hs_title_en', '');
        setVal('hs_section_type', 'products');
        setVal('hs_branch_mode', 'main');
        setVal('hs_parent_section_id', '');
        setVal('hs_filter_rule', 'none');
        setVal('hs_filter_category_id', '');
        setVal('hs_filter_brand_id', '');
        setVal('hs_filter_branch_id', '');
        setVal('hs_tag_slug', '');
        setVal('hs_items_limit', '8');
        setVal('hs_sort_order', '1');
        setVal('hs_is_active', 'true');
        setVal('hs_direction', 'rtl'); setVal('hs_display_mode', 'grid');
        setVal('hs_marquee_speed', '15');
        setVal('hs_title_color', '#111111');
        setVal('hs_title_color_picker', '#111111');
        setVal('hs_font_family', 'Cairo');
        setVal('hs_bg_color', '#FFFFFF');
        setVal('hs_bg_color_picker', '#FFFFFF');
        window.syncSectionFormVisibility();
    };

    window.editHomeSection = function editHomeSection(secObj) {
        const sec = typeof secObj === 'string' ? JSON.parse(secObj) : (secObj || {});
        const parentId = sec.parent_section_id ?? sec.parent_id ?? '';
        const rule = sec.filter_rule || 'none';
        const fVal = sec.filter_value || '';
        const catVal = rule === 'by_category' ? (fVal || sec.category_id || '') : (sec.category_id || '');
        const brandVal = rule === 'by_brand' ? (fVal || sec.brand_id || '') : (sec.brand_id || '');
        const setVal = (id, v) => {
            const el = document.getElementById(id);
            if (el) el.value = v ?? '';
        };
        showSectionLinks(sec);
        setVal('hs_id', sec.id || ''); document.getElementById('hs_show_banner').checked = sec.show_banner !== false; document.getElementById('hs_show_brands').checked = sec.show_brands_bar !== false;
        setVal('hs_title_ar', sec.title_ar || '');
        setVal('hs_title_en', sec.title_en || '');
        setVal('hs_section_type', sec.section_type || 'products');
        setVal('hs_branch_mode', parentId ? 'sub' : 'main');
        setVal('hs_parent_section_id', parentId);
        setVal('hs_filter_rule', rule);
        setVal('hs_filter_category_id', catVal);
        setVal('hs_filter_brand_id', brandVal);
        setVal('hs_filter_branch_id', rule === 'by_branch' ? fVal : '');
        setVal('hs_tag_slug', sec.tag_slug || (rule === 'by_tag' ? fVal : ''));
        setVal('hs_items_limit', sec.items_limit ?? 8);
        setVal('hs_sort_order', sec.sort_order ?? 1);
        setVal('hs_is_active', String(sec.is_active !== false));
        const layout = sec.display_mode || sec.slide_mode || 'grid';
        setVal('hs_display_mode', /^(auto|marquee)/.test(layout) ? 'marquee' : layout === 'grid' ? 'grid' : 'horizontal');
        setVal('hs_direction', sec.direction || sec.slide_direction || (layout==='marquee_ltr'?'ltr':'rtl'));
        setVal('hs_marquee_speed', sec.marquee_speed ?? 15);
        const tCol = sec.title_color || sec.text_color || '#111111';
        setVal('hs_title_color', tCol);
        if (/^#[0-9A-Fa-f]{6}$/.test(tCol)) setVal('hs_title_color_picker', tCol);
        setVal('hs_font_family', sec.font_family || 'Cairo');
        const bCol = sec.bg_color || '#FFFFFF';
        setVal('hs_bg_color', bCol);
        if (/^#[0-9A-Fa-f]{6}$/.test(bCol)) setVal('hs_bg_color_picker', bCol);
        window.syncSectionFormVisibility();
        document.getElementById('tab-sections')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    window.saveHomeSection = async function saveHomeSection() {
        const id = (document.getElementById('hs_id')?.value || '').trim();
        const titleAr = (document.getElementById('hs_title_ar')?.value || '').trim();
        if (!titleAr) {
            toast('يرجى إدخال عنوان القسم بالعربي', true);
            return;
        }
        const branchMode = document.getElementById('hs_branch_mode')?.value || 'main';
        const parentId = branchMode === 'sub' ? ((document.getElementById('hs_parent_section_id')?.value || '').trim() || null) : null;
        const rule = document.getElementById('hs_filter_rule')?.value || 'none';
        const tagSlug = (document.getElementById('hs_tag_slug')?.value || '').trim() || null;

        let filterValue = null;
        let categoryId = null;
        let brandId = null;

        if (rule === 'by_category') {
            categoryId = (document.getElementById('hs_filter_category_id')?.value || '').trim() || null;
            filterValue = categoryId;
        } else if (rule === 'by_brand') {
            brandId = (document.getElementById('hs_filter_brand_id')?.value || '').trim() || null;
            filterValue = brandId;
        } else if (rule === 'by_branch') {
            filterValue = (document.getElementById('hs_filter_branch_id')?.value || '').trim() || null;
        } else if (rule === 'by_tag') {
            filterValue = tagSlug;
        }

        const titleColor = (document.getElementById('hs_title_color')?.value || '').trim() || '#111111';
        const fontFamily = (document.getElementById('hs_font_family')?.value || '').trim() || 'Cairo';
        const bgColor = (document.getElementById('hs_bg_color')?.value || '').trim() || '#FFFFFF';

        if (id && (parentId === id || (rule === 'by_branch' && filterValue === id))) {
            return toast('لا يمكن ربط القسم بنفسه', true);
        }
        const count = Number(document.getElementById('hs_items_limit').value);
        if (!Number.isInteger(count) || count < 1 || count > 15) {
            return toast('عدد منتجات المعاينة من 1 إلى 15', true);
        }
        const existing = window.state.sections.find(s => String(s.id) === id);
        function keepLinks(type, selected) {
            const field = document.getElementById('hs_' + type + '_ids');
            const links = Array.from(field.selectedOptions, o => o.value);
            return [...new Set([...links, ...(selected ? [selected] : [])])];
        }
        const payload = {
            title_ar: titleAr,
            title_en: (document.getElementById('hs_title_en')?.value || '').trim() || null,
            section_type: document.getElementById('hs_section_type')?.value || 'products',
            parent_section_id: parentId,
            parent_id: parentId,
            filter_rule: rule,
            ...(!document.getElementById('hs_show_banner').checked || existing?.show_banner === false
                ? {show_banner: document.getElementById('hs_show_banner').checked} : {}),
            ...(!document.getElementById('hs_show_brands').checked || window.state.sections.find(s=>String(s.id)===id)?.show_brands_bar === false
                ? {show_brands_bar: document.getElementById('hs_show_brands').checked} : {}),
            filter_value: filterValue,
            tag_slug: tagSlug,
            category_id: categoryId,
            brand_id: brandId,
            ...layoutChanges(existing),
            category_ids: keepLinks('category', categoryId),
            brand_ids: keepLinks('brand', brandId),
            items_limit: count,
            sort_order: Number(document.getElementById('hs_sort_order')?.value || 1),
            is_active: document.getElementById('hs_is_active')?.value !== 'false',
            ...(existing?.direction != null || document.getElementById('hs_direction').value === 'ltr'
                ? {direction: document.getElementById('hs_direction').value} : {}),
            display_mode: document.getElementById('hs_display_mode')?.value || 'grid',
            marquee_speed: Number(document.getElementById('hs_marquee_speed')?.value || 15),
            title_color: titleColor,
            text_color: titleColor,
            font_family: fontFamily,
            bg_color: bgColor,
            updated_at: new Date().toISOString()
        };

        try {
            if (id) {
                await apiWrite(`home_sections?id=eq.${encodeURIComponent(id)}`, 'PATCH', payload);
            } else {
                await apiWrite('home_sections', 'POST', payload);
            }
            window.resetHomeSectionForm();
            await window.loadHomeSections(true);
            triggerStorefrontRefreshIfAvailable();
            toast('تم حفظ القسم بنجاح');
        } catch (err) {
            toast('تعذر حفظ القسم: ' + (err?.message || err), true);
        }
    };

    window.deleteHomeSection = async function deleteHomeSection(id) {
        if (!id) return;
        try {
            await apiWrite(`home_sections?id=eq.${encodeURIComponent(String(id))}`, 'DELETE');
            await window.loadHomeSections(true);
            triggerStorefrontRefreshIfAvailable();
            toast('تم حذف القسم');
        } catch (err) {
            toast('تعذر حذف القسم: ' + (err?.message || err), true);
        }
    };

    let pendingSections;
    window.loadHomeSections = function loadHomeSections(force = false) {
        if (pendingSections && !force) return pendingSections;
        const request = renderHomeSections().finally(() => {
            if (pendingSections === request) pendingSections = null;
        });
        pendingSections = request;
        return request;
    };

    let sectionVersion = 0;

    async function renderHomeSections() {
        const version = ++sectionVersion;
        const tbody = ensureSectionsTableContainer();
        const rows = await apiGet('home_sections?select=*&order=sort_order.asc.nullslast');
        if (version !== sectionVersion) return;
        const secs = Array.isArray(rows) ? rows : [];
        window.state.sections = secs;
        window.cachedSections = secs;
        populateSectionMultiSelects(secs);
        populateFilterBrandSelect(window.state.brands || []);

        const branchSel = document.getElementById('hs_filter_branch_id');
        if (branchSel) {
            const cur = branchSel.value;
            const subSecs = secs.filter(s => Boolean(s.parent_section_id ?? s.parent_id));
            branchSel.innerHTML = '<option value="">-- اختر القسم الفرعي --</option>' +
                subSecs.map(s => `<option value="${esc(String(s.id))}">${esc(s.title_ar || s.title_en || s.id)}</option>`).join('');
            branchSel.value = cur;
        }

        if (!tbody) return;
        if (!secs.length) {
            tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:14px">لا توجد أقسام مسجلة حالياً</td></tr>';
            return;
        }

        const byId = new Map(secs.map(s => [String(s.id), s]));
        tbody.innerHTML = secs.map((s) => {
            const pid = s.parent_section_id ?? s.parent_id ?? null;
            const parentSec = pid ? byId.get(String(pid)) : null;
            const safeJson = esc(JSON.stringify(s));
            return `
                <tr>
                    <td>
                        <strong>${esc(s.title_ar || s.title_en || '')}</strong>
                        ${parentSec ? `<div style="font-size:11.5px;color:#666">فرعي من: ${esc(parentSec.title_ar || pid)}</div>` : ''}
                    </td>
                    <td>
                        <div>${esc(s.section_type || 'products')} — ${esc(s.display_mode || 'grid')}</div>
                        <div style="font-size:11.5px;color:#666">فلتر: ${esc(s.filter_rule || 'none')}${s.filter_value || s.tag_slug ? ` (${esc(s.filter_value || s.tag_slug)})` : ''}</div>
                    </td>
                    <td>
                        <div>ترتيب: ${esc(s.sort_order ?? 1)}</div>
                        <div style="font-size:11.5px;color:#666">الحد: ${esc(s.items_limit ?? 8)}</div>
                    </td>
                    <td>${s.is_active !== false ? 'نشط' : 'مخفي'}</td>
                    <td class="row-actions">
                        <button type="button" class="btn btn-outline" onclick='editHomeSection(${safeJson})'>تعديل</button>
                        <button type="button" class="btn btn-danger" onclick="deleteHomeSection('${esc(String(s.id))}')">حذف</button>
                    </td>
                </tr>
            `;
        }).join('');
    };

    // ==================== ربط التبويبات والتهيئة ====================
    const origRefresh = window.refreshTabData;
    window.refreshTabData = async function patchedRefreshTabData(tabName) {
        if (typeof origRefresh === 'function') {
            await origRefresh(tabName);
        }
        if (tabName === 'sections') {
            if (typeof window.loadCategories === 'function') await window.loadCategories();
            if (typeof window.loadBrands === 'function') await window.loadBrands();
            populateFilterBrandSelect(window.state.brands || []);
        } else if (tabName === 'brands') {
            populateFilterBrandSelect(window.state.brands || []);
        }
    };

    window.refreshSectionBrandFilter = () => populateFilterBrandSelect(window.state.brands || []);
    const boot = () => {
        window.syncSectionFormVisibility();
        populateFilterBrandSelect(window.state.brands || []);
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }
})();
