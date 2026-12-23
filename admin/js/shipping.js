(() => {
    'use strict';

    const governorates = [
        'أمانة العاصمة', 'صنعاء', 'عدن', 'تعز', 'إب', 'الحديدة', 'حضرموت',
        'ذمار', 'مأرب', 'عمران', 'صعدة', 'الضالع', 'لحج', 'أبين', 'شبوة',
        'المهرة', 'الجوف', 'ريمة', 'المحويت', 'حجة', 'البيضاء', 'سقطرى',
    ];
    let rows = [];
    let unknownRows = [];
    let selectedGovernorate = governorates[0];
    let editingAreaId = null;
    let loadedUpdatedAt = null;

    const fee = (value, fallback) => {
        const parsed = Number(value);
        return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
    };
    const active = value => value !== false && value !== 'false' && value !== 0;
    const fallbackFor = (name, settings) => name === 'صنعاء' || name === 'أمانة العاصمة'
        ? fee(settings.shipping_sanaa_yer ?? settings.sanaa_shipping_yer, 1500)
        : fee(settings.shipping_other_yer ?? settings.governorates_shipping_yer, 3500);
    const findRow = name => rows.find(row => row.governorate === name);
    const selectedRow = () => findRow(selectedGovernorate);

    function normalizeRows(raw, settings = {}) {
        const source = Array.isArray(raw) ? raw : [];
        unknownRows = source.filter(row => !row || !governorates.includes(String(row.governorate || row.name || '').trim()));
        rows = governorates.map(name => {
            const previous = source.find(row =>
                row && String(row.governorate || row.name || '').trim() === name
            ) || {};
            const areas = previous.areas || previous.districts || previous.zones || [];
            return {
                ...previous,
                governorate: name,
                fee_yer: fee(previous.fee_yer ?? previous.shipping_yer ?? previous.price, fallbackFor(name, settings)),
                is_active: active(previous.is_active),
                areas: Array.isArray(areas) ? areas.map((area, index) => ({
                    id: String(area.id || `shipping-${index}-${Date.now()}`),
                    name: String(area.name || area.title || area.district || '').trim(),
                    fee_yer: fee(area.fee_yer ?? area.shipping_yer ?? area.price, 0),
                    is_active: active(area.is_active),
                })).filter(area => area.name) : [],
            };
        });
    }

    function renderGovernorates() {
        const select = document.getElementById('shippingGovernorate');
        if (!select) return;
        select.innerHTML = rows.map(row =>
            `<option value="${escapeHtml(row.governorate)}">${escapeHtml(row.governorate)}${row.is_active ? '' : ' (معطّلة)'}</option>`
        ).join('');
        if (!findRow(selectedGovernorate)) selectedGovernorate = rows[0]?.governorate || governorates[0];
        select.value = selectedGovernorate;
        const row = selectedRow();
        document.getElementById('shippingGovernorateFee').value = row?.fee_yer ?? '';
        document.getElementById('shippingGovernorateActive').value = String(row?.is_active !== false);
        renderAreas();
    }

    function renderAreas() {
        const body = document.getElementById('shippingAreasTable');
        if (!body) return;
        const areas = selectedRow()?.areas || [];
        body.innerHTML = areas.map(area => `
            <tr>
                <td>${escapeHtml(area.name)}</td>
                <td>${escapeHtml(Number(area.fee_yer).toLocaleString())} ر.ي</td>
                <td>${area.is_active ? 'مفعّلة' : 'معطّلة'}</td>
                <td class="row-actions">
                    <button type="button" class="btn btn-outline" onclick="editShippingArea('${escapeHtml(area.id)}')">تعديل</button>
                    <button type="button" class="btn btn-danger" onclick="deleteShippingArea('${escapeHtml(area.id)}')">حذف</button>
                </td>
            </tr>
        `).join('') || '<tr><td colspan="4">لا توجد مناطق مضافة لهذه المحافظة.</td></tr>';
    }

    function selectShippingGovernorate(name) {
        selectedGovernorate = governorates.includes(name) ? name : governorates[0];
        cancelShippingAreaEdit();
        renderGovernorates();
    }

    async function loadShippingSettings() {
        const { data } = await sbReq(
            'store_settings?select=id,shipping_zones,social_links,sanaa_shipping_yer,governorates_shipping_yer,updated_at&order=updated_at.desc.nullslast&limit=1'
        );
        if (!Array.isArray(data) || !data[0]) throw new Error('تعذر تحميل إعدادات الشحن');
        loadedSettingsId = data[0].id;
        loadedUpdatedAt = data[0].updated_at || null;
        let shipping = data[0].shipping_zones;
        if (typeof shipping === 'string') {
            try { shipping = JSON.parse(shipping); } catch { shipping = []; }
        }
        if ((!Array.isArray(shipping) || !shipping.length) && data[0].social_links?.__shipping_zones) {
            shipping = data[0].social_links.__shipping_zones;
        }
        normalizeRows(shipping, data[0]);
        renderGovernorates();
    }

    function readGovernorateForm() {
        const row = selectedRow();
        if (!row) throw new Error('اختر محافظة صحيحة');
        const rawFee = document.getElementById('shippingGovernorateFee').value.trim();
        const nextFee = Number(rawFee);
        if (!rawFee || !Number.isFinite(nextFee) || nextFee < 0) {
            throw new Error('أدخل سعراً صحيحاً غير سالب بالريال اليمني');
        }
        row.fee_yer = nextFee;
        row.is_active = document.getElementById('shippingGovernorateActive').value === 'true';
    }

    async function persistShippingSettings() {
        if (loadedSettingsId == null) throw new Error('انتظر تحميل إعدادات المتجر');
        const latest = await sbReq(
            'store_settings?id=eq.' + encodeURIComponent(loadedSettingsId) + '&select=updated_at'
        );
        const current = latest.data?.[0];
        if (!current) throw new Error('تعذر قراءة إعدادات المتجر');
        if (loadedUpdatedAt && current.updated_at !== loadedUpdatedAt) {
            throw new Error('تغيّرت الإعدادات في جلسة أخرى. أعد فتح قسم الشحن قبل الحفظ');
        }
        const payload = {
            shipping_zones: [...rows, ...unknownRows],
            updated_at: new Date().toISOString(),
        };
        const guard = current.updated_at ? '&updated_at=eq.' + encodeURIComponent(current.updated_at) : '';
        const { data } = await sbReq(
            'store_settings?id=eq.' + encodeURIComponent(loadedSettingsId) + guard,
            'PATCH',
            payload,
            { Prefer: 'return=representation' }
        );
        if (!Array.isArray(data) || !data.length) throw new Error('لم يتم حفظ إعدادات الشحن');
        loadedUpdatedAt = data[0].updated_at || payload.updated_at;
        showToast('تم حفظ إعدادات مناطق وأسعار الشحن');
    }

    async function saveShippingGovernorate() {
        try {
            readGovernorateForm();
            await persistShippingSettings();
            renderGovernorates();
        } catch (error) {
            showToast(error.message || 'تعذر حفظ سعر المحافظة', true);
        }
    }

    function cancelShippingAreaEdit() {
        editingAreaId = null;
        document.getElementById('shippingAreaName').value = '';
        document.getElementById('shippingAreaFee').value = '';
        document.getElementById('shippingAreaActive').value = 'true';
        document.getElementById('saveShippingAreaButton').textContent = 'إضافة المنطقة';
    }

    function editShippingArea(id) {
        const area = (selectedRow()?.areas || []).find(item => item.id === id);
        if (!area) return showToast('تعذر العثور على المنطقة', true);
        editingAreaId = area.id;
        document.getElementById('shippingAreaName').value = area.name;
        document.getElementById('shippingAreaFee').value = area.fee_yer;
        document.getElementById('shippingAreaActive').value = String(area.is_active);
        document.getElementById('saveShippingAreaButton').textContent = 'حفظ تعديل المنطقة';
    }

    async function saveShippingArea() {
        try {
            const name = document.getElementById('shippingAreaName').value.trim();
            const rawFee = document.getElementById('shippingAreaFee').value.trim();
            const amount = Number(rawFee);
            if (!name || name.length > 120 || !rawFee || !Number.isFinite(amount) || amount < 0) {
                throw new Error('أدخل اسم منطقة وسعراً صحيحاً غير سالب');
            }
            const row = selectedRow();
            if (!row || row.is_active === false) throw new Error('فعّل المحافظة أولاً لإضافة مناطقها');
            const area = {
                id: editingAreaId || (window.crypto?.randomUUID?.() || `area-${Date.now()}-${Math.random().toString(36).slice(2)}`),
                name,
                fee_yer: amount,
                is_active: document.getElementById('shippingAreaActive').value === 'true',
            };
            const index = row.areas.findIndex(item => item.id === editingAreaId);
            if (index >= 0) row.areas[index] = area;
            else row.areas.push(area);
            await persistShippingSettings();
            cancelShippingAreaEdit();
            renderAreas();
        } catch (error) {
            showToast(error.message || 'تعذر حفظ المنطقة', true);
        }
    }

    async function deleteShippingArea(id) {
        const row = selectedRow();
        if (!row) return;
        const previous = row.areas;
        row.areas = previous.filter(area => area.id !== id);
        try {
            await persistShippingSettings();
            if (editingAreaId === id) cancelShippingAreaEdit();
            renderAreas();
        } catch (error) {
            row.areas = previous;
            showToast(error.message || 'تعذر حذف المنطقة', true);
        }
    }

    window.loadShippingSettings = loadShippingSettings;
    window.selectShippingGovernorate = selectShippingGovernorate;
    window.saveShippingGovernorate = saveShippingGovernorate;
    window.persistShippingSettings = persistShippingSettings;
    window.saveShippingArea = saveShippingArea;
    window.editShippingArea = editShippingArea;
    window.deleteShippingArea = deleteShippingArea;
    window.cancelShippingAreaEdit = cancelShippingAreaEdit;
})();
