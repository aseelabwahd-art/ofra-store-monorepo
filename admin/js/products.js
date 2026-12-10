let currentProductsPage = 1;
const productsLimit = 20;
let prodGalleryImages = [];
let prodDescImages = [];
let prodVariants = [];
let editingVariantIndex = -1;
let productsCacheById = new Map();

function syncProductSelectors() {
    const catSel = document.getElementById('p_category_id');
    if (catSel && Array.isArray(allCategories)) {
        const cur = catSel.value;
        catSel.innerHTML = '<option value="">-- اختر الفئة --</option>' +
            allCategories.map(c => `<option value="${c.id}">${c.name_ar}</option>`).join('');
        if (cur) catSel.value = cur;
    }
    const brSel = document.getElementById('p_brand_id');
    if (brSel && Array.isArray(allBrands)) {
        const cur = brSel.value;
        brSel.innerHTML = '<option value="">-- اختر البراند --</option>' +
            allBrands.map(b => `<option value="${b.id}">${b.name_ar}</option>`).join('');
        if (cur) brSel.value = cur;
    }
    const hsSel = document.getElementById('p_home_sections');
    if (hsSel && Array.isArray(allSections)) {
        const selectedSet = new Set(Array.from(hsSel.selectedOptions).map(o => String(o.value)));
        hsSel.innerHTML = allSections.map(s => `<option value="${s.id}">${s.title_ar}</option>`).join('');
        Array.from(hsSel.options).forEach(opt => { opt.selected = selectedSet.has(String(opt.value)); });
    }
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
      <span class="badge">صورة ${i + 1}: ${img.slice(0, 28)}... <a href="#" onclick="event.preventDefault();prodGalleryImages.splice(${i},1);renderProductMediaLists()">✕</a></span>
    `).join('');
    }
    if (descEl) {
        descEl.innerHTML = prodDescImages.map((img, i) => `
      <span class="badge">وصف ${i + 1}: ${img.slice(0, 28)}... <a href="#" onclick="event.preventDefault();prodDescImages.splice(${i},1);renderProductMediaLists()">✕</a></span>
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
    box.innerHTML = `
    ${v.image_url ? `<img src="${v.image_url}" alt="" style="width:64px;height:64px;object-fit:cover;border-radius:8px;border:1px solid #ddd" />` : ''}
    <div>
      <div><strong>${v.option_name}</strong> ${v.badge_text ? `<span class="badge">${v.badge_text}</span>` : ''}</div>
      <div style="font-size:12.5px;color:#555;margin-top:4px">${v.description_ar || 'لا يوجد وصف خاص بهذا المتغير'}</div>
    </div>
  `;
}

function renderVariantsUI(activeIdx = 0) {
    document.getElementById('v_selector_chips').innerHTML = prodVariants.map((v, idx) => `
    <button type="button" class="file-pick-btn" onclick="selectVariantPreview(${idx})">
      <span style="display:inline-block;width:12px;height:12px;border-radius:50%;background:${v.color_hex || '#c6a15b'};vertical-align:middle;margin-left:4px"></span>
      ${v.icon_url ? `<img src="${v.icon_url}" alt="" style="width:16px;height:16px;object-fit:contain;vertical-align:middle;margin-left:4px" />` : ''}
      <span>${v.option_name}</span>
    </button>
  `).join('');
    document.getElementById('variantsTable').innerHTML = prodVariants.map((v, idx) => `
    <tr>
      <td>${v.option_name}</td>
      <td>${v.attribute_type}</td>
      <td>${v.badge_text || '-'}</td>
      <td>${v.price ?? '-'}</td>
      <td class="row-actions">
        <button type="button" class="btn btn-outline" onclick="editVariantAt(${idx})">تعديل</button>
        <button type="button" class="btn btn-danger" onclick="prodVariants.splice(${idx},1);renderVariantsUI(0)">حذف</button>
      </td>
    </tr>
  `).join('');
    if (prodVariants.length > 0) selectVariantPreview(Math.max(0, Math.min(activeIdx, prodVariants.length - 1)));
    else document.getElementById('v_active_preview').style.display = 'none';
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

async function loadProducts(page = 1) {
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
    tableEl.innerHTML = list.map(p => {
        const thumb = (Array.isArray(p.gallery_images) && p.gallery_images[0]) || p.main_image_url || '';
        const price = p.sale_price ?? p.base_price ?? 0;
        return `
      <tr>
        <td><strong>${p.name_ar || '-'}</strong></td>
        <td>${thumb ? `<img class="prod-thumb" src="${thumb}" alt="" />` : '<span class="prod-empty-thumb">بدون</span>'}</td>
        <td><strong>${price}</strong></td>
        <td class="row-actions">
          <button type="button" class="btn btn-outline" onclick="editProductById('${String(p.id)}')">تعديل</button>
          <button type="button" class="btn btn-danger" onclick="deleteRow('products','${p.id}',()=>loadProducts(currentProductsPage))">حذف</button>
        </td>
      </tr>
    `;
    }).join('');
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
        main_image_url: prodGalleryImages[0] || null,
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
            const mainImg = (r.main_image_url || r.image_url || r.image || r['الصورة'] || '').trim() || null;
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
                gallery_images: mainImg ? [mainImg] : [],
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

async function loadCoupons() {
    const { data } = await sbReq('coupons?select=*&order=created_at.desc.nullslast');
    const tableEl = document.getElementById('couponsTable');
    if (!tableEl) return;
    tableEl.innerHTML = (data || []).map(c => `
    <tr>
      <td><strong>${c.code}</strong></td>
      <td>${c.discount_type === 'percent' ? 'نسبة %' : 'مبلغ ر.ي'}</td>
      <td>${c.discount_value}</td>
      <td>${c.used_count ?? 0}</td>
      <td>${c.is_active ? 'فعال' : 'متوقف'}</td>
      <td><button class="btn btn-danger" onclick="deleteRow('coupons','${c.id}',loadCoupons)">حذف</button></td>
    </tr>
  `).join('');
}

async function addCoupon() {
    const maxVal = document.getElementById('cp_max_discount_yer').value.trim();
    const limitVal = document.getElementById('cp_usage_limit').value.trim();
    await sbReq('coupons', 'POST', {
        code: document.getElementById('cp_code').value.trim().toUpperCase(),
        discount_type: document.getElementById('cp_discount_type').value,
        discount_value: parseFloat(document.getElementById('cp_discount_value').value || '0'),
        min_subtotal_yer: parseFloat(document.getElementById('cp_min_subtotal_yer').value || '0'),
        max_discount_yer: maxVal ? parseFloat(maxVal) : null,
        usage_limit: limitVal ? parseInt(limitVal, 10) : null,
        is_active: true,
    });
    await loadCoupons();
    showToast('تمت إضافة كود الخصم');
}