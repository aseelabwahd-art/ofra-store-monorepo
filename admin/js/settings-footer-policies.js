// قنوات خدمة العملاء ومعاينة الفوتر والسياسات - مفصول من settings.js

function buildChannelHref(ch) {
    const val = (ch.value || '').trim();
    if (!val) return '#';
    if (ch.type === 'phone') return `tel:${val.replace(/[^+\d]/g, '')}`;
    if (ch.type === 'whatsapp') return `https://wa.me/${val.replace(/[^\d]/g, '')}`;
    if (ch.type === 'email') return `mailto:${val}`;
    if (ch.type === 'location') {
        if (val.startsWith('http://') || val.startsWith('https://')) return val;
        return `https://maps.google.com/?q=${encodeURIComponent(val)}`;
    }
    return val;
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
    const aboutAr = document.getElementById('s_footer_about_ar')?.value.trim() || '';
    const addressAr = document.getElementById('s_address_ar')?.value.trim() || '';
    const mapUrl = document.getElementById('s_location_map_url')?.value.trim() || '';
    const email = document.getElementById('s_contact_email')?.value.trim() || '';

    const extraChannels = [...customerChannels];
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
    ].filter(s => s.url);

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
        <div style="font-size:12.5px;opacity:.88">${escapeHtml(aboutAr || 'معلومات المتجر ونبذة عن العلامة التجارية.')}</div>
      </div>
      <div>
        <strong style="display:block;margin-bottom:6px">السياسات</strong>
        ${footerPolicies.length ? footerPolicies.map(p => `<div style="font-size:12.5px;margin-bottom:4px">• ${escapeHtml(p.title_ar)}</div>`).join('') : '<div style="font-size:12px;opacity:.7">لا توجد سياسات مفعلة للفوتر</div>'}
      </div>
      <div>
        <strong style="display:block;margin-bottom:6px">خدمة العملاء</strong>
        ${extraChannels.length ? extraChannels.map(ch => `
          <a class="footer-icon-btn" style="color:${escapeHtml(fg)}" href="${escapeHtml(buildChannelHref(ch))}" target="_blank" rel="noopener">
            ${CHANNEL_SVGS[ch.type] || ''}
            <span>${escapeHtml(ch.label)}</span>
          </a>
        `).join('') : '<div style="font-size:12px;opacity:.7">أضف أرقام الهاتف والواتساب والبريد والموقع</div>'}
      </div>
      <div>
        <strong style="display:block;margin-bottom:6px">تابعنا</strong>
        ${socials.length ? socials.map(s => `
          <a class="social-icon-link" style="color:${escapeHtml(fg)}" href="${escapeHtml(s.url)}" target="_blank" rel="noopener" title="${escapeHtml(s.name)}">
            ${SOCIAL_SVGS[s.key] || escapeHtml(s.name)}
          </a>
        `).join('') : '<div style="font-size:12px;opacity:.7">أدخل روابط التواصل الاجتماعي</div>'}
      </div>
    </div>
  `;
}

async function loadStoreSettings() {
    try {
        const { data } = await sbReq('store_settings?select=*&limit=1');
        if (!Array.isArray(data) || !data[0]) return;
        const row = data[0];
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
            document.getElementById('s_announcement_display_mode').value = row.announcement_display_mode || 'rotate';
        }
        announcementItems = Array.isArray(row.announcement_items) ? [...row.announcement_items] : [];
        window.state = window.state || {};
        window.state.announcementItems = [...announcementItems];
        renderAnnouncementItems();

        if (typeof hydratePaymentAccounts === 'function') hydratePaymentAccounts(row.payment_accounts);

        const soc = (row.social_links && typeof row.social_links === 'object') ? row.social_links : {};
        if (document.getElementById('soc_facebook')) document.getElementById('soc_facebook').value = soc.facebook || '';
        if (document.getElementById('soc_instagram')) document.getElementById('soc_instagram').value = soc.instagram || '';
        if (document.getElementById('soc_tiktok')) document.getElementById('soc_tiktok').value = soc.tiktok || '';
        if (document.getElementById('soc_snapchat')) document.getElementById('soc_snapchat').value = soc.snapchat || '';
        if (document.getElementById('soc_youtube')) document.getElementById('soc_youtube').value = soc.youtube || '';
        if (document.getElementById('soc_x')) document.getElementById('soc_x').value = soc.x || soc.twitter || '';

        customerChannels = Array.isArray(row.customer_service_channels) ? row.customer_service_channels : [];
        if (!customerChannels.length) {
            if (row.contact_whatsapp) customerChannels.push({ id: 'init_wa', type: 'whatsapp', label: 'واتساب', value: row.contact_whatsapp });
            if (row.contact_phone) customerChannels.push({ id: 'init_ph', type: 'phone', label: 'هاتف', value: row.contact_phone });
        }
        renderCustomerChannels();
        renderFooterPreview();
    } catch (err) {
        console.error('loadStoreSettings error:', err);
    }
}

async function saveStoreSettings() {
    const firstWa = customerChannels.find(c => c.type === 'whatsapp')?.value || null;
    const firstPh = customerChannels.find(c => c.type === 'phone')?.value || null;
    const socialLinks = {
        facebook: document.getElementById('soc_facebook').value.trim() || null,
        instagram: document.getElementById('soc_instagram').value.trim() || null,
        tiktok: document.getElementById('soc_tiktok').value.trim() || null,
        snapchat: document.getElementById('soc_snapchat').value.trim() || null,
        youtube: document.getElementById('soc_youtube').value.trim() || null,
        x: document.getElementById('soc_x').value.trim() || null,
    };
    const payload = {
        announcement_active: document.getElementById('s_announcement_active').value === 'true',
        announcement_interval_sec: parseInt(document.getElementById('s_announcement_interval_sec').value || '5', 10),
        announcement_display_mode: document.getElementById('s_announcement_display_mode').value || 'rotate',
        announcement_items: announcementItems,
        payment_accounts: typeof getPaymentAccountsPayload === 'function' ? getPaymentAccountsPayload() : [],
        social_links: socialLinks,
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
    await sbReq('store_settings?id=eq.1', 'PATCH', payload, { Prefer: 'return=representation' });
    renderFooterPreview();
    showToast('تم حفظ إعدادات الهوية والتذييل وحسابات البنوك والمحافظ');
}

async function loadPolicies() {
    try {
        const { data } = await sbReq('store_policies?select=*&order=sort_order.asc.nullslast');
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
                  <button type="button" class="btn btn-danger" onclick="deleteRow('store_policies','${escapeHtml(String(p.id))}',loadPolicies)">حذف</button>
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
    const payload = {
        title_ar: document.getElementById('pol_title_ar').value.trim(),
        slug: document.getElementById('pol_slug').value.trim(),
        content_ar: document.getElementById('pol_content_ar').value.trim(),
        sort_order: parseInt(document.getElementById('pol_sort_order').value || '1', 10),
        show_in_footer: document.getElementById('pol_show_in_footer').value === 'true',
        is_active: document.getElementById('pol_is_active').value === 'true',
        updated_at: new Date().toISOString(),
    };
    if (id) await sbReq(`store_policies?id=eq.${encodeURIComponent(id)}`, 'PATCH', payload);
    else await sbReq('store_policies', 'POST', payload);
    resetPolicyForm();
    await loadPolicies();
    showToast('تم حفظ السياسة');
}
