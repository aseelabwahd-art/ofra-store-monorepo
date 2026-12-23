let currentProductsPage = 1;
const productsLimit = 20;
let prodGalleryImages = [];
let prodDescImages = [];
let prodVariants = [];
let editingVariantIndex = -1;
let productsCacheById = new Map();
let selectedProductIds = new Set();
let pendingImportProducts = [];

const IMPORTABLE_PRODUCT_FIELDS = [
    { key: 'name_ar', label: 'اسم المنتج (عربي)', required: true, defaultEnabled: true },
    { key: 'name_en', label: 'اسم المنتج (إنجليزي)', required: false, defaultEnabled: true },
    { key: 'slug', label: 'الرابط المختصر (Slug)', required: true, defaultEnabled: true },
    { key: 'sku', label: 'رمز SKU', required: false, defaultEnabled: true },
    { key: 'base_price', label: 'السعر الافتراضي', required: false, defaultEnabled: true },
    { key: 'sale_price', label: 'سعر التخفيض', required: false, defaultEnabled: true },
    { key: 'badge_text', label: 'وسم المنتج', required: false, defaultEnabled: true },
    { key: 'stock_quantity', label: 'المخزون', required: false, defaultEnabled: true },
    { key: 'description_ar', label: 'وصف المنتج', required: false, defaultEnabled: true },
    { key: 'category_id', label: 'ربط الفئة (Category)', required: false, defaultEnabled: true },
    { key: 'brand_id', label: 'ربط البراند (Brand)', required: false, defaultEnabled: true },
    { key: 'home_section_ids', label: 'ربط أقسام الرئيسية', defaultEnabled: true },
    { key: 'tags', label: 'الوسوم (Tags)', required: false, defaultEnabled: true },
    { key: 'main_image_url', label: 'الصورة الرئيسية', required: false, defaultEnabled: true },
    { key: 'gallery_images', label: 'معرض الصور المتعددة', required: false, defaultEnabled: true },
    { key: 'description_images', label: 'صور وأيقونات الوصف', required: false, defaultEnabled: true },
    { key: 'variants', label: 'متغيرات المنتج (Variants)', required: false, defaultEnabled: true },
    { key: 'has_variants', label: 'تفعيل خاصية المتغيرات', required: false, defaultEnabled: true },
    { key: 'is_featured', label: 'منتج مميز', required: false, defaultEnabled: false },
    { key: 'is_active', label: 'حالة التفعيل', required: false, defaultEnabled: true },
];

function syncProductSelectors() {
    const cats = (typeof allCategories !== 'undefined' && Array.isArray(allCategories) && allCategories.length)
        ? allCategories
        : (Array.isArray(window.state?.categories) ? window.state.categories : []);
    const brands = (typeof allBrands !== 'undefined' && Array.isArray(allBrands) && allBrands.length)
        ? allBrands
        : (Array.isArray(window.state?.brands) ? window.state.brands : []);
    const secs = (typeof allSections !== 'undefined' && Array.isArray(allSections) && allSections.length)
        ? allSections
        : (Array.isArray(window.state?.sections) ? window.state.sections : []);

    const catSel = document.getElementById('p_category_id');
    if (catSel) {
        const cur = catSel.value;
        catSel.innerHTML = '<option value="">-- اختر الفئة --</option>' +
            cats.map(c => `<option value="${escapeHtml(String(c.id))}">${escapeHtml(c.name_ar || '')}</option>`).join('');
        if (cur) catSel.value = cur;
    }
    const brSel = document.getElementById('p_brand_id');
    if (brSel) {
        const cur = brSel.value;
        brSel.innerHTML = '<option value="">-- اختر البراند --</option>' +
            brands.map(b => `<option value="${escapeHtml(String(b.id))}">${escapeHtml(b.name_ar || '')}</option>`).join('');
        if (cur) brSel.value = cur;
    }
    const hsSel = document.getElementById('p_home_sections');
    if (hsSel) {
        const selectedSet = new Set(Array.from(hsSel.selectedOptions).map(o => String(o.value)));
        hsSel.innerHTML = secs.map(s => `<option value="${escapeHtml(String(s.id))}">${escapeHtml(s.title_ar || '')}</option>`).join('');
        Array.from(hsSel.options).forEach(opt => { opt.selected = selectedSet.has(String(opt.value)); });
    }
}

function refreshProductSectionMultiSelect() {
    syncProductSelectors();
}

function addProductGalleryImage() {
    const inp = document.getElementById('p_new_gallery_img');
    const url = (inp?.value || '').trim();
    if (!url) return;
    prodGalleryImages.push(url);
    if (inp) inp.value = '';
    renderProductMediaLists();
}

function addDescriptionImage() {
    const inp = document.getElementById('p_new_desc_img');
    const url = (inp?.value || '').trim();
    if (!url) return;
    prodDescImages.push(url);
    if (inp) inp.value = '';
    renderProductMediaLists();
}

function renderProductMediaLists() {
    const galEl = document.getElementById('p_gallery_list');
    const descEl = document.getElementById('p_desc_images_list');
    if (galEl) {
        galEl.innerHTML = prodGalleryImages.map((img, i) => `
      <span class="badge">صورة ${i + 1}: ${escapeHtml(String(img).slice(0, 28))}... <a href="#" onclick="event.preventDefault();prodGalleryImages.splice(${i},1);renderProductMediaLists()">✕</a></span>
    `).join('');
    }
    if (descEl) {
        descEl.innerHTML = prodDescImages.map((img, i) => `
      <span class="badge">وصف ${i + 1}: ${escapeHtml(String(img).slice(0, 28))}... <a href="#" onclick="event.preventDefault();prodDescImages.splice(${i},1);renderProductMediaLists()">✕</a></span>
    `).join('');
    }
}

function upsertProductVariant() {
    const nameVal = document.getElementById('v_name').value.trim();
    if (!nameVal) { showToast('أدخل اسم المتغير أولاً'); return; }
    const item = {
        attribute_type: document.getElementById('v_type').value,
        option_name: nameVal,
        option_value: nameVal,
        badge_text: document.getElementById('v_badge').value.trim() || null,
        color_hex: document.getElementById('v_color').value || null,
        icon_url: document.getElementById('v_icon').value.trim() || null,
        image_url: document.getElementById('v_image').value.trim() || null,
        description_ar: document.getElementById('v_desc').value.trim() || null,
        price: document.getElementById('v_price').value ? parseFloat(document.getElementById('v_price').value) : null,
        stock_quantity: parseInt(document.getElementById('v_stock').value || '0', 10),
    };
    if (editingVariantIndex >= 0) prodVariants[editingVariantIndex] = item;
    else prodVariants.push(item);
    resetVariantForm();
    renderVariantsUI(prodVariants.length - 1);
}

function resetVariantForm() {
    editingVariantIndex = -1;
    ['v_name', 'v_badge', 'v_icon', 'v_image', 'v_desc', 'v_price'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
    });
    document.getElementById('v_color').value = '#C6A15B';
    document.getElementById('v_stock').value = 20;
}

function selectVariantPreview(idx) {
    const v = prodVariants[idx];
    const box = document.getElementById('v_active_preview');
    if (!v || !box) return;
    box.style.display = 'flex';
    box.style.gap = '12px';
    box.style.alignItems = 'center';
    const safeImg = typeof safeUrl === 'function' ? safeUrl(v.image_url) : v.image_url;
    box.innerHTML = `
    ${safeImg ? `<img src="${escapeHtml(safeImg)}" alt="" style="width:64px;height:64px;object-fit:cover;border-radius:8px;border:1px solid #ddd" />` : ''}
    <div>
      <div><strong>${escapeHtml(v.option_name)}</strong> ${v.badge_text ? `<span class="badge">${escapeHtml(v.badge_text)}</span>` : ''}</div>
      <div style="font-size:12.5px;color:#555;margin-top:4px">${escapeHtml(v.description_ar || 'لا يوجد وصف خاص بهذا المتغير')}</div>
    </div>
  `;
}

