let storeData = { settings: {}, sections: [], banners: [], categories: [], brands: [], policies: [] };
let currentCurrency = localStorage.getItem('ofra_currency') || 'YER';
let currentLang = localStorage.getItem('ofra_lang') || 'ar';
let activeFilter = {
    mode: 'home',
    search: '',
    categoryId: '',
    brandId: '',
    sectionObj: null,
    subSectionObj: null,
    label: '',
};
let selectedProduct = null;
let selectedVariant = null;
let selectedQty = 1;
let announcementTimer = null;
let drawerStack = ['main'];

const CUSTOMER_PROFILE_KEY = 'ofra_customer_profile_v1';
const CUSTOMER_ORDERS_KEY = 'ofra_customer_orders_v1';

const ORDER_STATUS_LABELS = {
    pending_review: 'قيد المراجعة',
    confirmed: 'مؤكد',
    preparing: 'قيد التجهيز',
    shipped: 'تم الشحن',
    delivered: 'تم التسليم',
    cancelled: 'ملغي',
};

const SOCIAL_SVG_MAP = {
    facebook: `<svg viewBox="0 0 24 24" fill="#1877F2" aria-hidden="true"><path d="M22 12a10 10 0 1 0-11.56 9.88v-6.99H7.9V12h2.54V9.8c0-2.5 1.49-3.89 3.77-3.89 1.09 0 2.24.2 2.24.2v2.46h-1.26c-1.24 0-1.63.77-1.63 1.56V12h2.78l-.44 2.89h-2.34v6.99A10 10 0 0 0 22 12Z"/></svg>`,
    instagram: `<svg viewBox="0 0 24 24" fill="none" stroke="#E4405F" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="#E4405F" stroke="none"/></svg>`,
    tiktok: `<svg viewBox="0 0 24 24" fill="#FFFFFF" aria-hidden="true"><path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1.04-.1Z"/></svg>`,
    snapchat: `<svg viewBox="0 0 24 24" fill="#FFFC00" aria-hidden="true"><path d="M12 2.5c-2.6 0-4.4 1.8-4.4 4.5 0 .7.1 1.4.2 2-.3.1-.7.2-1 .2-.4 0-.8-.1-1.1-.3-.3-.2-.7-.2-1 0-.4.2-.6.7-.4 1.2.3.8 1.2 1.4 2.2 1.7-.4 1.1-1.3 2.2-2.8 2.8-.4.2-.6.6-.4 1 .2.4.7.6 1.2.5.8-.1 1.6.1 2.2.6.6.5 1.4.8 2.3.8.7 0 1.3-.2 1.9-.2.6 0 1.2.2 1.9.2.9 0 1.7-.3 2.3-.8.6-.5 1.4-.7 2.2-.6.5.1 1-.1 1.2-.5.2-.4 0-.8-.4-1-1.5-.6-2.4-1.7-2.8-2.8 1-.3 1.9-.9 2.2-1.7.2-.5 0-1-.4-1.2-.3-.2-.7-.2-1 0-.3.2-.7.3-1.1.3-.3 0-.7-.1-1-.2.1-.6.2-1.3.2-2 0-2.7-1.8-4.5-4.4-4.5Z"/></svg>`,
    youtube: `<svg viewBox="0 0 24 24" fill="#FF0000" aria-hidden="true"><path d="M23 12s0-3.85-.49-5.67a2.94 2.94 0 0 0-2.07-2.07C18.62 3.77 12 3.77 12 3.77s-6.62 0-8.44.49a2.94 2.94 0 0 0-2.07 2.07C1 8.15 1 12 1 12s0 3.85.49 5.67a2.94 2.94 0 0 0 2.07 2.07c1.82.49 8.44.49 8.44.49s6.62 0 8.44-.49a2.94 2.94 0 0 0 2.07-2.07C23 15.85 23 12 23 12ZM9.75 15.02V8.98L15.5 12l-5.75 3.02Z"/></svg>`,
    x: `<svg viewBox="0 0 24 24" fill="#FFFFFF" aria-hidden="true"><path d="M18.24 2H21l-6.56 7.5L22 22h-6.08l-4.76-6.23L5.7 22H2.93l7.02-8.03L2 2h6.23l4.3 5.69L18.24 2Zm-1.07 18.2h1.53L7.4 3.7H5.76l11.41 16.5Z"/></svg>`,
};

function getSafeStoreSbConfig() {
    const sbUrl = (typeof STORE_SB_URL !== 'undefined' && STORE_SB_URL)
        ? String(STORE_SB_URL).trim().replace(/\/+$/, '')
        : (typeof window !== 'undefined' && window.STORE_SB_URL ? String(window.STORE_SB_URL).trim().replace(/\/+$/, '') : '');
    const sbKey = (typeof STORE_SB_KEY !== 'undefined' && STORE_SB_KEY)
        ? String(STORE_SB_KEY).trim()
        : (typeof window !== 'undefined' && window.STORE_SB_KEY ? String(window.STORE_SB_KEY).trim() : '');
    return { sbUrl, sbKey };
}

function normalizeOrderStatusLabel(rawStatus) {
    const key = String(rawStatus || '').trim().toLowerCase();
    if (ORDER_STATUS_LABELS[key]) return ORDER_STATUS_LABELS[key];
    const trimmed = String(rawStatus || '').trim();
    if (!trimmed) return 'قيد المراجعة';
    if (trimmed === 'قيد التنفيذ') return 'قيد التجهيز';
    return trimmed;
}

function formatOrderTotalDisplay(orderRow, fallbackTotal) {
    if (orderRow && orderRow.total_amount != null && orderRow.total_amount !== '') {
        const curr = orderRow.currency_code || currentCurrency || 'YER';
        const num = Number(orderRow.total_amount);
        if (!Number.isNaN(num)) {
            if (curr === 'SAR') return `${num.toFixed(2)} ر.س`;
            if (curr === 'USD') return `${num.toFixed(2)} $`;
            return `${Math.round(num).toLocaleString()} ر.ي`;
        }
    }
    return fallbackTotal || '';
}

function getSavedCustomer() {
    try {
        const raw = localStorage.getItem(CUSTOMER_PROFILE_KEY);
        return raw ? JSON.parse(raw) : null;
    } catch (_) {
        return null;
    }
}

function saveCustomerProfile(profile) {
    localStorage.setItem(CUSTOMER_PROFILE_KEY, JSON.stringify(profile));
    if (profile.name) localStorage.setItem('ofra_customer_name', profile.name);
    if (profile.phone) localStorage.setItem('ofra_customer_phone', profile.phone);
}

function getSavedOrders() {
    try {
        const raw = localStorage.getItem(CUSTOMER_ORDERS_KEY);
        const arr = raw ? JSON.parse(raw) : [];
        return Array.isArray(arr) ? arr : [];
    } catch (_) {
        return [];
    }
}

