let currentProductsPage = 1;
const productsLimit = 20;
let prodGalleryImages = [];
let prodDescImages = [];
let prodVariants = [];
let editingVariantIndex = -1;
let productsCacheById = new Map();
let selectedProductIds = new Set();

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
            selectedProductIds.delete(id);
        }
        await loadProducts(currentProductsPage);
        updateBulkSelectionUi();
        showToast(`تم حذف ${ids.length} منتج بنجاح`);
    } catch (err) {
        showToast('تعذر حذف بعض المنتجات المحددة');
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
            await sbReq(`products?id=eq.${encodeURIComponent(id)}`, 'PATCH', patch);
        }
        closeBulkEditModal();
        await loadProducts(currentProductsPage);
        updateBulkSelectionUi();
        showToast(`تم تحديث ${ids.length} منتج بنجاح`);
    } catch (err) {
        showToast('تعذر تطبيق التحرير الجماعي');
    }
}

async function loadProducts(page = 1) {
    try {
        ensureBulkToolbarAndModal();
        currentProductsPage = Math.max(1, page);
        const from = (currentProductsPage - 1) * productsLimit;
        const to = from + productsLimit - 1;
        const q = (document.getElementById('p_search')?.value || '').trim().replace(/[%*,]/g, '');
        let path = `products?select=*&order=sku.asc.nullslast,name_ar.asc.nullslast`;
        if (q) path += `&or=(name_ar.ilike.*${q}*,sku.ilike.*${q}*)`;
        const { data } = await sbReq(path, 'GET', null, { Range: `${from}-${to}` });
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
                <td>${thumb ? `<img class="prod-thumb" src="${escapeHtml(thumb)}" alt="" />` : '<span class="prod-empty-thumb">بدون</span>'}</td>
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
        console.error('loadProducts error:', err);
    }
}

function changeProductsPage(delta) { loadProducts(currentProductsPage + delta); }

function editProductById(id) {
    const p = productsCacheById.get(String(id));
    if (!p) { showToast('تعذر العثور على بيانات المنتج'); return; }
    editProduct(p);
}

function editProduct(p) {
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
    ['p_id', 'p_name_ar', 'p_name_en', 'p_slug', 'p_sku', 'p_base_price', 'p_sale_price', 'p_badge_text', 'p_description_ar', 'p_new_gallery_img', 'p_new_desc_img'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
    });
    document.getElementById('p_stock_quantity').value = 50;
    document.getElementById('p_category_id').value = '';
    document.getElementById('p_brand_id').value = '';
    document.getElementById('p_is_featured').value = 'false';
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
    const saleVal = document.getElementById('p_sale_price').value.trim();
    const hsSel = document.getElementById('p_home_sections');
    const selectedSectionIds = hsSel ? Array.from(hsSel.selectedOptions).map(o => o.value) : [];
    const resolvedMainImg = prodGalleryImages[0] || 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
    const payload = {
        name_ar: document.getElementById('p_name_ar').value.trim(),
        name_en: document.getElementById('p_name_en').value.trim() || null,
        slug: document.getElementById('p_slug').value.trim(),
        sku: document.getElementById('p_sku').value.trim() || null,
        base_price: parseFloat(document.getElementById('p_base_price').value || '0'),
        sale_price: saleVal ? parseFloat(saleVal) : null,
        badge_text: document.getElementById('p_badge_text').value.trim() || null,
        description_ar: document.getElementById('p_description_ar').value.trim() || null,
        stock_quantity: parseInt(document.getElementById('p_stock_quantity').value || '0', 10),
        category_id: document.getElementById('p_category_id').value || null,
        brand_id: document.getElementById('p_brand_id').value || null,
        home_section_ids: selectedSectionIds,
        main_image_url: resolvedMainImg,
        gallery_images: prodGalleryImages,
        description_images: prodDescImages,
        variants: prodVariants,
        has_variants: prodVariants.length > 0,
        is_featured: document.getElementById('p_is_featured').value === 'true',
        is_active: true,
    };
    if (id) await sbReq(`products?id=eq.${encodeURIComponent(id)}`, 'PATCH', payload);
    else await sbReq('products', 'POST', payload);
    resetProductForm();
    await loadProducts(currentProductsPage);
    showToast('تم حفظ المنتج');
}

