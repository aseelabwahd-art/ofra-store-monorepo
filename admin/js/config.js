window.state = window.state || {
    paymentAccounts: [],
    customerChannels: [],
    announcements: [],
    orders: [],
    banners: [],
    sections: [],
    categories: [],
    brands: [],
    bannerGallery: [],
};
const state = window.state;
let SB_URL = localStorage.getItem('ofra_sb_url') || 'https://tlxhzgodycwbtxgyrecz.supabase.co';
let SB_KEY = localStorage.getItem('ofra_sb_key') || 'sb_publishable_w0UqxA4cW2z8WKOF7XNYNA_bRYTzHzn';
let SB_BUCKET = localStorage.getItem('ofra_sb_bucket') || 'store-media';
let pendingTargetInputId = null;

function escapeHtml(val) {
    return String(val ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

if (document.getElementById('sbUrl')) document.getElementById('sbUrl').value = SB_URL;
if (document.getElementById('sbKey')) document.getElementById('sbKey').value = SB_KEY;
if (document.getElementById('sbBucket')) document.getElementById('sbBucket').value = SB_BUCKET;

function saveConnectionAndLoad() {
    const nextUrl = document.getElementById('sbUrl').value.trim().replace(/\/+$/, '').replace(/\/rest\/v1$/i, '');
    const nextKey = document.getElementById('sbKey').value.trim();
    try {
        const url = new URL(nextUrl);
        if (url.username || url.password || url.search || url.hash ||
            !(url.protocol === 'https:' || (url.protocol === 'http:' && ['localhost','127.0.0.1','[::1]'].includes(url.hostname)))) throw Error();
        const payload = nextKey.split('.')[1];
        if (!nextKey || nextKey.startsWith('sb_secret_') ||
            (payload && nextKey.startsWith('eyJ') && JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))).role === 'service_role')) throw Error();
    } catch {
        showToast('تحقق من رابط المشروع واستخدم المفتاح العام فقط');
        return;
    }
    if (nextUrl !== SB_URL || nextKey !== SB_KEY) window.OfraAdminAuth?.resetProject();
    SB_URL = nextUrl;
    SB_KEY = nextKey;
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
            const upRes = await window.ofraRequest(`${SB_URL}/storage/v1/object/${encodeURIComponent(SB_BUCKET)}/${filePath}`, {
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
    const verifyWrite = /^(brands|categories|home_sections|products|policies)(\?|$)/.test(path)
        && ['PATCH','POST'].includes(method) && !extraHeaders.Prefer?.includes('return=minimal');
    if (verifyWrite) extraHeaders = {...extraHeaders, Prefer:'return=representation'};
    const res = await window.ofraRequest(`${SB_URL}/rest/v1/${path}`, {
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
        const errMsg = data?.code === '22001' ? 'إحدى القيم النصية تتجاوز طول الحقل المسموح (22001)' :
            ({
                400: 'طلب غير صالح، تحقق من الحقول والفلاتر (400)',
                401: 'تحقق من اتصال المشروع وسجّل الدخول مجددًا (401)',
                403: 'لا توجد صلاحية لهذه العملية (403)',
                404: 'المورد المطلوب غير موجود (404)',
            })[res.status] || data?.message || res.statusText || 'خطأ في الاتصال بقاعدة البيانات';
        showToast(errMsg);
        throw Object.assign(new Error(errMsg), {status: res.status, code: data?.code});
    }
    if (verifyWrite && !data?.length) {
        const message = 'لم يتم حفظ التغيير، تحقق من الصلاحيات ومعرّف السجل';
        showToast(message);
        throw new Error(message);
    }
    return { data, headers: res.headers };
}

async function deleteRow(table, id, reloadFn) {
    await sbReq(`${table}?id=eq.${encodeURIComponent(String(id))}`, 'DELETE');
    if (typeof reloadFn === 'function') await reloadFn();
    showToast('تم الحذف بنجاح');
}

async function refreshTabData(tabName) {
    if (!SB_URL || !SB_KEY) return;
    try {
        if (tabName === 'settings') {
            if (typeof loadStoreSettings === 'function') await loadStoreSettings();
            if (typeof renderPaymentAccounts === 'function') renderPaymentAccounts();
            if (typeof renderCustomerChannels === 'function') renderCustomerChannels();
            if (typeof renderAnnouncementItems === 'function') renderAnnouncementItems();
            if (typeof renderFooterPreview === 'function') renderFooterPreview();
            if (typeof loadPolicies === 'function') await loadPolicies();
        } else if (tabName === 'banners') {
            if (typeof loadHomeSections === 'function') await loadHomeSections();
            if (typeof loadBanners === 'function') await loadBanners();
        } else if (tabName === 'sections') {
            if (typeof loadHomeSections === 'function') await loadHomeSections();
        } else if (tabName === 'categories') {
            if (typeof loadCategories === 'function') await loadCategories();
        } else if (tabName === 'brands') {
            if (typeof loadHomeSections === 'function') await loadHomeSections();
            if (typeof loadBrands === 'function') await loadBrands();
        } else if (tabName === 'products') {
            await Promise.all([window.loadCategories?.(), window.loadBrands?.(),
                window.loadHomeSections?.(), window.loadProducts?.(1)]);
            window.syncProductSelectors?.();
        } else if (tabName === 'coupons') {
            if (typeof loadCoupons === 'function') await loadCoupons();
        } else if (tabName === 'users') {
            await window.OfraAccess.loadUsers();
        } else if (tabName === 'orders') {
            if (typeof loadOrders === 'function') await loadOrders();
        } else if (tabName === 'customers') {
            if (typeof loadCustomers === 'function') await loadCustomers();
        }
    } catch (error) { console.error(error); showToast(error.message,true); }
}

async function loadAllData() {
    try {
        const tasks = [
            typeof loadStoreSettings === 'function' ? loadStoreSettings() : Promise.resolve(),
            typeof loadPolicies === 'function' ? loadPolicies() : Promise.resolve(),
            typeof loadHomeSections === 'function' ? loadHomeSections(true) : Promise.resolve(),
            typeof loadBanners === 'function' ? loadBanners() : Promise.resolve(),
            typeof loadCategories === 'function' ? loadCategories() : Promise.resolve(),
            typeof loadBrands === 'function' ? loadBrands() : Promise.resolve(),
            typeof loadProducts === 'function' ? loadProducts(1) : Promise.resolve(),
            typeof loadCoupons === 'function' ? loadCoupons() : Promise.resolve(),
            typeof loadOrders === 'function' ? loadOrders() : Promise.resolve(),
            typeof loadCustomers === 'function' ? loadCustomers() : Promise.resolve(),
        ];
        await Promise.allSettled(tasks);
        window.refreshSectionBrandFilter?.();
        if (typeof syncProductSelectors === 'function') syncProductSelectors();
        if (typeof populateBannerSectionSelect === 'function') populateBannerSectionSelect();
        if (typeof refreshBrandSectionMultiSelect === 'function') refreshBrandSectionMultiSelect();
        if (typeof renderPaymentAccounts === 'function') renderPaymentAccounts();
        if (typeof renderCustomerChannels === 'function') renderCustomerChannels();
        if (typeof renderAnnouncementItems === 'function') renderAnnouncementItems();
        if (typeof renderFooterPreview === 'function') renderFooterPreview();
    } catch (_) { }
}

async function sbFetch(path) {
    const res = await sbReq(path, 'GET');
    return Array.isArray(res && res.data) ? res.data : (res && res.data ? res.data : []);
}

function sbHeaders(extra = {}) {
    return {
        apikey: SB_KEY,
        Authorization: `Bearer ${SB_KEY}`,
        'Content-Type': 'application/json',
        ...extra,
    };
}