function recordCustomerOrder(orderObj) {
    const list = getSavedOrders();
    list.unshift({
        ...orderObj,
        status: normalizeOrderStatusLabel(orderObj.status || 'قيد المراجعة'),
        created_at: orderObj.created_at || new Date().toLocaleString('ar-YE'),
    });
    localStorage.setItem(CUSTOMER_ORDERS_KEY, JSON.stringify(list));
}

async function fetchCustomerOrdersFromSupabase(profile) {
    const localOrders = getSavedOrders();
    const { sbUrl, sbKey } = getSafeStoreSbConfig();
    if (!sbUrl || !sbKey) {
        return localOrders.map(o => ({ ...o, status: normalizeOrderStatusLabel(o.status) }));
    }

    const activeProfile = profile || getSavedCustomer() || {};
    const email = String(activeProfile.email || '').trim();
    const phone = String(activeProfile.phone || '').trim();
    const orderNumbers = localOrders.map(o => String(o.order_number || '').trim()).filter(Boolean);

    const conditions = [];
    if (email) conditions.push(`customer_email.ilike.${encodeURIComponent(email)}`);
    if (phone) conditions.push(`customer_phone.eq.${encodeURIComponent(phone)}`);
    if (orderNumbers.length) {
        const cleanNums = orderNumbers.map(n => `"${n.replace(/"/g, '')}"`).join(',');
        conditions.push(`order_number.in.(${cleanNums})`);
    }

    if (!conditions.length) {
        return localOrders.map(o => ({ ...o, status: normalizeOrderStatusLabel(o.status) }));
    }

    try {
        const queryOr = conditions.length > 1 ? `or=(${conditions.join(',')})` : conditions[0];
        const url = `${sbUrl}/rest/v1/orders?select=*&${queryOr}&order=created_at.desc`;
        const res = await fetch(url, {
            headers: {
                apikey: sbKey,
                Authorization: `Bearer ${sbKey}`,
            },
        });

        if (!res.ok) {
            return localOrders.map(o => ({ ...o, status: normalizeOrderStatusLabel(o.status) }));
        }

        const remoteRows = await res.json();
        if (!Array.isArray(remoteRows)) {
            return localOrders.map(o => ({ ...o, status: normalizeOrderStatusLabel(o.status) }));
        }

        const localByNum = new Map(localOrders.map(o => [String(o.order_number || '').trim(), o]));
        const remoteByNum = new Map(remoteRows.map(r => [String(r.order_number || '').trim(), r]));

        const merged = remoteRows.map(r => {
            const num = String(r.order_number || '').trim();
            const prev = localByNum.get(num) || {};
            const rawStatus = r.order_status || r.status || prev.raw_status || prev.status || 'pending_review';
            return {
                id: r.id,
                order_number: num || prev.order_number || '',
                status: normalizeOrderStatusLabel(rawStatus),
                raw_status: rawStatus,
                total: formatOrderTotalDisplay(r, prev.total),
                created_at: r.created_at
                    ? new Date(r.created_at).toLocaleString('ar-YE')
                    : (prev.created_at || ''),
            };
        });

        localOrders.forEach(lo => {
            const num = String(lo.order_number || '').trim();
            if (num && !remoteByNum.has(num)) {
                merged.push({
                    ...lo,
                    status: normalizeOrderStatusLabel(lo.status),
                });
            }
        });

        localStorage.setItem(CUSTOMER_ORDERS_KEY, JSON.stringify(merged));
        return merged;
    } catch (_) {
        return localOrders.map(o => ({ ...o, status: normalizeOrderStatusLabel(o.status) }));
    }
}

function resolveStoreNameText(s = {}) {
    const raw = (currentLang === 'en' && s.store_name_en)
        ? String(s.store_name_en).trim()
        : String(s.store_name_ar || '').trim();
    return raw || (currentLang === 'en' ? 'OFRA STORE' : 'اوفرا ستور');
}

function getActiveExchangeRates() {
    const s = storeData.settings || {};
    const dbNested = s.social_links && s.social_links.__exchange_rates;
    const sarDirect = Number(s.sar_to_yer || (dbNested && dbNested.sar_to_yer) || 0);
    const usdDirect = Number(s.usd_to_yer || (dbNested && dbNested.usd_to_yer) || 0);
    if (sarDirect > 0 || usdDirect > 0) {
        return {
            sar_to_yer: sarDirect || 140,
            usd_to_yer: usdDirect || 530,
        };
    }
    try {
        const local = JSON.parse(localStorage.getItem('ofra_exchange_rates_yer_v1') || 'null');
        if (local) {
            return {
                sar_to_yer: Number(local.sar_to_yer) || 140,
                usd_to_yer: Number(local.usd_to_yer) || 530,
            };
        }
    } catch (_) { }
    return { sar_to_yer: 140, usd_to_yer: 530 };
}

function formatPrice(yerVal) {
    const n = Number(yerVal || 0);
    const rates = getActiveExchangeRates();
    if (currentCurrency === 'SAR') return `${(n / rates.sar_to_yer).toFixed(2)} ر.س`;
    if (currentCurrency === 'USD') return `${(n / rates.usd_to_yer).toFixed(2)} $`;
    return `${Math.round(n).toLocaleString()} ر.ي`;
}

function syncCurrencyUi() {
    const btn = document.getElementById('currencyToggleBtn');
    if (btn) btn.textContent = currentCurrency;
}

function cycleCurrency() {
    const order = ['YER', 'SAR', 'USD'];
    const next = order[(order.indexOf(currentCurrency) + 1) % order.length];
    currentCurrency = next;
    localStorage.setItem('ofra_currency', next);
    syncCurrencyUi();
    renderAllStorefront();
}

function toggleStoreLang() {
    currentLang = currentLang === 'ar' ? 'en' : 'ar';
    localStorage.setItem('ofra_lang', currentLang);
    document.documentElement.lang = currentLang;
    document.documentElement.dir = currentLang === 'ar' ? 'rtl' : 'ltr';
    const btn = document.getElementById('langToggleBtn');
    if (btn) btn.textContent = currentLang === 'ar' ? 'EN' : 'AR';
    applySettingsToHeader(storeData.settings || {});
    if (typeof renderAllStorefront === 'function') renderAllStorefront();
}

function isMarqueeMode(modeRaw) {
    const m = String(modeRaw || '').toLowerCase().trim();
    return [
        'marquee', 'marquee_rtl', 'marquee_ltr', 'scroll', 'ltr', 'rtl',
        'ticker', 'slow', 'move', 'متحرك', 'بطء', 'شريط متحرك'
    ].some(k => m.includes(k));
}

function applyButtonAndIconControls(s) {
    if (!s) return;
    const r = document.documentElement.style;
    const nested = (s.social_links && typeof s.social_links === 'object' && s.social_links.__button_controls)
        ? s.social_links.__button_controls
        : {};
    const keys = ['nav_act', 'add_cart', 'buy_now', 'shop_now', 'discount', 'subscribe', 'all_btns'];
    keys.forEach(k => {
        ['bg', 'text', 'font'].forEach(t => {
            const prop = `ctrl_${k}_${t}`;
            const v = s[prop] || nested[prop];
            if (v) r.setProperty(`--ctrl-${k}-${t}`, v);
        });
    });
}