function parseCsvLine(line) {
    const out = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
            if (inQuotes && line[i + 1] === '"') { cur += '"'; i++; }
            else inQuotes = !inQuotes;
        } else if (ch === ',' && !inQuotes) {
            out.push(cur.trim());
            cur = '';
        } else {
            cur += ch;
        }
    }
    out.push(cur.trim());
    return out;
}

function normalizeImportedRows(rawRows) {
    const mapByProductKey = new Map();
    for (const r of rawRows) {
        const nameAr = (r.name_ar || r.title_ar || r.name || r.title || r['الاسم'] || r['اسم المنتج'] || '').trim();
        if (!nameAr) continue;
        const sku = (r.sku || r.code || r['SKU'] || r['الكود'] || '').trim();
        const slugBase = (r.slug || sku || nameAr).toLowerCase().replace(/[^\w\u0600-\u06FF-]+/g, '-').replace(/^-+|-+$/g, '');
        const key = sku || slugBase;
        if (!mapByProductKey.has(key)) {
            const basePrice = parseFloat(r.base_price || r.price || r.regular_price || r['السعر'] || '0') || 0;
            const saleRaw = r.sale_price || r.discount_price || r['سعر التخفيض'] || '';
            const salePrice = saleRaw !== '' ? parseFloat(saleRaw) : null;
            const mainImg = (r.main_image_url || r.image_url || r.image || r['الصورة'] || '').trim() || 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
            mapByProductKey.set(key, {
                name_ar: nameAr,
                name_en: (r.name_en || r.title_en || '').trim() || null,
                slug: slugBase || `prod-${Date.now()}`,
                sku: sku || null,
                base_price: basePrice,
                sale_price: salePrice,
                badge_text: (r.badge_text || r.badge || r.tag || r['الوسم'] || '').trim() || null,
                description_ar: (r.description_ar || r.description || r['الوصف'] || '').trim() || null,
                stock_quantity: parseInt(r.stock_quantity || r.stock || r['المخزون'] || '50', 10) || 50,
                main_image_url: mainImg,
                gallery_images: mainImg.startsWith('data:image/gif') ? [] : [mainImg],
                description_images: [],
                variants: [],
                has_variants: false,
                is_active: true,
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

async function handleImportFile(ev) {
    const file = ev.target.files && ev.target.files[0];
    ev.target.value = '';
    if (!file) return;
    try {
        const text = await file.text();
        let rawRows = [];
        if (file.name.toLowerCase().endsWith('.json')) {
            const parsed = JSON.parse(text);
            rawRows = Array.isArray(parsed) ? parsed : (parsed.items || parsed.products || []);
        } else {
            const lines = text.split(/\r?\n/).filter(l => l.trim());
            if (lines.length < 2) { showToast('الملف فارغ أو لا يحتوي على صفوف بيانات'); return; }
            const headers = parseCsvLine(lines[0]);
            for (let i = 1; i < lines.length; i++) {
                const vals = parseCsvLine(lines[i]);
                const obj = {};
                headers.forEach((h, idx) => { obj[h] = vals[idx] ?? ''; });
                rawRows.push(obj);
            }
        }
        const normalized = normalizeImportedRows(rawRows);
        if (!normalized.length) { showToast('تعذر العثور على منتجات صالحة في الملف'); return; }
        const chunkSize = 100;
        for (let i = 0; i < normalized.length; i += chunkSize) {
            const batch = normalized.slice(i, i + chunkSize);
            await sbReq('products?on_conflict=slug', 'POST', batch, { Prefer: 'resolution=merge-duplicates,return=minimal' });
        }
        await loadProducts(1);
        showToast(`تم استيراد وتحليل ${normalized.length} منتج بنجاح`);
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
