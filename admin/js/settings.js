let allPolicies = [];
let customerChannels = [];
let announcementItems = [];
let hasCustomerServiceChannelsCol = false;
const appearanceDefaults = {subscribe: ''};
for (const kind of ['brand', 'category']) {
    for (const [key, value] of Object.entries({
        visible: true, mode: 'horizontal', direction: 'rtl', heading: '', title: '', bg: '', font: ''
    })) appearanceDefaults[kind + '_' + key] = value;
}
const containerFields = {visible:'visible', mode:'display_mode', direction:'direction',
    heading:'title', title:'title_color', bg:'bg_color', font:'font_family'};
function normalizedAppearance(raw = {}) {
    const out = {...raw};
    for (const kind of ['brand','category']) {
        const box = raw[kind === 'brand' ? 'brands' : 'categories'] || {};
        for (const [suffix, field] of Object.entries(containerFields)) {
            const key = kind + '_' + suffix;
            const preferred = suffix === 'direction' ? box.slide_direction : null;
            out[key] = preferred || box[field] || (box[field] === false ? false :
                ({visible:box.is_visible, mode:box.slide_mode})[suffix] ?? raw[key] ?? appearanceDefaults[key]);
        }
        const mode = String(out[kind+'_mode']).trim().toLowerCase();
        if (mode === 'marquee_ltr' && !box.slide_direction && !box.direction) out[kind+'_direction']='ltr';
        out[kind+'_mode'] = ['grid','شبكة','شبكية','أعمدة'].includes(mode) ? 'grid' :
            /^(auto|auto_scroll|marquee|marquee_ltr|marquee_rtl|تمرير تلقائي|صف بتمرير تلقائي|متحرك)$/.test(mode) ? 'marquee' : 'horizontal';
    }
    return out;
}
function readAppearance(previous, only) {
    const result = {...previous};
    for (const key of Object.keys(appearanceDefaults)) {
        if (only && !key.startsWith(only + '_')) continue;
        const val = document.getElementById('ofra_' + key).value.trim();
        if (/_(title|bg)$/.test(key) && val && !/^#[a-f0-9]{6}$/i.test(val)) {
            throw new Error('استخدم #RRGGBB لألوان حاويات البراندات والفئات');
        }
        result[key] = key.endsWith('_visible') ? val !== 'false' : val;
    }
    for (const kind of only ? [only] : ['brand','category']) {
        const name = kind === 'brand' ? 'brands' : 'categories';
        const box = {...result[name]};
        for (const [suffix, field] of Object.entries(containerFields)) box[field] = result[kind+'_'+suffix];
        box.slide_direction = box.direction;
        result[name] = box;
    }
    return result;
}

let loadedSettingsId;
async function saveContainer(kind, button) {
    button.disabled = true;
    try {
        if (loadedSettingsId == null) throw new Error('انتظر تحميل إعدادات المتجر');
        const path = 'store_settings?id=eq.' + encodeURIComponent(loadedSettingsId);
        const {data} = await sbReq(path+'&select=social_links,updated_at');
        if (!data?.length) throw new Error('تعذر قراءة الإعدادات');
        const row=data[0];
        const social = Array.isArray(row.social_links) ? {items:row.social_links} : {...row.social_links};
        social.__storefront = readAppearance(social.__storefront,kind);
        const guard = row.updated_at ? '&updated_at=eq.' + encodeURIComponent(row.updated_at) : '';
        const saved = await sbReq(path+guard,'PATCH',{social_links:social,updated_at:new Date().toISOString()},{Prefer:'return=representation'});
        const field = kind==='brand'?'brands':'categories';
        const actual = saved.data?.[0]?.social_links?.__storefront?.[field];
        if (!actual || Object.values(containerFields).some(k=>actual[k]!==social.__storefront[field][k]))
            throw new Error('لم يتم تأكيد الحفظ. تحقق من جلسة المدير والصلاحيات أو أعد تحميل الإعدادات');
        latestSocialLinksFromDb = saved.data[0].social_links;
        showToast('تم حفظ الحاوية في المتجر');
    } catch(error) {
        console.error(error);
        showToast(error.message,true);
    } finally { button.disabled = false; }
}
let latestSocialLinksFromDb = null;