function applySettingsToHeader(s = {}) {
    if (announcementTimer) {
        clearInterval(announcementTimer);
        announcementTimer = null;
    }
    if (typeof storeSync !== 'undefined' && storeSync.announcementTimer) {
        clearInterval(storeSync.announcementTimer);
        storeSync.announcementTimer = null;
    }

    if (typeof storeSync !== 'undefined' && typeof storeSync.applyThemeAndIdentity === 'function') {
        storeSync.applyThemeAndIdentity(s);
    }
    applyButtonAndIconControls(s);

    const annBar = document.getElementById('storeAnnouncementBar');
    let annTrack = document.getElementById('storeAnnouncementTrack');
    if (annBar) {
        if (!annTrack) {
            annTrack = document.createElement('div');
            annTrack.id = 'storeAnnouncementTrack';
            annBar.innerHTML = '';
            annBar.appendChild(annTrack);
        }

        const isActive = s.announcement_active !== false && s.announcement_active !== 'false';
        if (s.announcement_bg_color) annBar.style.background = s.announcement_bg_color;
        if (s.announcement_text_color) annBar.style.color = s.announcement_text_color;

        const rawItems = Array.isArray(s.announcement_items) && s.announcement_items.length
            ? s.announcement_items.map(item => typeof item === 'string' ? item : (item?.text || '')).filter(Boolean)
            : [s.announcement_text_ar, s.announcement_text_en, s.announcement_text].filter(Boolean);

        if (isActive && rawItems.length) {
            annBar.style.display = 'block';
            const mode = s.announcement_display_mode || 'rotate';
            const intervalSec = Math.max(5, Number(s.announcement_interval_sec || 5));

            if (isMarqueeMode(mode)) {
                annTrack.className = currentLang === 'en' ? 'ann-track mode-marquee-en' : 'ann-track mode-marquee-ar';
                const totalDuration = Math.max(36, rawItems.length * 8);
                annTrack.style.setProperty('--ann-duration', `${totalDuration}s`);
                annTrack.innerHTML = rawItems.map(t => `<span>${storeSync.escapeHtml(t)}</span>`).join('');
            } else {
                annTrack.className = 'ann-track mode-rotate';
                annTrack.style.removeProperty('--ann-duration');
                let idx = 0;
                annTrack.textContent = rawItems[0];
                if (rawItems.length > 1) {
                    announcementTimer = setInterval(() => {
                        idx = (idx + 1) % rawItems.length;
                        annTrack.textContent = rawItems[idx];
                    }, intervalSec * 1000);
                }
            }
        } else {
            annBar.style.display = 'none';
        }
    }
}

function openMenuDrawer() {
    drawerStack = ['main'];
    renderDrawerView();
    document.getElementById('menuDrawerBackdrop')?.classList.add('open');
}

function closeDrawer() {
    drawerStack = ['main'];
    document.getElementById('menuDrawerBackdrop')?.classList.remove('open');
}

function pushDrawerView(viewState) {
    drawerStack.push(viewState);
    renderDrawerView();
}

function handleDrawerBack() {
    if (drawerStack.length > 1) {
        drawerStack.pop();
        renderDrawerView();
    } else {
        closeDrawer();
    }
}

function getCategoryParentId(cat) {
    return cat.parent_id ?? cat.parent_category_id ?? null;
}

function getSubcategoriesOf(parentId) {
    return (storeData.categories || []).filter(c => String(getCategoryParentId(c) ?? '') === String(parentId ?? ''));
}

