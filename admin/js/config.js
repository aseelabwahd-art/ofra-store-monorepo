let SB_URL = localStorage.getItem('ofra_sb_url') || '';
let SB_KEY = localStorage.getItem('ofra_sb_key') || '';
let SB_BUCKET = localStorage.getItem('ofra_sb_bucket') || 'store-media';
let pendingTargetInputId = null;

document.getElementById('sbUrl').value = SB_URL;
document.getElementById('sbKey').value = SB_KEY;
document.getElementById('sbBucket').value = SB_BUCKET;

function saveConnectionAndLoad() {
    SB_URL = document.getElementById('sbUrl').value.trim().replace(/\/+$/, '').replace(/\/rest\/v1$/i, '');
    SB_KEY = document.getElementById('sbKey').value.trim();
    SB_BUCKET = (document.getElementById('sbBucket').value.trim() || 'store-media');
    localStorage.setItem('ofra_sb_url', SB_URL);
    localStorage.setItem('ofra_sb_key', SB_KEY);
    localStorage.setItem('ofra_sb_bucket', SB_BUCKET);
    loadAllData();
}

function pickMediaFile(targetInputId, acceptTypes = 'image/*,video/*') {
    pendingTargetInputId = targetInputId;
    const picker = document.getElementById('hiddenFilePicker');
    picker.value = '';
    picker.accept = acceptTypes;
    picker.click();
}

document.getElementById('hiddenFilePicker').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file || !pendingTargetInputId) return;
    const targetId = pendingTargetInputId;
    pendingTargetInputId = null;

    if (SB_URL && SB_KEY) {
        try {
            showToast('جاري رفع الملف إلى التخزين...');
            const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
            const filePath = `uploads/${Date.now()}_${safeName}`;
            const upRes = await fetch(`${SB_URL}/storage/v1/object/${encodeURIComponent(SB_BUCKET)}/${filePath}`, {
                method: 'POST',
                headers: {
                    apikey: SB_KEY,
                    Authorization: `Bearer ${SB_KEY}`,
                    'Content-Type': file.type || 'application/octet-stream',
                    'x-upsert': 'true',
                },
                body: file,
            });
            if (upRes.ok) {
                const publicUrl = `${SB_URL}/storage/v1/object/public/${encodeURIComponent(SB_BUCKET)}/${filePath}`;
                document.getElementById(targetId).value = publicUrl;
                if (typeof renderFooterPreview === 'function') renderFooterPreview();
                showToast('تم رفع الملف وحفظ رابطه');
                return;
            }
        } catch (_) { }
    }

    const reader = new FileReader();
    reader.onload = () => {
        document.getElementById(targetId).value = reader.result;
        if (typeof renderFooterPreview === 'function') renderFooterPreview();
        showToast('تم اختيار الملف من الجهاز');
    };
    reader.readAsDataURL(file);
});

async function sbReq(path, method = 'GET', body = null, extraHeaders = {}) {
    if (!SB_URL || !SB_KEY) {
        showToast('أدخل SUPABASE_URL و SUPABASE_ANON_KEY أولاً');
        throw new Error('Missing Supabase credentials');
    }
    const res = await fetch(`${SB_URL}/rest/v1/${path}`, {
        method,
        headers: {
            apikey: SB_KEY,
            Authorization: `Bearer ${SB_KEY}`,
            'Content-Type': 'application/json',
            ...extraHeaders,
        },
        body: body ? JSON.stringify(body) : null,
    });
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    if (!res.ok) {
        const errMsg = (data && data.message) || res.statusText || 'خطأ في الاتصال بقاعدة البيانات';
        showToast(errMsg);
        throw new Error(errMsg);
    }
    return { data, headers: res.headers };
}

async function deleteRow(table, id, reloadFn) {
    await sbReq(`${table}?id=eq.${encodeURIComponent(String(id))}`, 'DELETE');
    await reloadFn();
    showToast('تم الحذف بنجاح');
}

async function loadAllData() {
    try {
        await Promise.all([
            loadStoreSettings(),
            loadPolicies(),
            loadHomeSections(),
            loadBanners(),
            loadCategories(),
            loadBrands(),
            loadProducts(1),
            loadCoupons(),
            loadOrders(),
            loadCustomers(),
        ]);
        syncProductSelectors();
        syncSectionTargetsForBannersAndBrands();
        renderFooterPreview();
        showToast('تم تحميل بيانات لوحة التحكم بنجاح');
    } catch (_) { }
}