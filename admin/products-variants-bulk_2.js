// إدارة الوسائط والمتغيرات والعمليات الجماعية للمنتجات - مفصول من products.js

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