function openAllProductsView() {
    activeFilter = {
        mode: 'all_products',
        search: '',
        categoryId: '',
        brandId: '',
        sectionObj: null,
        subSectionObj: null,
        label: currentLang === 'en' ? 'All Products' : 'جميع المنتجات',
    };
    closeDrawer();
    renderAllStorefront();
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function openBrandView(br) {
    if (!br) return;
    activeFilter = {
        mode: 'brand',
        search: '',
        categoryId: '',
        brandId: br.id,
        sectionObj: null,
        subSectionObj: null,
        label: currentLang === 'en' ? (br.name_en || br.name_ar || 'Brand') : (br.name_ar || br.name_en || 'براند'),
    };
    closeDrawer();
    renderAllStorefront();
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function openCategoryView(cat, opts = {}) {
    if (!cat) return;
    const pushH = opts.pushHistory !== false;
    const prevId = activeFilter.mode === 'category' ? String(activeFilter.categoryId || '') : '';
    if (pushH && prevId && prevId !== String(cat.id)) {
        const prevCat = (storeData.categories || []).find(c => String(c.id) === prevId);
        if (prevCat) categoryNavHistory.push(prevCat);
    } else if (!pushH) {
        categoryNavHistory = categoryNavHistory.filter(c => String(c.id) !== String(cat.id));
    }
    activeFilter = {
        mode: 'category',
        search: '',
        categoryId: cat.id,
        brandId: '',
        sectionObj: null,
        subSectionObj: null,
        label: currentLang === 'en' ? (cat.name_en || cat.name_ar || 'Category') : (cat.name_ar || cat.name_en || 'فئة'),
    };
    closeDrawer();
    renderAllStorefront();
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function goBackCategoryView() {
    if (categoryNavHistory.length) {
        return openCategoryView(categoryNavHistory.pop(), { pushHistory: false });
    }
    categoryNavHistory = [];
    goHomeStorefront();
}

function handleCategorySelection(cat) {
    openCategoryView(cat);
}

function openSectionView(sec) {
    if (!sec) return;
    activeFilter = {
        mode: 'section',
        search: '',
        categoryId: sec.category_id || '',
        brandId: sec.brand_id || '',
        sectionObj: sec,
        subSectionObj: null,
        label: currentLang === 'en' ? (sec.title_en || sec.title_ar || 'Section') : (sec.title_ar || sec.title_en || 'قسم'),
    };
    closeDrawer();
    renderAllStorefront();
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function selectHomeSection(idx) {
    const topSecs = (storeData.sections || []).filter(s => !(s.parent_section_id ?? s.parent_id));
    const sec = topSecs[idx] || (storeData.sections || [])[idx];
    if (sec) openSectionView(sec);
}

function renderDrawerView() {
    const body = document.getElementById('menuDrawerBody');
    if (!body) return;
    const current = drawerStack[drawerStack.length - 1];

    if (current === 'main') {
        const secs = (storeData.sections || []).filter(s => !(s.parent_section_id ?? s.parent_id));
        body.innerHTML = `
            <button type="button" class="drawer-nav-item" id="openRootCatsBtn">
                <span>🗂️</span>
                <span>${currentLang === 'en' ? 'Categories' : 'فئات المنتجات'}</span>
            </button>

            <div class="drawer-group-title">${currentLang === 'en' ? 'Store Sections' : 'أقسام الواجهة'}</div>
            ${secs.map((sec, idx) => `
                <button type="button" class="drawer-nav-item" onclick="selectHomeSection(${idx})">
                    <span>📌</span>
                    <span>${storeSync.escapeHtml(currentLang === 'en' ? (sec.title_en || sec.title_ar || 'Section') : (sec.title_ar || sec.title_en || 'قسم'))}</span>
                </button>
            `).join('') || `<div style="font-size:12px;color:#777">${currentLang === 'en' ? 'No sections' : 'لا توجد أقسام مضافة'}</div>`}

            <button type="button" class="drawer-nav-item" onclick="openAllProductsView()">
                <span>🛍️</span>
                <span>${currentLang === 'en' ? 'All Products' : 'جميع المنتجات'}</span>
            </button>

            <button type="button" class="drawer-nav-item" onclick="pushDrawerView('about')">
                <span>ℹ️</span>
                <span>${currentLang === 'en' ? 'About Store' : 'عن المتجر'}</span>
            </button>

            <button type="button" class="drawer-nav-item" onclick="pushDrawerView('contact')">
                <span>📞</span>
                <span>${currentLang === 'en' ? 'Contact Us' : 'تواصل معنا'}</span>
            </button>

            <button type="button" class="drawer-nav-item" onclick="closeDrawer();openCustomerAccountFlow()">
                <span>👤</span>
                <span>${currentLang === 'en' ? 'My Account' : 'حسابي'}</span>
            </button>
        `;

        const catsBtn = document.getElementById('openRootCatsBtn');
        if (catsBtn) {
            catsBtn.addEventListener('click', () => {
                const rootCats = (storeData.categories || []).filter(c => !getCategoryParentId(c));
                pushDrawerView({ type: 'root_categories', items: rootCats });
            });
        }
        return;
    }

    if (current.type === 'root_categories') {
        body.innerHTML = `
            <div style="font-weight:800;font-size:13.5px;margin-bottom:4px">${currentLang === 'en' ? 'Main Categories' : 'الفئات الرئيسية'}</div>
            <div id="rootCatsListBox" style="display:flex;flex-direction:column;gap:8px"></div>
        `;
        const listBox = document.getElementById('rootCatsListBox');
        if (listBox) {
            const list = current.items || [];
            if (!list.length) {
                listBox.innerHTML = '<div style="font-size:12px;color:#777">لا توجد فئات رئيسية</div>';
            } else {
                list.forEach(cat => {
                    const subs = getSubcategoriesOf(cat.id);
                    const btn = document.createElement('button');
                    btn.type = 'button';
                    btn.className = 'drawer-nav-item';
                    btn.innerHTML = `<span>📁</span><span style="flex:1">${storeSync.escapeHtml(currentLang === 'en' ? (cat.name_en || cat.name_ar || '') : (cat.name_ar || cat.name_en || ''))}</span>${subs.length ? '<span>‹</span>' : ''}`;
                    btn.addEventListener('click', () => {
                        if (subs.length) {
                            pushDrawerView({ type: 'subcategories', parentCategory: cat, items: subs });
                        } else {
                            handleCategorySelection(cat);
                        }
                    });
                    listBox.appendChild(btn);
                });
            }
        }
        return;
    }

    if (current.type === 'subcategories') {
        const parentCat = current.parentCategory || {};
        body.innerHTML = `
            <div style="font-weight:800;font-size:13.5px;margin-bottom:4px">${storeSync.escapeHtml(parentCat.name_ar || 'فئات فرعية')}</div>
            <button type="button" class="drawer-nav-item" id="showAllParentCatProdsBtn" style="background:#fffdf7;border-color:var(--primary-color)">
                <span>🛍️</span>
                <span>عرض جميع منتجات ${storeSync.escapeHtml(parentCat.name_ar || 'الفئة')}</span>
            </button>
            <div id="subCatsListBox" style="display:flex;flex-direction:column;gap:8px"></div>
        `;
        const allBtn = document.getElementById('showAllParentCatProdsBtn');
        if (allBtn) {
            allBtn.addEventListener('click', () => openCategoryView(parentCat));
        }
        const subBox = document.getElementById('subCatsListBox');
        if (subBox) {
            const subs = current.items || [];
            if (!subs.length) {
                subBox.innerHTML = '<div style="font-size:12px;color:#777">لا توجد فئات إضافية</div>';
            } else {
                subs.forEach(sub => {
                    const subChildren = getSubcategoriesOf(sub.id);
                    const btn = document.createElement('button');
                    btn.type = 'button';
                    btn.className = 'drawer-nav-item';
                    btn.innerHTML = `<span>📂</span><span style="flex:1">${storeSync.escapeHtml(sub.name_ar || sub.name_en || '')}</span>${subChildren.length ? '<span>‹</span>' : ''}`;
                    btn.addEventListener('click', () => {
                        if (subChildren.length) {
                            pushDrawerView({ type: 'subcategories', parentCategory: sub, items: subChildren });
                        } else {
                            handleCategorySelection(sub);
                        }
                    });
                    subBox.appendChild(btn);
                });
            }
        }
        return;
    }

    if (current === 'about') {
        const s = storeData.settings || {};
        const title = resolveStoreNameText(s);
        body.innerHTML = `
            <div style="font-weight:800;font-size:14px">${storeSync.escapeHtml(title)}</div>
            ${s.address_ar ? `<div style="font-size:12px;color:#444;line-height:1.5">📍 ${storeSync.escapeHtml(s.address_ar)}</div>` : ''}
            ${(s.footer_about_ar || s.store_description_ar) ? `<div style="font-size:12.5px;color:#333;line-height:1.65">${storeSync.escapeHtml(s.footer_about_ar || s.store_description_ar)}</div>` : ''}
            <div class="drawer-group-title">السياسات</div>
            ${(storeData.policies || []).map((p, idx) => `
                <button type="button" class="drawer-nav-item" onclick="openPolicyModal(storeData.policies[${idx}])">
                    <span>📄</span>
                    <span>${storeSync.escapeHtml(p.title_ar || '')}</span>
                </button>
            `).join('') || '<div style="font-size:12px;color:#777">لا توجد سياسات</div>'}
        `;
        return;
    }

    if (current === 'contact') {
        const channels = collectCustomerChannels(storeData.settings || {});
        body.innerHTML = `
            <div style="font-weight:800;font-size:14px;margin-bottom:4px">تواصل معنا</div>
            ${channels.map(ch => `
                <a class="drawer-nav-item" href="${storeSync.escapeHtml(ch.href)}" ${ch.targetAttr}>
                    <span>${ch.icon}</span>
                    <span>${storeSync.escapeHtml(ch.label)}</span>
                </a>
            `).join('') || '<div style="font-size:12px;color:#777">لا توجد قنوات مضافة</div>'}
        `;
    }
}

function openCustomerAccountFlow(forceEdit = false) {
    const saved = getSavedCustomer();
    if (!saved || forceEdit) {
        renderCustomerSignupForm(saved);
    } else {
        renderCustomerDashboard(saved);
    }
    document.getElementById('accountModal')?.classList.add('open');
}

function renderCustomerSignupForm(existing = null) {
    const box = document.getElementById('accountModalContent');
    if (!box) return;
    const c = existing || {};
    box.innerHTML = `
        <div class="modal-top">
            <strong>${existing ? 'تحديث بيانات حساب العميل' : 'اشتراك وتسجيل بيانات العميل'}</strong>
            <button class="btn btn-outline" onclick="closeModal('accountModal')">✕</button>
        </div>
        <form onsubmit="handleCustomerSignupSubmit(event)" style="display:grid;gap:10px">
            <input id="cust_name" type="text" required value="${storeSync.escapeHtml(c.name || '')}" placeholder="الاسم الكامل *" style="padding:9px;border:1px solid #ccc;border-radius:8px;font-family:inherit" />
            <input id="cust_phone" type="tel" required value="${storeSync.escapeHtml(c.phone || '')}" placeholder="رقم الهاتف *" style="padding:9px;border:1px solid #ccc;border-radius:8px;font-family:inherit" />
            <input id="cust_email" type="email" required value="${storeSync.escapeHtml(c.email || '')}" placeholder="البريد الإلكتروني *" style="padding:9px;border:1px solid #ccc;border-radius:8px;font-family:inherit" />
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
                <input id="cust_gov" type="text" value="${storeSync.escapeHtml(c.governorate || '')}" placeholder="المحافظة" style="padding:9px;border:1px solid #ccc;border-radius:8px;font-family:inherit" />
                <input id="cust_city" type="text" value="${storeSync.escapeHtml(c.city || '')}" placeholder="المدينة / المديرية" style="padding:9px;border:1px solid #ccc;border-radius:8px;font-family:inherit" />
            </div>
            <input id="cust_address" type="text" value="${storeSync.escapeHtml(c.address || '')}" placeholder="العنوان التفصيلي" style="padding:9px;border:1px solid #ccc;border-radius:8px;font-family:inherit" />
            <button type="submit" class="btn btn-gold" style="padding:11px">حفظ بيانات الحساب</button>
        </form>
    `;
}

function handleCustomerSignupSubmit(e) {
    e.preventDefault();
    const profile = {
        name: document.getElementById('cust_name')?.value.trim() || '',
        phone: document.getElementById('cust_phone')?.value.trim() || '',
        email: document.getElementById('cust_email')?.value.trim() || '',
        governorate: document.getElementById('cust_gov')?.value.trim() || '',
        city: document.getElementById('cust_city')?.value.trim() || '',
        address: document.getElementById('cust_address')?.value.trim() || '',
    };
    saveCustomerProfile(profile);
    renderCustomerDashboard(profile);
}

async function renderCustomerDashboard(profile) {
    const box = document.getElementById('accountModalContent');
    if (!box) return;
    const activeProfile = profile || getSavedCustomer() || {};
    const orders = await fetchCustomerOrdersFromSupabase(activeProfile);

    box.innerHTML = `
        <div class="modal-top">
            <strong>حساب العميل: ${storeSync.escapeHtml(activeProfile.name || '')}</strong>
            <button class="btn btn-outline" onclick="closeModal('accountModal')">✕</button>
        </div>

        <div style="padding:12px;background:#f7f7f7;border-radius:12px;font-size:13px;display:grid;gap:6px">
            <div><strong>الاسم:</strong> ${storeSync.escapeHtml(activeProfile.name || '—')}</div>
            <div><strong>الهاتف:</strong> ${storeSync.escapeHtml(activeProfile.phone || '—')}</div>
            <div><strong>البريد الإلكتروني:</strong> ${storeSync.escapeHtml(activeProfile.email || '—')}</div>
            <div><strong>العنوان:</strong> ${storeSync.escapeHtml([activeProfile.governorate, activeProfile.city, activeProfile.address].filter(Boolean).join(' - ') || '—')}</div>
            <div style="display:flex;gap:8px;margin-top:6px;flex-wrap:wrap">
                <button type="button" class="btn btn-outline" onclick="openCustomerAccountFlow(true)">تعديل البيانات والعناوين</button>
                <button type="button" class="btn btn-gold" onclick="closeModal('accountModal');openCartModal()">السلة وإتمام الطلب</button>
            </div>
        </div>

        <div style="margin-top:16px">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
                <strong>الطلبات السابقة والحالية (${orders.length})</strong>
                <button type="button" class="btn btn-outline" style="padding:4px 10px;font-size:12px" onclick="renderCustomerDashboard(getSavedCustomer())">تحديث الحالة</button>
            </div>
            ${orders.length ? orders.map(ord => {
        const statusLabel = normalizeOrderStatusLabel(ord.status);
        const isCancelled = ord.raw_status === 'cancelled' || statusLabel === 'ملغي';
        return `
                <div style="border:1px solid #e6e6e6;border-radius:10px;padding:10px;margin-bottom:8px;font-size:12.5px">
                    <div style="display:flex;justify-content:space-between;font-weight:800">
                        <span>طلب #${storeSync.escapeHtml(ord.order_number || '')}</span>
                        <span style="color:${isCancelled ? '#b91c1c' : 'var(--primary-color)'}">${storeSync.escapeHtml(statusLabel)}</span>
                    </div>
                    <div style="color:#666;margin-top:4px">${storeSync.escapeHtml(ord.created_at || '')}</div>
                    ${ord.total ? `<div style="margin-top:4px">الإجمالي: <strong>${storeSync.escapeHtml(String(ord.total))}</strong></div>` : ''}
                </div>
            `;
    }).join('') : '<div style="padding:10px;background:#fafafa;border-radius:10px;font-size:12.5px;color:#666">لا توجد طلبات مسجلة بعد.</div>'}
        </div>
    `;
}

function updateCartBadge() {
    const el = document.getElementById('cartBadgeCount');
    if (!el) return;
    const count = storeCheckout.cart.reduce((s, it) => s + Number(it.quantity || 1), 0);
    el.textContent = count;
}

function closeModal(id) {
    document.getElementById(id)?.classList.remove('open');
}

function openProductModal(product) {
    selectedProduct = product;
    const variants = Array.isArray(product.variants) ? product.variants : [];
    selectedVariant = variants[0] || null;
    selectedQty = 1;
    drawProductModal();
    document.getElementById('productModal')?.classList.add('open');
}

function selectProductVariant(idx) {
    const variants = Array.isArray(selectedProduct?.variants) ? selectedProduct.variants : [];
    selectedVariant = variants[idx] || null;
    drawProductModal();
}

function drawProductModal() {
    const p = selectedProduct;
    const box = document.getElementById('productModalContent');
    if (!p || !box) return;

    const imgs = [];
    if (selectedVariant?.image_url) imgs.push(selectedVariant.image_url);
    if (Array.isArray(p.gallery_images)) p.gallery_images.forEach(u => { if (u && !imgs.includes(u)) imgs.push(u); });
    if (p.main_image_url && !imgs.includes(p.main_image_url)) imgs.push(p.main_image_url);

    const priceVal = selectedVariant && selectedVariant.price != null && selectedVariant.price !== ''
        ? Number(selectedVariant.price)
        : (p.sale_price != null && Number(p.sale_price) > 0 ? Number(p.sale_price) : Number(p.base_price || 0));

    const variants = Array.isArray(p.variants) ? p.variants : [];
    const suggestions = (storeSync.cachedCatalog || []).filter(item => String(item.id) !== String(p.id)).slice(0, 6);

    box.innerHTML = `
        <div class="modal-top">
            <strong>${storeSync.escapeHtml(p.name_ar || p.name_en || '')}</strong>
            <button class="btn btn-outline" onclick="closeModal('productModal')">✕</button>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:16px">
            <div>
                ${imgs[0] ? `<img id="modalMainProductImg" src="${storeSync.safeUrl(imgs[0])}" style="width:100%;max-height:300px;object-fit:cover;border-radius:12px" />` : ''}
                <div style="display:flex;gap:8px;align-items:center;margin-top:10px">
                    <button type="button" id="addToCartBtn" class="btn btn-gold add-cart-btn" style="flex:1;padding:10px" onclick="addSelectedProductToCart(false)">إضافة إلى السلة</button>
                    <button type="button" id="buyNowBtn" class="btn btn-outline buy-now-btn" style="flex:1;padding:10px" onclick="buyNowSelectedProduct()">شراء الآن</button>
                </div>
                <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px;margin-top:10px">
                    <div id="modalThumbsRow" style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;flex:1"></div>
                    <div style="display:flex;gap:6px;align-items:center;flex-shrink:0">
                        <label style="font-size:12.5px;font-weight:700;margin:0">الكمية:</label>
                        <input type="number" min="1" value="${selectedQty}" onchange="selectedQty=Math.max(1,Number(this.value||1))" style="width:74px;padding:7px 8px;border:1px solid #ccc;border-radius:8px;text-align:center" />
                    </div>
                </div>
            </div>
            <div>
                <div style="font-size:18px;font-weight:800;margin-bottom:8px">${formatPrice(priceVal)}</div>
                ${p.description_ar ? `<div style="font-size:13.5px;line-height:1.7;color:#444">${storeSync.formatProductDescriptionHtml(p.description_ar)}</div>` : ''}
                ${variants.length ? `
                    <div style="margin:10px 0">
                        <div style="font-size:12.5px;font-weight:700;margin-bottom:6px">الخيارات:</div>
                        <div style="display:flex;gap:6px;flex-wrap:wrap">
                            ${variants.map((v, i) => `
                                <button type="button" class="btn ${selectedVariant === v ? 'btn-gold' : 'btn-outline'}" onclick="selectProductVariant(${i})">
                                    ${storeSync.escapeHtml(v.name || v.option_name || 'خيار')}
                                </button>
                            `).join('')}
                        </div>
                    </div>
                ` : ''}
            </div>
        </div>
        ${suggestions.length ? `
            <div style="margin-top:20px;border-top:1px solid #eee;padding-top:14px">
                <strong style="display:block;margin-bottom:10px">منتجات مقترحة</strong>
                <div class="products-grid-3" id="modalSuggestionsGrid"></div>
            </div>
        ` : ''}
    `;

    const thumbsRow = document.getElementById('modalThumbsRow');
    const mainImgEl = document.getElementById('modalMainProductImg');
    if (thumbsRow && mainImgEl) {
        imgs.forEach(u => {
            const safeU = storeSync.safeUrl(u);
            if (!safeU) return;
            const thumb = document.createElement('img');
            thumb.src = safeU;
            thumb.style.cssText = 'width:52px;height:52px;object-fit:cover;border-radius:8px;cursor:pointer;border:1px solid #ddd';
            thumb.addEventListener('click', () => {
                mainImgEl.src = safeU;
            });
            thumbsRow.appendChild(thumb);
        });
    }

    const sugGrid = document.getElementById('modalSuggestionsGrid');
    if (sugGrid) {
        suggestions.forEach(s => sugGrid.appendChild(renderProductCard(s)));
    }
}

function buyNowSelectedProduct() {
    if (!selectedProduct) return;
    addSelectedProductToCart(true);
    openCartModal();
}

function addSelectedProductToCart() {
    if (!selectedProduct) return;
    storeCheckout.addToCart(selectedProduct, selectedVariant, selectedQty);
    updateCartBadge();
    closeModal('productModal');
    alert('تمت إضافة المنتج إلى السلة');
}

function getSelectedShippingFee() {
    const govEl = document.getElementById('co_gov');
    const gov = String(govEl?.value || '').trim();
    if (!gov) return 0;
    const s = storeData.settings || {};
    const zones = Array.isArray(s.shipping_zones)
        ? s.shipping_zones
        : (s.social_links && Array.isArray(s.social_links.__shipping_zones) ? s.social_links.__shipping_zones : []);
    const matched = zones.find(z => String(z.governorate || z.name || '').trim() === gov);
    return matched ? Number(matched.fee_yer || matched.price || 0) : 0;
}

function openCartModal() {
    const saved = getSavedCustomer();
    if (saved) {
        if (document.getElementById('co_name') && !document.getElementById('co_name').value) document.getElementById('co_name').value = saved.name || '';
        if (document.getElementById('co_phone') && !document.getElementById('co_phone').value) document.getElementById('co_phone').value = saved.phone || '';
        if (document.getElementById('co_email') && !document.getElementById('co_email').value) document.getElementById('co_email').value = saved.email || '';
        if (document.getElementById('co_gov') && !document.getElementById('co_gov').value) document.getElementById('co_gov').value = saved.governorate || '';
        if (document.getElementById('co_city') && !document.getElementById('co_city').value) document.getElementById('co_city').value = saved.city || '';
        if (document.getElementById('co_addr') && !document.getElementById('co_addr').value) document.getElementById('co_addr').value = saved.address || '';
    }
    const govEl = document.getElementById('co_gov');
    if (govEl && !govEl.dataset.shippingListenerBound) {
        govEl.dataset.shippingListenerBound = '1';
        govEl.addEventListener('change', drawCartBox);
        govEl.addEventListener('input', drawCartBox);
    }
    storeCheckout.renderPaymentAccounts(storeData.settings, 'checkoutPaymentAccounts');
    drawCartBox();
    document.getElementById('cartModal')?.classList.add('open');
}

function drawCartBox() {
    const box = document.getElementById('cartItemsBox');
    const totBox = document.getElementById('cartTotalsBox');
    if (!box || !totBox) return;

    if (!storeCheckout.cart.length) {
        box.innerHTML = '<div style="padding:12px;color:#666">السلة فارغة حالياً.</div>';
    } else {
        box.innerHTML = storeCheckout.cart.map(it => `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid #eee">
                <div>
                    <strong>${storeSync.escapeHtml(it.product_name)}</strong>
                    ${it.variant_name ? `<div style="font-size:12px;color:#666">${storeSync.escapeHtml(it.variant_name)}</div>` : ''}
                    <div style="font-size:12px">${formatPrice(it.unit_price)} × ${it.quantity}</div>
                </div>
                <div style="display:flex;gap:4px">
                    <button type="button" class="btn btn-outline" onclick="storeCheckout.updateQuantity('${storeSync.escapeHtml(it.key)}', ${Number(it.quantity) - 1});updateCartBadge();drawCartBox()">-</button>
                    <button type="button" class="btn btn-outline" onclick="storeCheckout.updateQuantity('${storeSync.escapeHtml(it.key)}', ${Number(it.quantity) + 1});updateCartBadge();drawCartBox()">+</button>
                </div>
            </div>
        `).join('');
    }

    const shippingFee = getSelectedShippingFee();
    const t = storeCheckout.getTotals(shippingFee);
    totBox.innerHTML = `
        <div>المجموع الفرعي: <strong>${formatPrice(t.subtotal)}</strong></div>
        ${shippingFee > 0 ? `<div>رسوم الشحن: <strong>${formatPrice(t.shipping)}</strong></div>` : ''}
        <div>الخصم: <strong>${formatPrice(t.discount)}</strong></div>
        <div style="font-size:15px;margin-top:4px">الإجمالي: <strong>${formatPrice(t.total)}</strong></div>
    `;
}

async function applyStoreCoupon() {
    try {
        const code = document.getElementById('couponCodeInput')?.value || '';
        await storeCheckout.applyCoupon(code);
        drawCartBox();
        alert('تم تطبيق كود الخصم');
    } catch (err) {
        alert(err.message || 'تعذر تطبيق الكود');
    }
}

async function handleCheckoutSubmit(e) {
    e.preventDefault();
    try {
        const cName = document.getElementById('co_name')?.value || '';
        const cPhone = document.getElementById('co_phone')?.value || '';
        const cEmail = document.getElementById('co_email')?.value || '';
        const cGov = document.getElementById('co_gov')?.value || '';
        const cCity = document.getElementById('co_city')?.value || '';
        const cAddr = document.getElementById('co_addr')?.value || '';
        const shippingFee = getSelectedShippingFee();

        saveCustomerProfile({
            name: cName,
            phone: cPhone,
            email: cEmail,
            governorate: cGov,
            city: cCity,
            address: cAddr,
        });

        const fileInp = document.getElementById('co_receipt');
        const receiptFile = fileInp?.files?.[0] || null;
        const calculatedTotalFormatted = formatPrice(storeCheckout.getTotals(shippingFee).total);
        const order = await storeCheckout.submitOrder({
            customerName: cName,
            customerPhone: cPhone,
            customerEmail: cEmail,
            governorate: cGov,
            city: cCity,
            fullAddress: cAddr,
            paymentMethod: document.getElementById('co_payment')?.value || 'bank_transfer',
            receiptFile,
            shippingFee,
            currencyCode: currentCurrency,
            customerNote: document.getElementById('co_note')?.value || '',
        });

        recordCustomerOrder({
            order_number: order.order_number || `ORD-${Date.now().toString().slice(-6)}`,
            total: calculatedTotalFormatted,
            status: normalizeOrderStatusLabel(order.order_status || 'pending_review'),
            raw_status: order.order_status || 'pending_review',
        });

        updateCartBadge();
        closeModal('cartModal');
        e.target.reset();
        alert(`تم استلام طلبك بنجاح! رقم الطلب: ${order.order_number}`);
    } catch (err) {
        alert(err.message || 'تعذر إرسال الطلب');
    }
}

function openPolicyModal(pol) {
    document.getElementById('policyModalTitle').textContent = pol.title_ar || 'سياسة المتجر';
    document.getElementById('policyModalBody').textContent = pol.content_ar || '';
    document.getElementById('policyModal')?.classList.add('open');
}

function normalizeSocialEntries(s) {
    const raw = s.social_links;
    const list = [];
    if (Array.isArray(raw)) {
        raw.forEach(item => {
            if (!item) return;
            const key = item.platform || item.name || item.key || '';
            const url = item.url || item.value || '';
            if (key && url) list.push([String(key), String(url)]);
        });
    } else if (raw && typeof raw === 'object') {
        Object.entries(raw).forEach(([k, v]) => {
            if (k.startsWith('__')) return;
            if (typeof v === 'string' && v.trim()) list.push([k, v.trim()]);
            else if (v && typeof v === 'object' && v.url) list.push([k, String(v.url).trim()]);
        });
    }
    const fallbackKeys = ['snapchat', 'tiktok', 'instagram', 'facebook', 'youtube', 'x'];
    fallbackKeys.forEach(k => {
        if (!list.some(([existing]) => existing.toLowerCase() === k)) {
            const candidate = s[`social_${k}`] || s[`${k}_url`] || s[`${k}_link`] || '';
            if (candidate) list.push([k, String(candidate).trim()]);
        }
    });
    return list;
}

function buildSocialHref(rawUrl) {
    const cleaned = String(rawUrl || '').replace(/^\?+/, '').trim();
    if (!cleaned) return '';
    const withProto = /^https?:\/\//i.test(cleaned) ? cleaned : `https://${cleaned}`;
    return storeSync.safeUrl(withProto);
}

function collectCustomerChannels(s) {
    const rawChannels = Array.isArray(s.customer_service_channels) ? [...s.customer_service_channels] : [];
    const whatsappVal = s.contact_whatsapp || s.whatsapp_number || '';
    if (s.contact_phone && !rawChannels.some(c => String(c.type || '').toLowerCase().includes('phone') || String(c.type || '').includes('هاتف'))) {
        rawChannels.unshift({ type: 'phone', label: 'الهاتف', value: s.contact_phone });
    }
    if (whatsappVal && !rawChannels.some(c => String(c.type || '').toLowerCase().includes('whatsapp') || String(c.type || '').includes('واتساب'))) {
        rawChannels.push({ type: 'whatsapp', label: 'واتساب المتجر', value: whatsappVal });
    }
    if (s.contact_email && !rawChannels.some(c => String(c.type || '').toLowerCase().includes('email') || String(c.type || '').includes('بريد'))) {
        rawChannels.push({ type: 'email', label: 'مراسلة المتجر', value: s.contact_email });
    }
    const mapUrl = storeSync.safeUrl(s.location_map_url || '');
    const addressText = s.address_ar || '';
    if ((mapUrl || addressText) && !rawChannels.some(c => String(c.type || '').toLowerCase().includes('location') || String(c.type || '').includes('موقع'))) {
        rawChannels.push({ type: 'location', label: addressText || 'موقع المتجر', value: mapUrl || addressText });
    }

    return rawChannels.map(ch => {
        const typeStr = String(ch.type || '').toLowerCase();
        const lbl = ch.label || ch.title || ch.type || 'تواصل';
        const val = String(ch.value || ch.number || ch.phone || ch.url || '').trim();
        let href = 'javascript:void(0)';
        let targetAttr = '';
        let icon = '📞';

        if (typeStr.includes('whatsapp') || typeStr.includes('واتساب')) {
            href = `https://wa.me/${val.replace(/[^0-9]/g, '')}`;
            targetAttr = 'target="_blank" rel="noopener"';
            icon = '💬';
        } else if (typeStr.includes('phone') || typeStr.includes('هاتف')) {
            href = `tel:${val}`;
            icon = '📞';
        } else if (typeStr.includes('email') || typeStr.includes('بريد')) {
            href = `mailto:${val}`;
            icon = '✉️';
        } else if (typeStr.includes('complaint') || typeStr.includes('شكاوى')) {
            href = `https://wa.me/${val.replace(/[^0-9]/g, '')}`;
            targetAttr = val ? 'target="_blank" rel="noopener"' : '';
            icon = '💬';
        } else if (storeSync.safeUrl(val)) {
            href = storeSync.safeUrl(val);
            targetAttr = 'target="_blank" rel="noopener"';
            icon = '📍';
        }

        return { label: lbl, value: val, href, targetAttr, icon };
    });
}

function renderFooter() {
    const footer = document.getElementById('storeFooter');
    const grid = document.getElementById('storeFooterGrid');
    if (!footer || !grid) return;

    const s = storeData.settings || {};
    if (s.footer_bg_color) footer.style.background = s.footer_bg_color;
    if (s.footer_text_color) footer.style.color = s.footer_text_color;

    const iconUrl = storeSync.safeUrl(s.footer_store_icon_url || s.logo_url);
    const storeTitle = resolveStoreNameText(s);
    const aboutText = s.footer_about_ar || s.store_description_ar || '';
    const addressText = s.address_ar || '';

    const policiesHtml = (storeData.policies || []).map((p, idx) =>
        `<button type="button" class="footer-policy-item" onclick="openPolicyModal(storeData.policies[${idx}])">• ${storeSync.escapeHtml(p.title_ar || '')}</button>`
    ).join('');

    const channels = collectCustomerChannels(s);
    const channelsHtml = channels.map(ch =>
        `<a class="footer-channel-row" href="${storeSync.escapeHtml(ch.href)}" ${ch.targetAttr}>
            <span>${ch.icon}</span>
            <span>${storeSync.escapeHtml(ch.label)}</span>
            ${ch.value ? `<span style="margin-right:auto;opacity:.75;font-size:11.5px">${storeSync.escapeHtml(ch.value)}</span>` : ''}
        </a>`
    ).join('');

    const socialEntries = normalizeSocialEntries(s)
        .map(([k, url]) => [k, buildSocialHref(url)])
        .filter(([, safe]) => Boolean(safe));

    const socialHtml = socialEntries.map(([k, safeUrl]) => {
        const keyLow = k.toLowerCase();
        const svgIcon = SOCIAL_SVG_MAP[keyLow] || `<span style="font-size:11px;font-weight:800">${storeSync.escapeHtml(k.slice(0, 2).toUpperCase())}</span>`;
        return `<a class="footer-social-icon-btn" href="${storeSync.escapeHtml(safeUrl)}" target="_blank" rel="noopener" title="${storeSync.escapeHtml(k)}" aria-label="${storeSync.escapeHtml(k)}">${svgIcon}</a>`;
    }).join('');

    grid.innerHTML = `
        <div>
            <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px">
                ${iconUrl ? `<img src="${iconUrl}" alt="المتجر" style="width:44px;height:44px;object-fit:contain;border-radius:8px;background:#fff;padding:2px" />` : ''}
                <div style="font-weight:800;font-size:15px">${storeSync.escapeHtml(storeTitle)}</div>
            </div>
            ${aboutText ? `<div style="font-size:13px;opacity:.9;line-height:1.65">${storeSync.escapeHtml(aboutText)}</div>` : ''}
            ${addressText ? `<div style="font-size:12.5px;margin-top:8px;opacity:.88">${storeSync.escapeHtml(addressText)}</div>` : ''}
        </div>
        <div>
            <div style="font-weight:800;margin-bottom:8px">السياسات</div>
            ${policiesHtml || '<span style="font-size:12.5px;opacity:.7">لا توجد سياسات مضافة</span>'}
        </div>
        <div>
            <div style="font-weight:800;margin-bottom:8px">خدمة العملاء</div>
            <div class="footer-scroll-row">${channelsHtml || '<span style="font-size:12.5px;opacity:.7">لا توجد قنوات مضافة</span>'}</div>
        </div>
        <div>
            <div style="font-weight:800;margin-bottom:8px">تابعنا</div>
            <div class="footer-social-row">${socialHtml || '<span style="font-size:12.5px;opacity:.7">لا توجد روابط منصات مضافة</span>'}</div>
        </div>
        <div class="footer-copyright">جميع الحقوق محفوظة © ${storeSync.escapeHtml(storeTitle)}</div>
    `;
}

function runStoreSearch() {
    const q = document.getElementById('storeSearchInput')?.value.trim() || '';
    activeFilter = {
        mode: q ? 'search' : 'home',
        search: q,
        categoryId: '',
        brandId: '',
        sectionObj: null,
        subSectionObj: null,
        label: q ? `نتائج البحث: ${q}` : '',
    };
    renderAllStorefront();
}

function goHomeStorefront() {
    activeFilter = {
        mode: 'home',
        search: '',
        categoryId: '',
        brandId: '',
        sectionObj: null,
        subSectionObj: null,
        label: '',
    };
    const inp = document.getElementById('storeSearchInput');
    if (inp) inp.value = '';
    renderAllStorefront();
}

(function subscribeCustomerOrderUpdates() {
    const { sbUrl, sbKey } = getSafeStoreSbConfig();
    if (!sbUrl || !sbKey) return;
    if (typeof window.supabase === 'undefined' || typeof window.supabase.createClient !== 'function') return;
    const client = window.supabase.createClient(sbUrl, sbKey);
    client
        .channel('storefront-customer-orders-realtime')
        .on(
            'postgres_changes',
            { event: 'UPDATE', schema: 'public', table: 'orders' },
            async () => {
                const profile = getSavedCustomer();
                const modalOpen = document.getElementById('accountModal')?.classList.contains('open');
                if (profile && modalOpen) {
                    await renderCustomerDashboard(profile);
                } else if (profile) {
                    await fetchCustomerOrdersFromSupabase(profile);
                }
            }
        )
        .subscribe();
})();

(async function initStore() {
    document.documentElement.lang = currentLang;
    document.documentElement.dir = currentLang === 'ar' ? 'rtl' : 'ltr';
    const langBtn = document.getElementById('langToggleBtn');
    if (langBtn) langBtn.textContent = currentLang === 'ar' ? 'EN' : 'AR';
    syncCurrencyUi();
    updateCartBadge();
    const { sbUrl, sbKey } = getSafeStoreSbConfig();
    if (sbUrl && sbKey && typeof storeSync !== 'undefined' && typeof storeSync.loadAll === 'function') {
        storeData = await storeSync.loadAll();
        applySettingsToHeader(storeData.settings || {});
    }
    if (typeof renderAllStorefront === 'function') {
        await renderAllStorefront();
    }
})();