const settingFields = [
    'store_name_ar', 'store_name_en', 'store_description_ar', 'store_description_en',
    'logo_url', 'dark_logo_url', 'favicon_url', 'app_icon_url', 'footer_store_icon_url',
    'primary_color', 'secondary_color', 'background_color', 'surface_color',
    'text_primary_color', 'text_secondary_color', 'font_family_ar', 'font_family_en',
    'announcement_text_ar', 'announcement_text_en', 'announcement_bg_color',
    'announcement_text_color', 'announcement_link', 'footer_bg_color',
    'footer_text_color', 'footer_about_ar', 'contact_email', 'address_ar', 'location_map_url'
];

const VISUAL_BUTTON_CONTROL_KEYS = [
    'nav_act',
    'add_cart',
    'buy_now',
    'shop_now',
    'discount',
    'subscribe',
    'all_btns',
];

function getVisualButtonControlIds(key) {
    return {
        bg: `s_ctrl_${key}_bg`,
        text: `s_ctrl_${key}_text`,
        font: `s_ctrl_${key}_font`,
    };
}

function hydrateVisualButtonControls(settings = {}) {
    const nested = (
        settings &&
        typeof settings.social_links === 'object' &&
        settings.social_links &&
        settings.social_links.__button_controls
    ) ? settings.social_links.__button_controls : {};

    VISUAL_BUTTON_CONTROL_KEYS.forEach((key) => {
        const ids = getVisualButtonControlIds(key);
        const bgEl = document.getElementById(ids.bg);
        const textEl = document.getElementById(ids.text);
        const fontEl = document.getElementById(ids.font);

        const bgProp = `ctrl_${key}_bg`;
        const textProp = `ctrl_${key}_text`;
        const fontProp = `ctrl_${key}_font`;

        if (bgEl) bgEl.value = settings[bgProp] ?? nested[bgProp] ?? '';
        if (textEl) textEl.value = settings[textProp] ?? nested[textProp] ?? '';
        if (fontEl) fontEl.value = settings[fontProp] ?? nested[fontProp] ?? '';
    });
}

function collectVisualButtonControlsPayload(existingSocialLinks = null) {
    const payload = {};
    const nested = {};

    VISUAL_BUTTON_CONTROL_KEYS.forEach((key) => {
        const ids = getVisualButtonControlIds(key);
        const bgVal = document.getElementById(ids.bg)?.value.trim() || '';
        const textVal = document.getElementById(ids.text)?.value.trim() || '';
        const fontVal = document.getElementById(ids.font)?.value.trim() || '';

        const bgProp = `ctrl_${key}_bg`;
        const textProp = `ctrl_${key}_text`;
        const fontProp = `ctrl_${key}_font`;

        payload[bgProp] = bgVal || null;
        payload[textProp] = textVal || null;
        payload[fontProp] = fontVal || null;

        nested[bgProp] = bgVal;
        nested[textProp] = textVal;
        nested[fontProp] = fontVal;
    });

    let baseSocial = {};
    if (Array.isArray(existingSocialLinks)) {
        baseSocial = { items: existingSocialLinks };
    } else if (existingSocialLinks && typeof existingSocialLinks === 'object') {
        baseSocial = { ...existingSocialLinks };
    }
    baseSocial.__button_controls = { ...baseSocial.__button_controls, ...nested };

    return { fields: payload, socialLinksWithControls: baseSocial };
}