function renderVariantsUI(activeIdx = 0) {
    const chipsEl = document.getElementById('v_selector_chips');
    const tableEl = document.getElementById('variantsTable');
    if (chipsEl) {
        chipsEl.innerHTML = prodVariants.map((v, idx) => {
            const safeIcon = typeof safeUrl === 'function' ? safeUrl(v.icon_url) : v.icon_url;
            return `
            <button type="button" class="file-pick-btn" onclick="selectVariantPreview(${idx})">
              <span style="display:inline-block;width:12px;height:12px;border-radius:50%;background:${escapeHtml(v.color_hex || '#c6a15b')};vertical-align:middle;margin-left:4px"></span>
              ${safeIcon ? `<img src="${escapeHtml(safeIcon)}" alt="" style="width:16px;height:16px;object-fit:contain;vertical-align:middle;margin-left:4px" />` : ''}
              <span>${escapeHtml(v.option_name)}</span>
            </button>
          `;
        }).join('');
    }
    if (tableEl) {
        tableEl.innerHTML = prodVariants.map((v, idx) => `
            <tr>
              <td>${escapeHtml(v.option_name)}</td>
              <td>${escapeHtml(v.attribute_type)}</td>
              <td>${escapeHtml(v.badge_text || '-')}</td>
              <td>${escapeHtml(v.price ?? '-')}</td>
              <td class="row-actions">
                <button type="button" class="btn btn-outline" onclick="editVariantAt(${idx})">تعديل</button>
                <button type="button" class="btn btn-danger" onclick="prodVariants.splice(${idx},1);renderVariantsUI(0)">حذف</button>
              </td>
            </tr>
          `).join('');
    }
    const prevEl = document.getElementById('v_active_preview');
    if (prodVariants.length > 0) selectVariantPreview(Math.max(0, Math.min(activeIdx, prodVariants.length - 1)));
    else if (prevEl) prevEl.style.display = 'none';
}

function editVariantAt(idx) {
    const v = prodVariants[idx];
    if (!v) return;
    editingVariantIndex = idx;
    document.getElementById('v_type').value = v.attribute_type || 'other';
    document.getElementById('v_name').value = v.option_name || '';
    document.getElementById('v_badge').value = v.badge_text || '';
    document.getElementById('v_color').value = v.color_hex || '#C6A15B';
    document.getElementById('v_icon').value = v.icon_url || '';
    document.getElementById('v_image').value = v.image_url || '';
    document.getElementById('v_desc').value = v.description_ar || '';
    document.getElementById('v_price').value = v.price ?? '';
    document.getElementById('v_stock').value = v.stock_quantity ?? 20;
    selectVariantPreview(idx);
}

