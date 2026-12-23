(() => {
    'use strict';

    const governorates = [
        'أمانة العاصمة', 'صنعاء', 'عدن', 'تعز', 'إب', 'الحديدة', 'حضرموت',
        'ذمار', 'مأرب', 'عمران', 'صعدة', 'الضالع', 'لحج', 'أبين', 'شبوة',
        'المهرة', 'الجوف', 'ريمة', 'المحويت', 'حجة', 'البيضاء', 'سقطرى',
    ];
    let rows = [];
    let unknownRows = [];
    let loadedSettingsId = null;
    let selectedGovernorate = (() => {
        try {
            return sessionStorage.getItem('ofra.shippingGovernorate') || governorates[0];
        } catch (_) {
            return governorates[0];
        }
    })();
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
    const shippingQuery = id => 'store_settings?id=eq.' + encodeURIComponent(id) +
        '&select=id,shipping_zones,social_links,sanaa_shipping_yer,governorates_shipping_yer,updated_at';

    function setShippingStatus(message, failed = false, error = null) {
        const status = document.getElementById('shippingStatus');
        if (status) {
            status.hidden = false;
            status.textContent = message;
            status.style.color = failed ? '#b42318' : '#16794b';
        }
        if (failed) {
            console.error('[shipping settings]', message, error || '');
            showToast(message, true);
        } else {
            console.info('[shipping settings]', message);
            showToast(message);
        }
    }

    function reportShippingError(message, error) {
        const details = error?.details?.message || error?.message || String(error);
        setShippingStatus(`${message}: ${details}`, true, error);
    }

    function parseShippingSettings(settings) {
        let shipping = settings.shipping_zones;
        if (typeof shipping === 'string') {
            try { shipping = JSON.parse(shipping); } catch { shipping = []; }
        }
        if ((!Array.isArray(shipping) || !shipping.length) && settings.social_links?.__shipping_zones) {
            shipping = settings.social_links.__shipping_zones;
        }
        return shipping;
    }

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
        try {
            sessionStorage.setItem('ofra.shippingGovernorate', selectedGovernorate);
        } catch (_) { }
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
                    <button type="button" class="btn btn-outline" onclick="toggleShippingArea('${escapeHtml(area.id)}')">${area.is_active ? 'تعطيل' : 'تفعيل'}</button>
                    <button type="button" class="btn btn-danger" onclick="deleteShippingArea('${escapeHtml(area.id)}')">حذف</button>
                </td>
            </tr>
        `).join('') || '<tr><td colspan="4">لا توجد مناطق مضافة لهذه المحافظة.</td></tr>';
    }

    function selectShippingGovernorate(name) {
        selectedGovernorate = governorates.includes(name) ? name : governorates[0];
        try {
            sessionStorage.setItem('ofra.shippingGovernorate', selectedGovernorate);
        } catch (_) { }
        cancelShippingAreaEdit();
        renderGovernorates();
    }

    async function loadShippingSettings() {
        try {
            const { data } = await sbReq(
                'store_settings?select=id,shipping_zones,social_links,sanaa_shipping_yer,governorates_shipping_yer,updated_at&order=updated_at.desc.nullslast&limit=1'
            );
            if (!Array.isArray(data) || !data[0]) throw new Error('تعذر تحميل إعدادات الشحن');
            loadedSettingsId = data[0].id;
            loadedUpdatedAt = data[0].updated_at || null;
            normalizeRows(parseShippingSettings(data[0]), data[0]);
            renderGovernorates();
            return data[0];
        } catch (error) {
            reportShippingError('تعذر تحميل إعدادات الشحن', error);
            throw error;
        }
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

    async function writeShippingSettings() {
        if (loadedSettingsId == null) throw new Error('انتظر تحميل إعدادات المتجر');
        const latest = await sbReq(
            shippingQuery(loadedSettingsId)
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
        const refreshed = await sbReq(shippingQuery(loadedSettingsId));
        if (!Array.isArray(refreshed.data) || !refreshed.data[0]) {
            throw new Error('تم إرسال الحفظ لكن تعذرت إعادة قراءة إعدادات الشحن للتحقق منه');
        }
        loadedSettingsId = refreshed.data[0].id;
        loadedUpdatedAt = refreshed.data[0].updated_at || data[0].updated_at || payload.updated_at;
        normalizeRows(parseShippingSettings(refreshed.data[0]), refreshed.data[0]);
        renderGovernorates();
        return true;
    }

    async function persistShippingSettings() {
        try {
            readGovernorateForm();
            await writeShippingSettings();
            setShippingStatus('تم حفظ إعدادات مناطق وأسعار الشحن والتحقق منها بإعادة القراءة.');
            return true;
        } catch (error) {
            reportShippingError('تعذر حفظ إعدادات الشحن', error);
            return false;
        }
    }

    async function saveShippingGovernorate() {
        try {
            readGovernorateForm();
            await writeShippingSettings();
            setShippingStatus('تم حفظ سعر المحافظة والتحقق منه.');
        } catch (error) {
            reportShippingError('تعذر حفظ سعر المحافظة', error);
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
            const previous = row.areas.slice();
            if (index >= 0) row.areas[index] = area;
            else row.areas.push(area);
            try {
                await writeShippingSettings();
            } catch (error) {
                row.areas = previous;
                renderAreas();
                throw error;
            }
            cancelShippingAreaEdit();
            renderAreas();
            setShippingStatus('تم حفظ المنطقة والتحقق منها بإعادة القراءة.');
        } catch (error) {
            reportShippingError('تعذر حفظ المنطقة', error);
        }
    }

    async function toggleShippingArea(id) {
        const row = selectedRow();
        const area = row?.areas.find(item => item.id === id);
        if (!row || !area) return reportShippingError('تعذر العثور على المنطقة', new Error(id));
        const wasActive = area.is_active;
        area.is_active = !wasActive;
        try {
            await writeShippingSettings();
            renderAreas();
            setShippingStatus(area.is_active ? 'تم تفعيل المنطقة.' : 'تم تعطيل المنطقة.');
        } catch (error) {
            area.is_active = wasActive;
            renderAreas();
            reportShippingError('تعذر تغيير حالة المنطقة', error);
        }
    }

    async function deleteShippingArea(id) {
        const row = selectedRow();
        if (!row) return;
        const previous = row.areas;
        row.areas = previous.filter(area => area.id !== id);
        try {
            await writeShippingSettings();
            if (editingAreaId === id) cancelShippingAreaEdit();
            renderAreas();
            setShippingStatus('تم حذف المنطقة والتحقق من الإعدادات المحفوظة.');
        } catch (error) {
            row.areas = previous;
            reportShippingError('تعذر حذف المنطقة', error);
        }
    }

    window.loadShippingSettings = loadShippingSettings;
    window.selectShippingGovernorate = selectShippingGovernorate;
    window.saveShippingGovernorate = saveShippingGovernorate;
    window.persistShippingSettings = persistShippingSettings;
    window.saveShippingArea = saveShippingArea;
    window.editShippingArea = editShippingArea;
    window.toggleShippingArea = toggleShippingArea;
    window.deleteShippingArea = deleteShippingArea;
    window.cancelShippingAreaEdit = cancelShippingAreaEdit;
})();