const SOCIAL_SVGS = {
    facebook: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M13.5 22v-8.2h2.8l.4-3.2h-3.2V8.5c0-.9.3-1.6 1.6-1.6h1.7V4.1c-.3 0-1.3-.1-2.5-.1-2.5 0-4.1 1.5-4.1 4.2v2.4H7v3.2h2.7V22h3.8z"/></svg>',
    instagram: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/></svg>',
    tiktok: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M19.6 7.4a4.8 4.8 0 0 1-3.1-4.5h-3.2v12.4a2.9 2.9 0 1 1-2.9-2.9c.3 0 .6 0 .8.1V9.6a6.1 6.1 0 1 0 5.3 6V9.2a8 8 0 0 0 4.7 1.5V7.5c-.6 0-1.1 0-1.6-.1z"/></svg>',
    snapchat: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M12 3c-3.1 0-5.1 2.2-5.1 5.2 0 .8.2 1.6.4 2.2-.3.2-.7.3-1.1.3-.4 0-.8-.1-1-.2-.2.6 0 1.3.6 1.7.4.3.9.5 1.3.7-.3.9-1.2 2-2.9 2.5-.3.1-.4.4-.3.7.2.4 1.1.7 2.4.9.2.7.5 1.2.9 1.4.4.2 1 .1 1.8-.1.8-.2 1.8-.4 2.1.3.3.6 1 1 2.2 1s1.9-.4 2.2-1c.3-.7 1.3-.5 2.1-.3.8.2 1.4.3 1.8.1.4-.2.7-.7.9-1.4 1.3-.2 2.2-.5 2.4-.9.1-.3 0-.6-.3-.7-1.7-.5-2.6-1.6-2.9-2.5.4-.2.9-.4 1.3-.7.6-.4.8-1.1.6-1.7-.2.1-.6.2-1 .2-.4 0-.8-.1-1-.3.2-.6.4-1.4.4-2.2C17.1 5.2 15.1 3 12 3z"/></svg>',
    youtube: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M21.6 7.2a2.9 2.9 0 0 0-2-2C17.8 4.7 12 4.7 12 4.7s-5.8 0-7.6.5a2.9 2.9 0 0 0-2 2A30 30 0 0 0 2 12a30 30 0 0 0 .4 4.8 2.9 2.9 0 0 0 2 2c1.8.5 7.6.5 7.6.5s5.8 0 7.6-.5a2.9 2.9 0 0 0 2-2A30 30 0 0 0 22 12a30 30 0 0 0-.4-4.8zM10 15V9l5.2 3-5.2 3z"/></svg>',
    x: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M18.2 3h3l-6.6 7.5L22.3 21h-6l-4.7-6.1L6.2 21h-3l7-8L2.7 3h6.1l4.2 5.6L18.2 3zm-1 16.2h1.7L7.9 4.7H6.1l11.1 14.5z"/></svg>',
};

const CHANNEL_SVGS = {
    whatsapp: '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.2 14.3c-.2.6-1.3 1.1-1.8 1.2-.5.1-1.1.1-1.8-.1-.4-.1-.9-.3-1.6-.6-2.8-1.2-4.6-4-4.8-4.2-.1-.2-1.1-1.5-1.1-2.8s.7-2 1-2.3c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.4.2.5.7 1.8.8 1.9.1.2.1.3 0 .5-.1.2-.2.3-.3.5l-.3.4c-.1.1-.3.3-.1.6.2.3.7 1.2 1.6 2 1.1 1 2 1.3 2.3 1.4.3.1.5.1.6-.1.2-.2.7-.8.9-1.1.2-.3.3-.2.6-.1.2.1 1.5.7 1.8.8.2.1.4.2.5.3.1.2.1.9-.1 1.5z"/></svg>',
    phone: '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1.1-.3 1.2.4 2.5.6 3.9.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1C10.6 21 3 13.4 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.4.2 2.7.6 3.9.1.4 0 .8-.3 1.1l-2.2 1.8z"/></svg>',
    email: '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M4 6h16a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zm8 5L4.8 6.8l-.8 1.2L12 13l8-5-.8-1.2L12 11z"/></svg>',
    location: '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a7 7 0 0 0-7 7c0 5.3 7 13 7 13s7-7.7 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z"/></svg>',
};