function ensureBulkToolbarAndModal() {
    const tableEl = document.getElementById('productsTable');
    if (!tableEl) return;

    const tblRoot = tableEl.closest('table') || tableEl.parentElement;
    if (tblRoot) {
        const thead = tblRoot.querySelector('thead tr');
        if (thead && !thead.querySelector('.bulk-select-all-th')) {
            const th = document.createElement('th');
            th.className = 'bulk-select-all-th';
            th.style.width = '36px';
            th.innerHTML = `<input type="checkbox" id="bulkSelectAllProducts" onchange="toggleSelectAllProducts(this.checked)" title="تحديد الكل" />`;
            thead.prepend(th);
        }
    }

    const barHtml = (pos) => `
        <div id="bulkProductsBar_${pos}" style="display:none;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;padding:10px 12px;margin:8px 0;background:#fffdf7;border:1px solid #e2c78c;border-radius:10px">
            <span style="font-size:13px;font-weight:800">تم تحديد <span id="bulkSelectedCount_${pos}">0</span> منتج</span>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
                <button type="button" class="btn btn-gold" onclick="openBulkEditModal()">✏️ تحرير جماعي</button>
                <button type="button" class="btn btn-danger" onclick="bulkDeleteSelectedProducts()">🗑️ حذف</button>
            </div>
        </div>
    `;

    if (!document.getElementById('bulkProductsBar_top') && tblRoot && tblRoot.parentElement) {
        const topWrap = document.createElement('div');
        topWrap.innerHTML = barHtml('top');
        tblRoot.parentElement.insertBefore(topWrap.firstElementChild, tblRoot);
    }

    if (!document.getElementById('bulkProductsBar_bottom') && tblRoot && tblRoot.parentElement) {
        const botWrap = document.createElement('div');
        botWrap.innerHTML = barHtml('bottom');
        tblRoot.insertAdjacentElement('afterend', botWrap.firstElementChild);
    }

    if (!document.getElementById('bulkEditProductsModal')) {
        const modal = document.createElement('div');
        modal.id = 'bulkEditProductsModal';
        modal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.65);z-index:9999;display:none;align-items:center;justify-content:center;padding:14px';
        modal.innerHTML = `
            <div style="background:#fff;color:#111;border-radius:14px;max-width:520px;width:100%;max-height:90vh;overflow-y:auto;padding:18px;box-shadow:0 12px 32px rgba(0,0,0,.28)">
                <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #eee;padding-bottom:10px;margin-bottom:12px">
                    <strong>تحرير جماعي للمنتجات المحددة (<span id="bulkModalCount">0</span>)</strong>
                    <button type="button" class="btn btn-outline" onclick="closeBulkEditModal()">✕</button>
                </div>
                <div style="display:grid;gap:10px">
                    <div>
                        <label style="display:block;font-size:12.5px;font-weight:700;margin-bottom:4px">فئة المنتج:</label>
                        <select id="be_category_id" style="width:100%;padding:8px;border:1px solid #ccc;border-radius:8px;font-family:inherit">
                            <option value="">-- عدم التغيير --</option>
                        </select>
                    </div>
                    <div>
                        <label style="display:block;font-size:12.5px;font-weight:700;margin-bottom:4px">ماركة المنتج (البراند):</label>
                        <select id="be_brand_id" style="width:100%;padding:8px;border:1px solid #ccc;border-radius:8px;font-family:inherit">
                            <option value="">-- عدم التغيير --</option>
                        </select>
                    </div>
                    <div>
                        <label style="display:block;font-size:12.5px;font-weight:700;margin-bottom:4px">ربط بأقسام الواجهة الرئيسية:</label>
                        <select id="be_home_sections" multiple style="width:100%;min-height:84px;padding:6px;border:1px solid #ccc;border-radius:8px;font-family:inherit"></select>
                        <small style="color:#666">اتركه فارغاً لعدم تغيير الأقسام المرتبطة</small>
                    </div>
                    <div>
                        <label style="display:block;font-size:12.5px;font-weight:700;margin-bottom:4px">وسم المنتج:</label>
                        <input id="be_badge_text" type="text" placeholder="مثال: جديد، الأكثر مبيعاً (اتركه فارغاً لعدم التغيير)" style="width:100%;padding:8px;border:1px solid #ccc;border-radius:8px;font-family:inherit" />
                    </div>
                    <div>
                        <label style="display:block;font-size:12.5px;font-weight:700;margin-bottom:4px">المخزون:</label>
                        <input id="be_stock_quantity" type="number" min="0" placeholder="أدخل الكمية (اتركه فارغاً لعدم التغيير)" style="width:100%;padding:8px;border:1px solid #ccc;border-radius:8px;font-family:inherit" />
                    </div>
                    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:8px">
                        <button type="button" class="btn btn-outline" onclick="closeBulkEditModal()">إلغاء</button>
                        <button type="button" class="btn btn-gold" onclick="applyBulkEditProducts()">تطبيق على المنتجات المحددة</button>
                    </div>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
    }

    if (!document.getElementById('importMappingModal')) {
        const impModal = document.createElement('div');
        impModal.id = 'importMappingModal';
        impModal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.72);z-index:10000;display:none;align-items:center;justify-content:center;padding:14px';
        impModal.innerHTML = `
            <div style="background:#fff;color:#111;border-radius:14px;max-width:720px;width:100%;max-height:90vh;overflow-y:auto;padding:18px;box-shadow:0 14px 38px rgba(0,0,0,.35)">
                <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #eee;padding-bottom:10px;margin-bottom:12px">
                    <div>
                        <strong style="font-size:15px">مطابقة وتحديد حقول الاستيراد</strong>
                        <div id="importSummaryText" style="font-size:12px;color:#666;margin-top:2px"></div>
                        <div id="importWarnings" role="status" style="font-size:13px;color:#92400e;white-space:pre-line"></div>
                    </div>
                    <button type="button" class="btn btn-outline" onclick="closeImportMappingModal()">✕</button>
                </div>

                <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px">
                    <button type="button" class="btn btn-outline" onclick="toggleAllImportFields(true)">تحديد الكل</button>
                    <button type="button" class="btn btn-outline" onclick="toggleAllImportFields(false)">إلغاء الاختياري</button>
                </div>

                <div id="importFieldsGrid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:8px;margin-bottom:14px"></div>

                <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;background:#faf8f2;border:1px solid #ead9b0;border-radius:10px;padding:12px;margin-bottom:14px">
                    <div>
                        <label style="display:block;font-size:12px;font-weight:700;margin-bottom:4px">فئة افتراضية (عند عدم التطابق):</label>
                        <select id="imp_fallback_category_id" style="width:100%;padding:7px;border:1px solid #ccc;border-radius:8px;font-family:inherit"></select>
                    </div>
                    <div>
                        <label style="display:block;font-size:12px;font-weight:700;margin-bottom:4px">براند افتراضي (عند عدم التطابق):</label>
                        <select id="imp_fallback_brand_id" style="width:100%;padding:7px;border:1px solid #ccc;border-radius:8px;font-family:inherit"></select>
                    </div>
                </div>

                <div id="importPreviewBox" style="font-size:12px;color:#333;background:#f7f7f7;border-radius:8px;padding:10px;margin-bottom:14px;max-height:150px;overflow:auto"></div>

                <div style="display:flex;gap:8px;justify-content:flex-end">
                    <button type="button" class="btn btn-outline" onclick="closeImportMappingModal()">إلغاء</button>
                    <button type="button" class="btn btn-gold" id="confirmImportBtn" onclick="confirmMappedImport()">بدء الاستيراد المحدد</button>
                </div>
            </div>
        `;
        document.body.appendChild(impModal);
    }
}

function updateBulkSelectionUi() {
    ensureBulkToolbarAndModal();
    const count = selectedProductIds.size;
    ['top', 'bottom'].forEach(pos => {
        const bar = document.getElementById(`bulkProductsBar_${pos}`);
        const cntEl = document.getElementById(`bulkSelectedCount_${pos}`);
        if (bar) bar.style.display = count > 0 ? 'flex' : 'none';
        if (cntEl) cntEl.textContent = String(count);
    });
    const allChk = document.getElementById('bulkSelectAllProducts');
    const rowChks = Array.from(document.querySelectorAll('.prod-row-checkbox'));
    if (allChk) {
        allChk.checked = rowChks.length > 0 && rowChks.every(c => c.checked);
    }
}

function toggleSelectAllProducts(checked) {
    document.querySelectorAll('.prod-row-checkbox').forEach(chk => {
        chk.checked = Boolean(checked);
        const id = String(chk.value || '');
        if (checked && id) selectedProductIds.add(id);
        else if (id) selectedProductIds.delete(id);
    });
    updateBulkSelectionUi();
}

function toggleProductSelection(id, checked) {
    const key = String(id || '');
    if (!key) return;
    if (checked) selectedProductIds.add(key);
    else selectedProductIds.delete(key);
    updateBulkSelectionUi();
}

async function bulkDeleteSelectedProducts() {
    const ids = Array.from(selectedProductIds);
    if (!ids.length) return;
    if (!confirm(`هل أنت متأكد من حذف ${ids.length} منتج محدد؟`)) return;
    try {
        for (const id of ids) {
            await sbReq(`products?id=eq.${encodeURIComponent(id)}`, 'DELETE');
        }
        selectedProductIds.clear();
        document.querySelectorAll('.prod-row-checkbox').forEach(chk => {
            chk.checked = false;
        });
        const allChk = document.getElementById('bulkSelectAllProducts');
        if (allChk) allChk.checked = false;
        closeBulkEditModal();
        await loadProducts(currentProductsPage);
        updateBulkSelectionUi();
        showToast(`تم حذف ${ids.length} منتج بنجاح`);
    } catch (err) {
        showToast('تعذر حذف المنتجات المحددة');
    }
}

function openBulkEditModal() {
    const ids = Array.from(selectedProductIds);
    if (!ids.length) return;
    ensureBulkToolbarAndModal();

    const cats = (typeof allCategories !== 'undefined' && Array.isArray(allCategories) && allCategories.length)
        ? allCategories
        : (Array.isArray(window.state?.categories) ? window.state.categories : []);
    const brands = (typeof allBrands !== 'undefined' && Array.isArray(allBrands) && allBrands.length)
        ? allBrands
        : (Array.isArray(window.state?.brands) ? window.state.brands : []);
    const secs = (typeof allSections !== 'undefined' && Array.isArray(allSections) && allSections.length)
        ? allSections
        : (Array.isArray(window.state?.sections) ? window.state.sections : []);

    const catSel = document.getElementById('be_category_id');
    if (catSel) {
        catSel.innerHTML = '<option value="">-- عدم التغيير --</option>' +
            cats.map(c => `<option value="${escapeHtml(String(c.id))}">${escapeHtml(c.name_ar || '')}</option>`).join('');
    }
    const brSel = document.getElementById('be_brand_id');
    if (brSel) {
        brSel.innerHTML = '<option value="">-- عدم التغيير --</option>' +
            brands.map(b => `<option value="${escapeHtml(String(b.id))}">${escapeHtml(b.name_ar || '')}</option>`).join('');
    }
    const hsSel = document.getElementById('be_home_sections');
    if (hsSel) {
        hsSel.innerHTML = secs.map(s => `<option value="${escapeHtml(String(s.id))}">${escapeHtml(s.title_ar || '')}</option>`).join('');
    }

    document.getElementById('be_badge_text').value = '';
    document.getElementById('be_stock_quantity').value = '';
    document.getElementById('bulkModalCount').textContent = String(ids.length);
    document.getElementById('bulkEditProductsModal').style.display = 'flex';
}

function closeBulkEditModal() {
    const modal = document.getElementById('bulkEditProductsModal');
    if (modal) modal.style.display = 'none';
}

async function applyBulkEditProducts() {
    const ids = Array.from(selectedProductIds);
    if (!ids.length) return closeBulkEditModal();

    const catVal = (document.getElementById('be_category_id')?.value || '').trim();
    const brVal = (document.getElementById('be_brand_id')?.value || '').trim();
    const hsSel = document.getElementById('be_home_sections');
    const secVals = hsSel ? Array.from(hsSel.selectedOptions).map(o => o.value) : [];
    const badgeVal = (document.getElementById('be_badge_text')?.value || '').trim();
    const stockRaw = (document.getElementById('be_stock_quantity')?.value ?? '').trim();

    const patch = {};
    if (catVal) patch.category_id = catVal;
    if (brVal) patch.brand_id = brVal;
    if (secVals.length) patch.home_section_ids = secVals;
    if (badgeVal) patch.badge_text = badgeVal;
    if (stockRaw !== '') patch.stock_quantity = Math.max(0, parseInt(stockRaw, 10) || 0);

    if (!Object.keys(patch).length) {
        showToast('أدخل أو اختر حقلاً واحداً على الأقل للتعديل الجماعي');
        return;
    }

    try {
        for (const id of ids) {
            const path = `products?id=eq.${encodeURIComponent(id)}`;
            const changes = {...patch};
            if (badgeVal || secVals.length) {
                const {data} = await sbReq(path + '&select=tags,home_section_ids,updated_at');
                const current = data?.[0];
                if (!current) throw new Error('تعذر قراءة روابط المنتج');
                const merge = (old, added) => {
                    if (old != null && !Array.isArray(old)) throw new Error('تنسيق روابط المنتج غير معروف');
                    return [...new Set([...(old || []), ...added])];
                };
                if (badgeVal) changes.tags = merge(current.tags, badgeVal.split(/[,،;|]/).map(v=>v.trim()).filter(Boolean));
                if (secVals.length) changes.home_section_ids = merge(current.home_section_ids, secVals);
                const guard = current.updated_at ? '&updated_at=eq.' + encodeURIComponent(current.updated_at) : '';
                await sbReq(path + guard, 'PATCH', changes);
            } else {
                await sbReq(path, 'PATCH', changes);
            }
        }
        selectedProductIds.clear();
        document.querySelectorAll('.prod-row-checkbox').forEach(chk => {
            chk.checked = false;
        });
        const allChk = document.getElementById('bulkSelectAllProducts');
        if (allChk) allChk.checked = false;
        closeBulkEditModal();
        await loadProducts(currentProductsPage);
        updateBulkSelectionUi();
        showToast(`تم تحديث ${ids.length} منتج بنجاح`);
    } catch (err) {
        showToast('تعذر تطبيق التحرير الجماعي');
    }
}

let productSearchTimer;
let productRequestVersion = 0;

function scheduleProductSearch() {
    clearTimeout(productSearchTimer);
    productRequestVersion++;
    productSearchTimer = setTimeout(() => loadProducts(1), 300);
}

async function loadProducts(page = 1) {
    clearTimeout(productSearchTimer);
    const version = ++productRequestVersion;
    try {
        ensureBulkToolbarAndModal();
        currentProductsPage = Math.max(1, page);
        const from = (currentProductsPage - 1) * productsLimit;
        const to = from + productsLimit - 1;
        const q = (document.getElementById('p_search')?.value || '').trim().replace(/[%*,()"\\]/g, '');
        const term = encodeURIComponent(q);
        let path = `products?select=*&order=sku.asc.nullslast,name_ar.asc.nullslast,id.asc`;
        if (q) path += `&or=(name_ar.ilike.*${term}*,sku.ilike.*${term}*)`;
        const { data } = await sbReq(path, 'GET', null, { Range: `${from}-${to}` });
        if (version !== productRequestVersion) return;
        const list = Array.isArray(data) ? data : [];
        productsCacheById.clear();
        list.forEach(p => { if (p && p.id !== undefined) productsCacheById.set(String(p.id), p); });

        const pageInfo = document.getElementById('p_page_info');
        if (pageInfo) pageInfo.textContent = `صفحة ${currentProductsPage}`;
        const tableEl = document.getElementById('productsTable');
        if (!tableEl) return;

        if (!list.length) {
            tableEl.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:16px;color:#777">لا توجد منتجات مطابقة حالياً.</td></tr>';
            updateBulkSelectionUi();
            return;
        }

        tableEl.innerHTML = list.map(p => {
            const idStr = String(p.id || '');
            const checkedAttr = selectedProductIds.has(idStr) ? 'checked' : '';
            const rawThumb = (Array.isArray(p.gallery_images) && p.gallery_images[0]) || p.main_image_url || '';
            const thumb = typeof safeUrl === 'function' ? safeUrl(rawThumb) : rawThumb;
            const price = p.sale_price ?? p.base_price ?? 0;
            return `
              <tr>
                <td><input type="checkbox" class="prod-row-checkbox" value="${escapeHtml(idStr)}" ${checkedAttr} onchange="toggleProductSelection('${escapeHtml(idStr)}', this.checked)" /></td>
                <td><strong>${escapeHtml(p.name_ar || '-')}</strong></td>
                <td>${thumb ? `<img loading="lazy" decoding="async" class="prod-thumb" src="${escapeHtml(thumb)}" alt="" />` : '<span class="prod-empty-thumb">بدون</span>'}</td>
                <td><strong>${escapeHtml(price)}</strong></td>
                <td class="row-actions">
                  <button type="button" class="btn btn-outline" onclick="editProductById('${escapeHtml(idStr)}')">تعديل</button>
                  <button type="button" class="btn btn-danger" onclick="deleteRow('products','${escapeHtml(idStr)}',()=>loadProducts(currentProductsPage))">حذف</button>
                </td>
              </tr>
            `;
        }).join('');
        updateBulkSelectionUi();
    } catch (err) {
        if (version !== productRequestVersion) return;
        console.error('loadProducts error:', err);
        showToast(err.message || 'تعذر تحميل المنتجات');
    }
}

function changeProductsPage(delta) { loadProducts(currentProductsPage + delta); }

function editProductById(id) {
    const p = productsCacheById.get(String(id));
    if (!p) { showToast('تعذر العثور على بيانات المنتج'); return; }
    editProduct(p);
}

function editProduct(p) {
    const tags = document.getElementById('p_tags');
    tags.value = Array.isArray(p.tags) ? p.tags.join('، ') : p.tags || '';
    tags.dataset.original = tags.value;
    document.getElementById('p_id').value = p.id || '';
    document.getElementById('p_name_ar').value = p.name_ar || '';
    document.getElementById('p_name_en').value = p.name_en || '';
    document.getElementById('p_slug').value = p.slug || '';
    document.getElementById('p_sku').value = p.sku || '';
    document.getElementById('p_base_price').value = (p.base_price !== undefined && p.base_price !== null) ? p.base_price : '';
    document.getElementById('p_sale_price').value = (p.sale_price !== undefined && p.sale_price !== null) ? p.sale_price : '';
    document.getElementById('p_badge_text').value = p.badge_text || '';
    document.getElementById('p_stock_quantity').value = (p.stock_quantity !== undefined && p.stock_quantity !== null) ? p.stock_quantity : '';
    document.getElementById('p_category_id').value = p.category_id || '';
    document.getElementById('p_brand_id').value = p.brand_id || '';
    document.getElementById('p_description_ar').value = p.description_ar || '';
    document.getElementById('p_is_featured').value = String(Boolean(p.is_featured));
    document.getElementById('p_is_active').value = String(p.is_active !== false);

    const secSet = new Set((Array.isArray(p.home_section_ids) ? p.home_section_ids : []).map(String));
    const hsSel = document.getElementById('p_home_sections');
    if (hsSel) {
        Array.from(hsSel.options).forEach(opt => { opt.selected = secSet.has(String(opt.value)); });
    }

    prodGalleryImages = Array.isArray(p.gallery_images) ? p.gallery_images.filter(Boolean) : (p.main_image_url ? [p.main_image_url] : []);
    prodDescImages = Array.isArray(p.description_images) ? p.description_images.filter(Boolean) : [];
    prodVariants = Array.isArray(p.variants) ? [...p.variants] : [];
    resetVariantForm();
    renderProductMediaLists();
    renderVariantsUI(0);

    const cardTop = document.getElementById('tab-products')?.querySelector('.card');
    if (cardTop) cardTop.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function resetProductForm() {
    document.getElementById('p_tags').value = document.getElementById('p_tags').dataset.original = '';
    ['p_id', 'p_name_ar', 'p_name_en', 'p_slug', 'p_sku', 'p_base_price', 'p_sale_price', 'p_badge_text', 'p_description_ar', 'p_new_gallery_img', 'p_new_desc_img'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
    });
    document.getElementById('p_stock_quantity').value = 50;
    document.getElementById('p_category_id').value = '';
    document.getElementById('p_brand_id').value = '';
    document.getElementById('p_is_featured').value = 'false';
    document.getElementById('p_is_active').value = 'true';
    const hsSel = document.getElementById('p_home_sections');
    if (hsSel) {
        Array.from(hsSel.options).forEach(opt => { opt.selected = false; });
    }
    prodGalleryImages = [];
    prodDescImages = [];
    prodVariants = [];
    resetVariantForm();
    renderProductMediaLists();
    renderVariantsUI(0);
}

async function saveProduct() {
    const id = document.getElementById('p_id').value.trim();
    const nameAr = document.getElementById('p_name_ar').value.trim();
    const slug = document.getElementById('p_slug').value.trim();
    const basePriceText = document.getElementById('p_base_price').value.trim();
    const basePrice = Number(basePriceText);
    if (!nameAr) { showToast('أدخل اسم المنتج بالعربية'); return; }
    if (!slug) { showToast('أدخل الرابط المختصر للمنتج'); return; }
    if (!basePriceText || !Number.isFinite(basePrice) || basePrice < 0) {
        showToast('أدخل سعراً أساسياً صالحاً وغير سالب'); return;
    }
    const saleVal = document.getElementById('p_sale_price').value.trim();
    const hsSel = document.getElementById('p_home_sections');
    const selectedSectionIds = hsSel ? Array.from(hsSel.selectedOptions).map(o => o.value) : [];
    const resolvedMainImg = prodGalleryImages[0] || 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
    const payload = {
        name_ar: nameAr,
        name_en: document.getElementById('p_name_en').value.trim() || null,
        slug,
        sku: document.getElementById('p_sku').value.trim() || null,
        base_price: basePrice,
        sale_price: saleVal ? parseFloat(saleVal) : null,
        badge_text: document.getElementById('p_badge_text').value.trim() || null,
        description_ar: document.getElementById('p_description_ar').value.trim() || null,
        stock_quantity: parseInt(document.getElementById('p_stock_quantity').value || '0', 10),
        category_id: document.getElementById('p_category_id').value || null,
        brand_id: document.getElementById('p_brand_id').value || null,
        home_section_ids: selectedSectionIds,
        ...(document.getElementById('p_tags').value !== document.getElementById('p_tags').dataset.original ?
            { tags: document.getElementById('p_tags').value.split(/[,،]/).map(t => t.trim()).filter(Boolean) } : {}),
        main_image_url: resolvedMainImg,
        gallery_images: prodGalleryImages,
        description_images: prodDescImages,
        variants: prodVariants,
        has_variants: prodVariants.length > 0,
        is_featured: document.getElementById('p_is_featured').value === 'true',
        is_active: document.getElementById('p_is_active').value === 'true',
    };
    if (id) await sbReq(`products?id=eq.${encodeURIComponent(id)}`, 'PATCH', payload);
    else await sbReq('products', 'POST', payload);
    resetProductForm();
    await loadProducts(currentProductsPage);
    showToast('تم حفظ المنتج');
}

function parseCsvRowsStrict(text) {
    const rows = [];
    let row = [];
    let field = '';
    let inQuotes = false;

    for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        const next = text[i + 1];

        if (inQuotes) {
            if (ch === '"' && next === '"') {
                field += '"';
                i++;
            } else if (ch === '"') {
                inQuotes = false;
            } else {
                field += ch;
            }
        } else {
            if (ch === '"') {
                inQuotes = true;
            } else if (ch === ',') {
                row.push(field);
                field = '';
            } else if (ch === '\r' && next === '\n') {
                row.push(field);
                rows.push(row);
                row = [];
                field = '';
                i++;
            } else if (ch === '\n' || ch === '\r') {
                row.push(field);
                rows.push(row);
                row = [];
                field = '';
            } else {
                field += ch;
            }
        }
    }

    if (field.length > 0 || row.length > 0) {
        row.push(field);
        rows.push(row);
    }

    return rows;
}

function parseCsvLine(line) {
    const rows = parseCsvRowsStrict(line);
    return (rows[0] || []).map(cell => String(cell ?? '').trim());
}

function parseShopifyProductsCsv(csvText) {
    if (typeof csvText !== 'string' || !csvText.trim()) return [];

    const rows = parseCsvRowsStrict(csvText);
    if (rows.length < 2) return [];

    const headers = rows[0].map(h => String(h || '').replace(/^\uFEFF/, '').trim());
    const headerIndex = new Map();
    headers.forEach((h, i) => {
        if (h && !headerIndex.has(h.toLowerCase())) {
            headerIndex.set(h.toLowerCase(), i);
        }
    });

    const getCol = (row, ...candidates) => {
        for (const name of candidates) {
            const idx = headerIndex.get(String(name).toLowerCase());
            if (idx !== undefined && idx < row.length) {
                const val = String(row[idx] ?? '').trim();
                if (val !== '') return val;
            }
        }
        return '';
    };

    const isShopifyFormat =
        headerIndex.has('handle') ||
        (headerIndex.has('title') && (headerIndex.has('variant price') || headerIndex.has('body (html)')));

    if (!isShopifyFormat) return [];

    const normalizeUrl = (raw) => {
        const val = String(raw || '').trim();
        if (!val) return '';
        if (val.startsWith('//')) return `https:${val}`;
        return val;
    };

    const extractMediaFromHtml = (html) => {
        const images = [];
        const seen = new Set();
        const addMedia = (url) => {
            const clean = normalizeUrl(url);
            if (!clean) return;
            if (!/^https?:\/\//i.test(clean) && !clean.startsWith('/')) return;
            if (!seen.has(clean)) {
                seen.add(clean);
                images.push(clean);
            }
        };

        if (!html) return { text: '', images: [] };

        const imgTagRegex = /<img\b[^>]*>/gi;
        let match;
        while ((match = imgTagRegex.exec(html)) !== null) {
            const tag = match[0];
            const srcMatch =
                /\bsrc\s*=\s*["']([^"']+)["']/i.exec(tag) ||
                /\bdata-src\s*=\s*["']([^"']+)["']/i.exec(tag);
            if (srcMatch && srcMatch[1]) addMedia(srcMatch[1]);
        }

        const directUrlRegex = /https?:\/\/[^\s"'<>]+\.(?:png|jpe?g|webp|gif|svg|avif)(?:\?[^\s"'<>]*)?/gi;
        (html.match(directUrlRegex) || []).forEach(addMedia);

        let text = html
            .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
            .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
            .replace(/<br\s*\/?>/gi, '\n')
            .replace(/<\/(?:p|div|li|h[1-6]|tr)>/gi, '\n')
            .replace(/<[^>]+>/g, ' ');

        if (typeof document !== 'undefined') {
            const textarea = document.createElement('textarea');
            textarea.innerHTML = text;
            text = textarea.value;
        }

        text = text
            .replace(/[ \t]+\n/g, '\n')
            .replace(/\n{3,}/g, '\n\n')
            .replace(/[ \t]{2,}/g, ' ')
            .trim();

        return { text, images };
    };

    const parseNumberOrNull = (val) => {
        if (!val) return null;
        const cleaned = String(val).replace(/[^\d.-]/g, '');
        if (!cleaned) return null;
        const num = Number(cleaned);
        return Number.isFinite(num) ? num : null;
    };

    const toSlug = (str) =>
        String(str || '')
            .trim()
            .toLowerCase()
            .replace(/[^\p{L}\p{N}-]+/gu, '-')
            .replace(/^-+|-+$/g, '');

    const grouped = new Map();
    const order = [];

    for (let r = 1; r < rows.length; r++) {
        const row = rows[r];
        if (!row || row.every(cell => !String(cell || '').trim())) continue;

        const handle = getCol(row, 'Handle');
        const title = getCol(row, 'Title');
        const bodyHtml = getCol(row, 'Body (HTML)', 'Body HTML', 'Description');
        const vendor = getCol(row, 'Vendor', 'Brand');
        const category = getCol(row, 'Product Category', 'Type', 'Category');
        const tagsRaw = getCol(row, 'Tags');
        const published = getCol(row, 'Published');

        const opt1Name = getCol(row, 'Option1 Name');
        const opt1Val = getCol(row, 'Option1 Value');
        const opt2Name = getCol(row, 'Option2 Name');
        const opt2Val = getCol(row, 'Option2 Value');
        const opt3Name = getCol(row, 'Option3 Name');
        const opt3Val = getCol(row, 'Option3 Value');

        const sku = getCol(row, 'Variant SKU', 'SKU');
        const price = parseNumberOrNull(getCol(row, 'Variant Price', 'Price'));
        const compareAtPrice = parseNumberOrNull(getCol(row, 'Variant Compare At Price', 'Compare At Price'));
        const stock = parseNumberOrNull(getCol(row, 'Variant Inventory Qty', 'Inventory Qty', 'Stock'));
        const variantImage = normalizeUrl(getCol(row, 'Variant Image'));
        const rowImage = normalizeUrl(getCol(row, 'Image Src', 'Image'));
        const imagePos = parseNumberOrNull(getCol(row, 'Image Position')) || 999;

        const groupKey = handle || toSlug(title) || `row-${r}`;
        if (!grouped.has(groupKey)) {
            grouped.set(groupKey, {
                slug: handle || toSlug(title),
                name_ar: title,
                name_en: '',
                description_html: bodyHtml,
                description_ar: '',
                description_images: [],
                gallery_images: [],
                _gallerySet: new Set(),
                _galleryRanked: [],
                brand_name: vendor,
                category_name: category,
                category_type: getCol(row, 'Type'),
                category_id: getCol(row, 'category_id'),
                brand_id: getCol(row, 'brand_id'),
                home_section_ids: getCol(row, 'home_section_ids'),
                tags: [],
                is_active: published ? published.toLowerCase() !== 'false' : true,
                base_price: null,
                sale_price: null,
                sku: '',
                stock_quantity: null,
                variants: [],
                has_variants: false,
            });
            order.push(groupKey);
        }

        const prod = grouped.get(groupKey);
        if (!prod.name_ar && title) prod.name_ar = title;
        if (!prod.brand_name && vendor) prod.brand_name = vendor;
        if (!prod.category_name && category) prod.category_name = category;
        if (!prod.description_html && bodyHtml) prod.description_html = bodyHtml;

        if (tagsRaw) {
            const tagSet = new Set(prod.tags);
            tagsRaw.split(',').map(t => t.trim()).filter(Boolean).forEach(t => tagSet.add(t));
            prod.tags = Array.from(tagSet);
        }

        if (rowImage) prod._galleryRanked.push({ url: rowImage, pos: imagePos });
        if (variantImage && !prod._gallerySet.has(variantImage)) {
            prod._gallerySet.add(variantImage);
            prod.gallery_images.push(variantImage);
        }

        const optionPairs = [
            [opt1Name, opt1Val],
            [opt2Name, opt2Val],
            [opt3Name, opt3Val],
        ].filter(([, v]) => v && v.toLowerCase() !== 'default title');

        const variantName = optionPairs.map(([, v]) => v).join(' / ') || (opt1Val || '');
        const hasVariantData = Boolean(variantName || sku || price !== null || variantImage);

        if (hasVariantData) {
            const isDefaultOnly =
                optionPairs.length === 0 &&
                (!opt1Val || opt1Val.toLowerCase() === 'default title') &&
                prod.variants.length === 0;

            if (!isDefaultOnly) {
                const variantType = (opt1Name || '').toLowerCase().includes('color') || (opt1Name || '').includes('لون')
                    ? 'color'
                    : (opt1Name || '').toLowerCase().includes('size') || (opt1Name || '').includes('حجم')
                        ? 'size'
                        : 'other';

                prod.variants.push({
                    attribute_type: variantType,
                    option_name: variantName || sku || `خيار ${prod.variants.length + 1}`,
                    option_value: variantName || sku || `خيار ${prod.variants.length + 1}`,
                    sku: sku || '',
                    price: price !== null ? price : undefined,
                    ...(stock !== null ? { stock_quantity: stock } : {}),
                    image_url: variantImage || '',
                    options: Object.fromEntries(optionPairs.filter(([k]) => k)),
                });
                prod.has_variants = true;
            }
        }

        if (prod.base_price === null && price !== null) {
            prod.base_price = price;
            if (compareAtPrice !== null && compareAtPrice > price) {
                prod.sale_price = price;
                prod.base_price = compareAtPrice;
            }
        }
        if (!prod.sku && sku) prod.sku = sku;
        if (stock !== null) prod.stock_quantity = (prod.stock_quantity ?? 0) + stock;
    }

    const fallbackImg = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

    return order
        .map(key => {
            const prod = grouped.get(key);
            const parsedDesc = extractMediaFromHtml(prod.description_html);
            prod.description_ar = parsedDesc.text || null;
            prod.description_images = parsedDesc.images;

            prod._galleryRanked.sort((a, b) => a.pos - b.pos);
            const orderedGallery = [];
            const seenGallery = new Set();

            for (const item of prod._galleryRanked) {
                if (!seenGallery.has(item.url)) {
                    seenGallery.add(item.url);
                    orderedGallery.push(item.url);
                }
            }
            for (const img of prod.gallery_images) {
                if (!seenGallery.has(img)) {
                    seenGallery.add(img);
                    orderedGallery.push(img);
                }
            }
            prod.gallery_images = orderedGallery;
            prod.main_image_url = orderedGallery[0] || fallbackImg;

            if (prod.base_price === null && prod.variants.length) {
                const firstPrice = prod.variants.find(v => typeof v.price === 'number')?.price;
                if (typeof firstPrice === 'number') prod.base_price = firstPrice;
            }
            if (prod.base_price === null) prod.base_price = 0;

            delete prod.description_html;
            delete prod._gallerySet;
            delete prod._galleryRanked;

            return prod;
        })
        .filter(p => p.name_ar && p.slug);
}

function normalizeImportedRows(rawRows) {
    const mapByProductKey = new Map();
    for (const r of rawRows) {
        const nameAr = (r.name_ar || r.title_ar || r.name || r.title || r['الاسم'] || r['اسم المنتج'] || '').trim();
        if (!nameAr) continue;
        const sku = String(r.sku ?? r.code ?? r['SKU'] ?? r['الكود'] ?? '').trim();
        const slugBase = (r.slug || sku || nameAr).toLowerCase().replace(/[^\w\u0600-\u06FF-]+/g, '-').replace(/^-+|-+$/g, '');
        const key = r.slug || sku || slugBase || nameAr;
        if (!mapByProductKey.has(key)) {
            const basePrice = parseFloat(r.base_price || r.price || r.regular_price || r['السعر'] || '0') || 0;
            const saleRaw = r.sale_price || r.discount_price || r['سعر التخفيض'] || '';
            const salePrice = saleRaw !== '' ? parseFloat(saleRaw) : null;
            const mainImg = (r.main_image_url || r.image_url || r.image || r['الصورة'] || '').trim() || 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
            const gallery = Array.isArray(r.gallery_images)
                ? r.gallery_images.filter(Boolean)
                : (mainImg.startsWith('data:image/gif') ? [] : [mainImg]);
            const descImgs = Array.isArray(r.description_images) ? r.description_images.filter(Boolean) : [];
            mapByProductKey.set(key, {
                name_ar: nameAr,
                name_en: (r.name_en || r.title_en || '').trim() || null,
                slug: slugBase || `prod-${shortHash(String(key))}`,
                category_id: r.category_id,
                brand_id: r.brand_id,
                home_section_ids: r.home_section_ids,
                sku: sku || null,
                base_price: basePrice,
                sale_price: salePrice,
                badge_text: (r.badge_text || r.badge || r.tag || r['الوسم'] || '').trim() || null,
                description_ar: (r.description_ar || r.description || r['الوصف'] || '').trim() || null,
                stock_quantity: parseInt(r.stock_quantity ?? r.stock ?? r['المخزون'], 10),
                brand_name: (r.brand_name || r.vendor || r.brand || '').trim() || '',
                category_name: (r.category_name || r.category || r.type || '').trim() || '',
                main_image_url: gallery[0] || mainImg,
                gallery_images: gallery,
                description_images: descImgs,
                variants: [],
                has_variants: false,
                is_active: !/^(false|0)$/i.test(String(r.is_active).trim()),
            });
        }
        const prodObj = mapByProductKey.get(key);
        const vName = (r.variant_name || r.option_name || r.option_value || r.color || r.size || r.scent || r['المتغير'] || '').trim();
        if (vName) {
            prodObj.variants.push({
                attribute_type: (r.variant_type || r.attribute_type || 'other').trim(),
                option_name: vName,
                option_value: vName,
                badge_text: (r.variant_badge || r.v_badge || null),
                color_hex: (r.color_hex || r.variant_color || null),
                icon_url: (r.variant_icon || r.icon_url || null),
                image_url: (r.variant_image || r.image_url || prodObj.main_image_url || null),
                description_ar: (r.variant_description || r.v_desc || null),
                price: r.variant_price ? parseFloat(r.variant_price) : prodObj.base_price,
                stock_quantity: r.variant_stock ? parseInt(r.variant_stock, 10) : prodObj.stock_quantity,
            });
            prodObj.has_variants = true;
        } else if (Array.isArray(r.variants) && r.variants.length) {
            prodObj.variants = r.variants;
            prodObj.has_variants = true;
        }
    }
    return Array.from(mapByProductKey.values());
}

function importLookups() {
    const state = window.state || {};
    return {
        cats: typeof allCategories !== 'undefined' && allCategories?.length ? allCategories : state.categories || [],
        brands: typeof allBrands !== 'undefined' && allBrands?.length ? allBrands : state.brands || [],
        sections: typeof allSections !== 'undefined' && allSections?.length ? allSections : state.sections || [],
    };
}

function resolveImportLink(rows, value) {
    const key = String(value ?? '').trim().toLowerCase();
    if (!key) return null;
    const byId = rows.find(row => String(row.id).toLowerCase() === key);
    if (byId) return byId.id;
    const matches = rows.filter(row => ['slug', 'name_ar', 'name_en', 'title_ar', 'title_en']
        .some(field => String(row[field] ?? '').trim().toLowerCase() === key));
    return matches.length === 1 ? matches[0].id : null;
}

function importSections(raw, sections) {
    if (typeof raw === 'string' && raw.trim().startsWith('[')) {
        try { raw = JSON.parse(raw); } catch { return []; }
    }
    const values = Array.isArray(raw) ? raw : String(raw ?? '').split(/[,،;|]/);
    const ids = values.filter(v => String(v ?? '').trim()).map(v => resolveImportLink(sections, v));
    // Never replace an existing list with a partial match.
    return ids.every(Boolean) ? [...new Set(ids)] : [];
}

function hasImportStock(p) {
    return p.stock_quantity != null && String(p.stock_quantity).trim() !== '' &&
        Number.isInteger(Number(p.stock_quantity));
}

function productImportLinks(p, { cats, brands, sections }) {
    return {
        category: resolveImportLink(cats, p.category_id) ||
            resolveImportLink(cats, p.category_name) || resolveImportLink(cats, p.category_type),
        brand: resolveImportLink(brands, p.brand_id) || resolveImportLink(brands, p.brand_name),
        sections: importSections(p.home_section_ids, sections),
    };
}

function importWarnings(products) {
    const missing = products.filter(p => !hasImportStock(p)).length;
    const free = products.filter(p => p.is_active && (p.sale_price ?? p.base_price) === 0).length;
    const lookups = importLookups();
    const links = products.map(p => productImportLinks(p, lookups));
    const cats = links.filter(link => link.category).length;
    const brands = links.filter(link => link.brand).length;
    const sections = links.filter(link => link.sections.length).length;
    return [
        `المطابقة التلقائية من أصل ${products.length} منتج قبل اختيار القيم الافتراضية: الفئة ${cats}، البراند ${brands}، أقسام الرئيسية ${sections}.`,
        (cats < products.length || brands < products.length || sections < products.length) &&
            'ستبقى الروابط غير المطابقة دون تغيير ما لم تحدد فئة أو براند افتراضيًا.',
        missing && `لا تتوفر كمية لـ ${missing} منتج. سيبقى مخزون المنتج الحالي كما هو، وستُستخدم القيمة الافتراضية للمنتج الجديد.`,
        free && `راجع أسعار ${free} منتج مفعّل بسعر صفر في الملف قبل الاستيراد.`,
    ].filter(Boolean).join('\n');
}

function openImportMappingModal(products, fileName = '') {
    ensureBulkToolbarAndModal();
    pendingImportProducts = Array.isArray(products) ? products : [];

    const totalVariants = pendingImportProducts.reduce((sum, p) => sum + (Array.isArray(p.variants) ? p.variants.length : 0), 0);
    const totalDescImgs = pendingImportProducts.reduce((sum, p) => sum + (Array.isArray(p.description_images) ? p.description_images.length : 0), 0);

    const summaryEl = document.getElementById('importSummaryText');
    if (summaryEl) {
        summaryEl.textContent = `${fileName ? fileName + ' — ' : ''}${pendingImportProducts.length} منتج | ${totalVariants} متغير | ${totalDescImgs} صورة/أيقونة وصف`;
    }

    document.getElementById('importWarnings').textContent = importWarnings(pendingImportProducts);
    const gridEl = document.getElementById('importFieldsGrid');
    if (gridEl) {
        gridEl.innerHTML = IMPORTABLE_PRODUCT_FIELDS.map(f => `
            <label style="display:flex;align-items:center;gap:7px;padding:8px 10px;border:1px solid #e2e2e2;border-radius:8px;background:#fff;cursor:pointer;font-size:12.5px">
                <input type="checkbox" class="imp-field-chk" data-field="${escapeHtml(f.key)}" ${f.required ? 'checked disabled' : (f.defaultEnabled ? 'checked' : '')} />
                <span>${escapeHtml(f.label)}${f.required ? ' *' : ''}</span>
            </label>
        `).join('');
    }

    const { cats, brands } = importLookups();

    const catSel = document.getElementById('imp_fallback_category_id');
    if (catSel) {
        catSel.innerHTML = '<option value="">-- بدون فئة افتراضية --</option>' +
            cats.map(c => `<option value="${escapeHtml(String(c.id))}">${escapeHtml(c.name_ar || '')}</option>`).join('');
    }

    const brSel = document.getElementById('imp_fallback_brand_id');
    if (brSel) {
        brSel.innerHTML = '<option value="">-- بدون براند افتراضي --</option>' +
            brands.map(b => `<option value="${escapeHtml(String(b.id))}">${escapeHtml(b.name_ar || '')}</option>`).join('');
    }

    const previewEl = document.getElementById('importPreviewBox');
    if (previewEl) {
        const sample = pendingImportProducts.slice(0, 5);
        previewEl.innerHTML = sample.map(p => `
            <div style="padding:4px 0;border-bottom:1px dashed #ddd">
                <strong>${escapeHtml(p.name_ar)}</strong>
                <span style="color:#666">(${escapeHtml(p.slug)} — متغيرات: ${(p.variants || []).length} — صور وصف: ${(p.description_images || []).length})</span>
            </div>
        `).join('');
    }

    document.getElementById('importMappingModal').style.display = 'flex';
}

function closeImportMappingModal() {
    const modal = document.getElementById('importMappingModal');
    if (modal) modal.style.display = 'none';
    pendingImportProducts = [];
}

function toggleAllImportFields(enableAll) {
    document.querySelectorAll('.imp-field-chk').forEach(chk => {
        if (chk.disabled) return;
        const field = chk.dataset.field;
        if (enableAll) chk.checked = true;
        else {
            const def = IMPORTABLE_PRODUCT_FIELDS.find(f => f.key === field);
            chk.checked = field === 'is_featured' ? false : Boolean(def?.defaultEnabled);
        }
    });
}

function shortHash(str) {
    let h = 2166136261;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36).slice(0, 6);
}

function fitVarChar(val, maxLen = 100, keepHash = false) {
    const s = String(val ?? '').trim();
    if (!s) return '';
    const chars = Array.from(s);
    if (chars.length <= maxLen) return s;
    if (!keepHash) return chars.slice(0, maxLen).join('');
    const suffix = `-${shortHash(s)}`;
    return chars.slice(0, maxLen - suffix.length).join('') + suffix;
}

function sanitizeProductsForDb(products, enabledFields, fallbackCategoryId = null, fallbackBrandId = null) {
    const enabled = new Set(enabledFields);
    enabled.add('name_ar');
    enabled.add('slug');

    const fallbackImg = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

    const lookups = importLookups();
    return products.map(p => {
        const links = productImportLinks(p, lookups);
        const matchedCat = links.category || fallbackCategoryId;
        const matchedBrand = links.brand || fallbackBrandId;
        const matchedSections = links.sections;

        const firstVariantSku = Array.isArray(p.variants)
            ? String(p.variants.find(v => v && String(v.sku || '').trim())?.sku || '').trim()
            : '';
        const sku = String(p.sku ?? '').trim() || firstVariantSku;
        const slug = String(p.slug ?? '').trim() || `prod-${shortHash(sku || p.name_ar)}`;
        const rawSku = sku || slug;
        const safeSlug = fitVarChar(slug, 100, true);
        const safeSku = fitVarChar(rawSku, 100, true);

        const row = {
            name_ar: String(p.name_ar || '').trim(),
            slug: safeSlug,
        };

        if (enabled.has('sku')) row.sku = safeSku;
        if (enabled.has('name_en')) row.name_en = p.name_en ? fitVarChar(p.name_en, 100, false) : null;
        if (enabled.has('base_price')) row.base_price = Number.isFinite(Number(p.base_price)) ? Number(p.base_price) : 0;
        if (enabled.has('sale_price')) row.sale_price = (p.sale_price !== null && p.sale_price !== undefined && p.sale_price !== '') ? Number(p.sale_price) : null;
        if (enabled.has('badge_text')) row.badge_text = p.badge_text ? fitVarChar(p.badge_text, 100, false) : null;
        if (enabled.has('stock_quantity') && hasImportStock(p)) row.stock_quantity = Number(p.stock_quantity);
        if (enabled.has('description_ar')) row.description_ar = p.description_ar || null;
        if (enabled.has('category_id') && matchedCat) row.category_id = matchedCat;
        if (enabled.has('brand_id') && matchedBrand) row.brand_id = matchedBrand;
        if (enabled.has('home_section_ids') && matchedSections.length) row.home_section_ids = matchedSections;
        if (enabled.has('tags')) row.tags = Array.isArray(p.tags) ? p.tags : [];
        if (enabled.has('main_image_url')) {
            row.main_image_url = p.main_image_url || (Array.isArray(p.gallery_images) && p.gallery_images[0]) || fallbackImg;
        }
        if (enabled.has('gallery_images')) row.gallery_images = Array.isArray(p.gallery_images) ? p.gallery_images : [];
        if (enabled.has('description_images')) row.description_images = Array.isArray(p.description_images) ? p.description_images : [];
        if (enabled.has('variants')) row.variants = Array.isArray(p.variants) ? p.variants : [];
        if (enabled.has('has_variants')) {
            row.has_variants = enabled.has('variants')
                ? (Array.isArray(p.variants) && p.variants.length > 0)
                : Boolean(p.has_variants);
        }
        if (enabled.has('is_featured')) row.is_featured = Boolean(p.is_featured);
        if (enabled.has('is_active')) row.is_active = p.is_active !== undefined ? Boolean(p.is_active) : true;

        return row;
    });
}
async function confirmMappedImport() {
    if (!pendingImportProducts.length) {
        closeImportMappingModal();
        return;
    }

    const enabledFields = Array.from(document.querySelectorAll('.imp-field-chk'))
        .filter(chk => chk.checked)
        .map(chk => chk.dataset.field);

    const fallbackCategoryId = (document.getElementById('imp_fallback_category_id')?.value || '').trim() || null;
    const fallbackBrandId = (document.getElementById('imp_fallback_brand_id')?.value || '').trim() || null;

    const dbReady = sanitizeProductsForDb(pendingImportProducts, enabledFields, fallbackCategoryId, fallbackBrandId);
    const btn = document.getElementById('confirmImportBtn');
    if (btn) btn.disabled = true;

    let saved = 0;
    try {
        if (new Set(dbReady.map(row => row.slug)).size !== dbReady.length) {
            throw new Error('توجد روابط منتجات مكررة في الملف. راجع حقل slug.');
        }
        if (enabledFields.includes('sku') && new Set(dbReady.map(row => row.sku)).size !== dbReady.length) {
            throw new Error('توجد رموز SKU مكررة في الملف.');
        }
        // PostgREST requires identical keys within each bulk request.
        const groups = new Map();
        for (const row of dbReady) {
            const shape = Object.keys(row).join(',');
            if (!groups.has(shape)) groups.set(shape, []);
            groups.get(shape).push(row);
        }
        for (const rows of groups.values()) {
            for (let i = 0; i < rows.length; i += 100) {
                const batch = rows.slice(i, i + 100);
                await sbReq('products?on_conflict=slug', 'POST', batch, { Prefer: 'resolution=merge-duplicates,return=minimal' });
                saved += batch.length;
            }
        }
        const importedCount = dbReady.length;
        closeImportMappingModal();
        await loadProducts(1);
        showToast(`تم استيراد ${importedCount} منتج بنجاح`);
    } catch (err) {
        showToast(`تم حفظ ${saved} من ${dbReady.length}. توقف الاستيراد: ${err.message || 'تحقق من أعمدة الجدول'}`);
    } finally {
        if (btn) btn.disabled = false;
    }
}

async function handleImportFile(ev) {
    const file = ev.target.files && ev.target.files[0];
    ev.target.value = '';
    if (!file) return;
    try {
        const text = await file.text();
        let normalized = [];
        if (file.name.toLowerCase().endsWith('.json')) {
            const parsed = JSON.parse(text);
            const rawRows = Array.isArray(parsed) ? parsed : (parsed.items || parsed.products || []);
            normalized = normalizeImportedRows(rawRows);
        } else {
            const shopifyProducts = parseShopifyProductsCsv(text);
            if (shopifyProducts.length) {
                normalized = shopifyProducts;
            } else {
                const rows = parseCsvRowsStrict(text).filter(r => r.some(c => String(c || '').trim()));
                if (rows.length < 2) { showToast('الملف فارغ أو لا يحتوي على صفوف بيانات'); return; }
                const headers = rows[0].map(h => String(h || '').replace(/^\uFEFF/, '').trim());
                const rawRows = [];
                for (let i = 1; i < rows.length; i++) {
                    const vals = rows[i];
                    const obj = {};
                    headers.forEach((h, idx) => { obj[h] = vals[idx] ?? ''; });
                    rawRows.push(obj);
                }
                normalized = normalizeImportedRows(rawRows);
            }
        }
        if (!normalized.length) { showToast('تعذر العثور على منتجات صالحة في الملف'); return; }
        openImportMappingModal(normalized, file.name);
    } catch (err) {
        showToast('تعذر قراءة ملف الاستيراد: ' + (err && err.message ? err.message : 'ملف غير صالح'));
    }
}

async function exportProductsCsv() {
    const { data } = await sbReq('products?select=name_ar,name_en,slug,sku,base_price,sale_price,badge_text,stock_quantity,description_ar,main_image_url&limit=5000');
    const rows = Array.isArray(data) ? data : [];
    if (!rows.length) { showToast('لا توجد منتجات للتصدير'); return; }
    const cols = ['name_ar', 'name_en', 'slug', 'sku', 'base_price', 'sale_price', 'badge_text', 'stock_quantity', 'description_ar', 'main_image_url'];
    const csv = [cols.join(','), ...rows.map(r => cols.map(c => `"${String(r[c] ?? '').replace(/"/g, '""')}"`).join(','))].join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'ofra-products.csv';
    a.click();
}