function addAnnouncementItem() {
    const inp = document.getElementById('s_new_announcement_text');
    const txt = (inp?.value || '').trim();
    if (!txt) return;
    announcementItems.push(txt);
    window.state = window.state || {};
    window.state.announcementItems = [...announcementItems];
    inp.value = '';
    renderAnnouncementItems();
}

function renderAnnouncementItems() {
    const wrap = document.getElementById('announcementItemsList');
    if (!wrap) return;
    wrap.innerHTML = announcementItems.map((t, i) => `
    <span class="badge">${i + 1}: ${escapeHtml(t)} <a href="#" onclick="event.preventDefault();announcementItems.splice(${i},1);if(window.state)window.state.announcementItems=[...announcementItems];renderAnnouncementItems()">✕</a></span>
  `).join('');
}

function footerWebUrl(value) {
    const text = String(value || '').trim();
    if (!text) return '';
    try {
        const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) ? text : 'https://' + text.replace(/^\/\//,''));
        return ['https:', 'http:'].includes(url.protocol) ? url.href : '';
    } catch { return ''; }
}

function buildChannelHref(ch) {
    const val = (ch.value || '').trim();
    if (!val) return '#';
    if (ch.type === 'phone') return /^tel:/i.test(val) ? val : `tel:${val.replace(/[^+\d]/g, '')}`;
    if (ch.type === 'whatsapp') {
        if (/^[+0-9().\s-]+$/.test(val)) return 'https://wa.me/' + val.replace(/\D/g,'').replace(/^00/,'');
        const url = footerWebUrl(val);
        return url && /(^|\.)(wa\.me|whatsapp\.com)$/i.test(new URL(url).hostname) ? url : '#';
    }
    if (ch.type === 'email') return /^mailto:/i.test(val) ? val : `mailto:${val}`;
    if (ch.type === 'location') {
        if (/^https?:\/\//i.test(val)) return footerWebUrl(val) || '#';
        return `https://maps.google.com/?q=${encodeURIComponent(val)}`;
    }
    return footerWebUrl(val) || '#';
}

function addCustomerChannel() {
    const type = document.getElementById('cs_type').value;
    const label = document.getElementById('cs_label').value.trim() || type;
    const value = document.getElementById('cs_value').value.trim();
    if (!value) { showToast('أدخل الرقم أو البريد أو رابط/عنوان الموقع'); return; }
    customerChannels.push({ id: String(Date.now()), type, label, value });
    document.getElementById('cs_label').value = '';
    document.getElementById('cs_value').value = '';
    renderCustomerChannels();
    renderFooterPreview();
}

function removeCustomerChannel(id) {
    customerChannels = customerChannels.filter(x => x.id !== id);
    renderCustomerChannels();
    renderFooterPreview();
}

function renderCustomerChannels() {
    const wrap = document.getElementById('csChannelsList');
    if (!wrap) return;
    if (!customerChannels.length) {
        wrap.innerHTML = '<div style="font-size:12.5px;color:#777">لم تُضف قنوات خدمة عملاء بعد.</div>';
        return;
    }
    const names = { whatsapp: 'واتساب', phone: 'هاتف', email: 'بريد', location: 'موقع/خريطة' };
    wrap.innerHTML = customerChannels.map(ch => `
    <div class="channel-item">
      <div><span class="badge">${escapeHtml(names[ch.type] || ch.type)}</span></div>
      <div><strong>${escapeHtml(ch.label)}</strong></div>
      <div style="direction:ltr;text-align:right">${escapeHtml(ch.value)}</div>
      <button type="button" class="btn btn-danger" onclick="removeCustomerChannel('${escapeHtml(String(ch.id))}')">حذف</button>
    </div>
  `).join('');
}

function renderFooterPreview() {
    const box = document.getElementById('footerLivePreview');
    if (!box) return;
    const bg = document.getElementById('s_footer_bg_color')?.value.trim() || '#0D0D0D';
    const fg = document.getElementById('s_footer_text_color')?.value.trim() || '#FFFFFF';
    const nameAr = document.getElementById('s_store_name_ar')?.value.trim() || 'أوفرا ستور';
    const iconUrl = document.getElementById('s_footer_store_icon_url')?.value.trim() || document.getElementById('s_logo_url')?.value.trim() || '';
    const aboutAr = document.getElementById('s_footer_about_ar')?.value.trim() || document.getElementById('s_store_description_ar')?.value.trim() || '';
    const subscribe = document.getElementById('ofra_subscribe')?.value.trim() || 'اشترك في النشرة البريدية';
    const addressAr = document.getElementById('s_address_ar')?.value.trim() || '';
    const mapUrl = document.getElementById('s_location_map_url')?.value.trim() || '';
    const email = document.getElementById('s_contact_email')?.value.trim() || '';

    const channelNames = {phone:'الهاتف', whatsapp:'واتساب', email:'البريد', location:'الموقع'};
    const seen = new Set();
    const extraChannels = customerChannels.filter(ch => {
        const href = buildChannelHref(ch);
        if (href === '#' || seen.has(href)) return false;
        seen.add(href);
        return true;
    }).map(ch => ({...ch, label: ch.label && ch.label !== ch.type ? ch.label : channelNames[ch.type] || ch.type}));
    if (email && !extraChannels.some(c => c.type === 'email')) {
        extraChannels.push({ id: 'auto_email', type: 'email', label: 'مراسلة المتجر', value: email });
    }
    if ((mapUrl || addressAr) && !extraChannels.some(c => c.type === 'location')) {
        extraChannels.push({ id: 'auto_loc', type: 'location', label: addressAr || 'الموقع والخريطة', value: mapUrl || addressAr });
    }

    const socials = [
        { key: 'facebook', name: 'Facebook', url: document.getElementById('soc_facebook')?.value.trim() },
        { key: 'instagram', name: 'Instagram', url: document.getElementById('soc_instagram')?.value.trim() },
        { key: 'tiktok', name: 'TikTok', url: document.getElementById('soc_tiktok')?.value.trim() },
        { key: 'snapchat', name: 'Snapchat', url: document.getElementById('soc_snapchat')?.value.trim() },
        { key: 'youtube', name: 'YouTube', url: document.getElementById('soc_youtube')?.value.trim() },
        { key: 'x', name: 'X', url: document.getElementById('soc_x')?.value.trim() },
    ].map(s => ({...s,url:footerWebUrl(s.url)})).filter(s => s.url);

    const footerPolicies = allPolicies.filter(p => p.is_active !== false && p.show_in_footer !== false);

    box.style.background = bg;
    box.style.color = fg;
    const safeIcon = typeof safeUrl === 'function' ? safeUrl(iconUrl) : iconUrl;
    box.innerHTML = `
    <div style="font-size:12px;opacity:.75;margin-bottom:10px">معاينة التذييل كما سيظهر للعملاء:</div>
    <div class="footer-preview-grid">
      <div>
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">
          ${safeIcon ? `<img src="${escapeHtml(safeIcon)}" alt="" style="width:32px;height:32px;object-fit:contain;border-radius:6px;background:#fff;padding:2px" />` : ''}
          <strong>${escapeHtml(nameAr)}</strong>
        </div>
        <div style="font-size:12.5px;opacity:.88;white-space:pre-line">${escapeHtml(aboutAr)}</div>
      </div>
      <div ${footerPolicies.length ? '' : 'hidden'}>
        <strong style="display:block;margin-bottom:6px">السياسات</strong>
        ${footerPolicies.map(p => `<div style="font-size:12.5px;margin-bottom:4px">• ${escapeHtml(p.title_ar)}</div>`).join('')}
      </div>
      <div ${extraChannels.length ? '' : 'hidden'}>
        <strong style="display:block;margin-bottom:6px">خدمة العملاء</strong>
        <div class="footer-preview-links">
        ${extraChannels.map(ch => `
          <a class="footer-icon-btn" style="color:${escapeHtml(fg)}" href="${escapeHtml(buildChannelHref(ch))}" target="_blank" rel="noopener">
            ${CHANNEL_SVGS[ch.type] || ''}
            <span>${escapeHtml(ch.label)}</span>
          </a>
        `).join('')}
        </div>
      </div>
      <div ${socials.length ? '' : 'hidden'}>
        <strong style="display:block;margin-bottom:6px">تابعنا</strong>
        <div class="footer-preview-links">
        ${socials.map(s => `
          <a class="social-icon-link" style="color:${escapeHtml(fg)}" href="${escapeHtml(s.url)}" target="_blank" rel="noopener" title="${escapeHtml(s.name)}">
            ${SOCIAL_SVGS[s.key] || escapeHtml(s.name)}
          </a>
        `).join('')}
        </div>
      </div>
    </div>
    <div class="footer-preview-newsletter">
      <div>${escapeHtml(subscribe)}</div>
      <div class="footer-preview-field"><span>البريد الإلكتروني</span><strong>اشتراك</strong></div>
      <div>جميع الحقوق محفوظة © ${escapeHtml(nameAr)}</div>
    </div>
  `;
    const button = box.querySelector('.footer-preview-field strong');
    button.style.backgroundColor = document.getElementById('s_ctrl_subscribe_bg')?.value.trim() || '#111111';
    button.style.color = document.getElementById('s_ctrl_subscribe_text')?.value.trim() || '#FFFFFF';
    button.style.fontFamily = document.getElementById('s_ctrl_subscribe_font')?.value.trim() || 'inherit';
}

async function loadStoreSettings() {
    try {
        const { data } = await sbReq('store_settings?select=*&order=updated_at.desc.nullslast&limit=1');
        if (!Array.isArray(data) || !data[0]) throw new Error('لم يُعثر على إعدادات المتجر');
        const row = data[0];
        loadedSettingsId = row.id;
        latestSocialLinksFromDb = row.social_links ?? null;
        hasCustomerServiceChannelsCol = Object.prototype.hasOwnProperty.call(row, 'customer_service_channels');

        settingFields.forEach(f => {
            const el = document.getElementById('s_' + f);
            if (el && row[f] !== undefined && row[f] !== null) el.value = row[f];
        });
        if (document.getElementById('s_announcement_active')) {
            document.getElementById('s_announcement_active').value = String(Boolean(row.announcement_active));
        }
        if (document.getElementById('s_announcement_interval_sec')) {
            document.getElementById('s_announcement_interval_sec').value = row.announcement_interval_sec || 5;
        }
        if (document.getElementById('s_announcement_display_mode')) {
            const select = document.getElementById('s_announcement_display_mode');
            const mode = row.announcement_display_mode || 'rotate';
            if (!Array.from(select.options).some(option => option.value === mode)) {
                select.add(new Option('طريقة محفوظة غير معروفة: ' + mode, mode));
            }
            select.value = mode;
        }
        announcementItems = Array.isArray(row.announcement_items) ? [...row.announcement_items] : [];
        window.state = window.state || {};
        window.state.announcementItems = [...announcementItems];
        renderAnnouncementItems();

        if (typeof hydratePaymentAccounts === 'function') hydratePaymentAccounts(row.payment_accounts);

        const soc = (row.social_links && typeof row.social_links === 'object') ? row.social_links : {};
        for (const key of ['facebook','instagram','tiktok','snapchat','youtube','x']) {
            const field = document.getElementById('soc_' + key);
            const raw = soc[key] ?? (key === 'x' ? soc.twitter : null);
            if (field) field.value = typeof raw === 'object' ? raw?.url || raw?.link || '' : raw || '';
        }

        for (const [key, fallback] of Object.entries(appearanceDefaults)) {
            document.getElementById('ofra_' + key).value = String(normalizedAppearance(soc.__storefront ?? {})[key] ?? fallback);
        }
        hydrateVisualButtonControls(row);
        window.ofraHeaderSettings = row;
        window.dispatchEvent(new Event('ofra-header-loaded'));

        customerChannels = Array.isArray(row.customer_service_channels) ? row.customer_service_channels : [];
        {
            if (row.contact_whatsapp && !customerChannels.some(c=>c.type==='whatsapp')) customerChannels.push({ id: 'init_wa', type: 'whatsapp', label: 'واتساب', value: row.contact_whatsapp });
            if (row.contact_phone && !customerChannels.some(c=>c.type==='phone')) customerChannels.push({ id: 'init_ph', type: 'phone', label: 'هاتف', value: row.contact_phone });
        }
        renderCustomerChannels();
        renderFooterPreview();
    } catch (err) {
        console.error('loadStoreSettings error:', err);
        showToast('تعذر تحميل إعدادات المتجر: ' + err.message, true);
    }
}

async function saveStoreSettings() {
    let paymentAccounts;
    try {
        paymentAccounts = getPaymentAccountsPayload();
    } catch (error) {
        return showToast(error.message || 'تعذر قراءة حسابات الدفع', true);
    }
    const interval = Number(document.getElementById('s_announcement_interval_sec').value);
    if (!Number.isInteger(interval) || interval < 1 || interval > 86400) {
        showToast('حدّد مدة من ثانية إلى 86400 ثانية', true);
        return;
    }
    const firstWa = customerChannels.find(c => c.type === 'whatsapp')?.value || null;
    const firstPh = customerChannels.find(c => c.type === 'phone')?.value || null;
    const baseSocialLinks = {
        facebook: document.getElementById('soc_facebook').value.trim() || null,
        instagram: document.getElementById('soc_instagram').value.trim() || null,
        tiktok: document.getElementById('soc_tiktok').value.trim() || null,
        snapchat: document.getElementById('soc_snapchat').value.trim() || null,
        youtube: document.getElementById('soc_youtube').value.trim() || null,
        x: document.getElementById('soc_x').value.trim() || null,
    };

    // The identity form owns the newsletter, not the independent layout editors.
    if (loadedSettingsId == null) return showToast('انتظر تحميل الإعدادات', true);
    const latest = await sbReq('store_settings?id=eq.' + encodeURIComponent(loadedSettingsId) + '&select=social_links,updated_at');
    const current = latest.data?.[0];
    if (!current) throw new Error('تعذر تحديث إعدادات المتجر');
    const social = Array.isArray(current.social_links) ? { items: current.social_links } : current.social_links;
    const socialLinksWithControls = { ...social };
    for (const [key, value] of Object.entries(baseSocialLinks)) {
        const previous = social?.[key];
        if (previous && typeof previous === 'object' && !Array.isArray(previous)) {
            const property = 'url' in previous ? 'url' : 'link';
            socialLinksWithControls[key] = {...previous, [property]:value};
        } else {
            socialLinksWithControls[key] = value;
        }
    }
    socialLinksWithControls.__storefront = {
        ...current.social_links?.__storefront, subscribe:document.getElementById('ofra_subscribe').value.trim()
    };
    const payload = {
        announcement_active: document.getElementById('s_announcement_active').value === 'true',
        announcement_interval_sec: interval,
        announcement_display_mode: document.getElementById('s_announcement_display_mode').value || 'rotate',
        announcement_items: announcementItems,
        payment_accounts: paymentAccounts,
        social_links: socialLinksWithControls,
        contact_whatsapp: firstWa,
        contact_phone: firstPh,
        updated_at: new Date().toISOString(),
    };
    if (hasCustomerServiceChannelsCol) {
        payload.customer_service_channels = customerChannels;
    }
    settingFields.forEach(f => {
        const el = document.getElementById('s_' + f);
        if (el) payload[f] = el.value.trim() || null;
    });
    const {data: updated} = await sbReq('store_settings?id=eq.' + encodeURIComponent(loadedSettingsId) + (current.updated_at ? '&updated_at=eq.' + encodeURIComponent(current.updated_at) : ''), 'PATCH', payload, { Prefer: 'return=representation' });
    if (!Array.isArray(updated) || !updated.length) {
        showToast('لم يتم تحديث إعدادات المتجر، تحقق من صلاحيات الحفظ', true);
        throw new Error('No store settings row updated');
    }
    latestSocialLinksFromDb = socialLinksWithControls;
    renderFooterPreview();
    showToast('تم حفظ إعدادات الهوية والتذييل وحسابات البنوك والمحافظ');
}

async function loadPolicies() {
    try {
        const { data } = await sbReq('policies?select=*&order=sort_order.asc.nullslast');
        allPolicies = Array.isArray(data) ? data : [];
        const tableEl = document.getElementById('policiesTable');
        if (tableEl) {
            tableEl.innerHTML = allPolicies.map(p => `
              <tr>
                <td><strong>${escapeHtml(p.title_ar)}</strong></td>
                <td>${escapeHtml(p.slug)}</td>
                <td>${p.show_in_footer ? 'نعم' : 'لا'}</td>
                <td>${escapeHtml(p.sort_order ?? 1)}</td>
                <td class="row-actions">
                  <button type="button" class="btn btn-outline" onclick='editPolicy(${JSON.stringify(p)})'>تعديل</button>
                  <button type="button" class="btn btn-danger" onclick="deleteRow('policies','${escapeHtml(String(p.id))}',loadPolicies)">حذف</button>
                </td>
              </tr>
            `).join('');
        }
        renderFooterPreview();
    } catch (err) {
        console.error('loadPolicies error:', err);
    }
}

function editPolicy(p) {
    document.getElementById('pol_id').value = p.id;
    document.getElementById('pol_title_ar').value = p.title_ar || '';
    document.getElementById('pol_slug').value = p.slug || '';
    document.getElementById('pol_content_ar').value = p.content_ar || '';
    document.getElementById('pol_sort_order').value = p.sort_order ?? 1;
    document.getElementById('pol_show_in_footer').value = String(Boolean(p.show_in_footer));
    document.getElementById('pol_is_active').value = String(Boolean(p.is_active));
}

function resetPolicyForm() {
    ['pol_id', 'pol_title_ar', 'pol_slug', 'pol_content_ar'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
    });
    document.getElementById('pol_sort_order').value = 1;
    document.getElementById('pol_show_in_footer').value = 'true';
    document.getElementById('pol_is_active').value = 'true';
}

async function savePolicy() {
    const id = document.getElementById('pol_id').value.trim();
    const titleAr = document.getElementById('pol_title_ar').value.trim();
    const slug = document.getElementById('pol_slug').value.trim();
    if (!titleAr) { showToast('أدخل عنوان السياسة'); return; }
    if (!slug) { showToast('أدخل الرابط المختصر للسياسة'); return; }
    const payload = {
        title_ar: titleAr,
        slug,
        content_ar: document.getElementById('pol_content_ar').value.trim(),
        sort_order: parseInt(document.getElementById('pol_sort_order').value || '1', 10),
        show_in_footer: document.getElementById('pol_show_in_footer').value === 'true',
        is_active: document.getElementById('pol_is_active').value === 'true',
        updated_at: new Date().toISOString(),
    };
    if (id) await sbReq(`policies?id=eq.${encodeURIComponent(id)}`, 'PATCH', payload);
    else await sbReq('policies', 'POST', payload);
    resetPolicyForm();
    await loadPolicies();
    showToast('تم حفظ السياسة');
}
