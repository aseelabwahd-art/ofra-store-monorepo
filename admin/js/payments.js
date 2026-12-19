function cardAccounts(card) {
    const list = [card.accounts, card.account_numbers].find(a => Array.isArray(a) && a.length);
    const legacy = card.account_number || card.account || '';
    return (list || [legacy]).map(row => ({
        number: String(typeof row === 'object' ? row?.number ?? row?.account_number ?? row?.account ?? '' : row).trim(),
        label: String(row?.label || '').trim(),
        currency: String(row?.currency || '').trim(),
    })).filter(row => row.number);
}

function paymentCard(card) {
    const accounts = cardAccounts(card);
    const number = accounts[0]?.number || '';
    const logo = card.logo_url || card.logo || '';
    const holder = card.holder_name || card.holder || '';
    return {...card, name: card.name || card.bank_name || card.provider || '',
        logo, logo_url: logo, holder, holder_name: holder, accounts,
        account: number, account_number: number, account_numbers: accounts.map(a => a.number)};
}

function hydratePaymentAccounts(rawAccounts) {
    window.state = window.state || {};
    window.state.paymentAccounts = Array.isArray(rawAccounts) ? rawAccounts.filter(Boolean).map(paymentCard) : [];
    renderPaymentAccounts();
}

function getPaymentAccountsPayload() {
    return (window.state?.paymentAccounts || []).map(card => {
        const accounts = card.accounts || [];
        if (accounts.some(row => !row.number.trim())) {
            throw new Error('أدخل رقم الحساب أو احذف السطر الفارغ قبل الحفظ');
        }
        return paymentCard(card);
    });
}

function changePaymentRows(cardIndex, removeIndex) {
    const rows = window.state.paymentAccounts[cardIndex].accounts;
    if (removeIndex == null) rows.push({number: '', label: '', currency: ''});
    else if (rows.length > 1) rows.splice(removeIndex, 1);
    renderPaymentAccounts();
}

function addAnnouncementItem() {
    const inp = document.getElementById('s_new_announcement_text');
    const val = (inp?.value || '').trim();
    if (!val) return;
    window.state = window.state || {};
    if (!Array.isArray(window.state.announcementItems)) window.state.announcementItems = [];
    window.state.announcementItems.push(val);
    if (typeof announcementItems !== 'undefined' && Array.isArray(announcementItems)) {
        announcementItems.push(val);
    }
    inp.value = '';
    renderAnnouncementItems();
}

function removeAnnouncementItem(index) {
    window.state = window.state || {};
    if (Array.isArray(window.state.announcementItems)) {
        window.state.announcementItems.splice(index, 1);
    }
    if (typeof announcementItems !== 'undefined' && Array.isArray(announcementItems)) {
        announcementItems.splice(index, 1);
    }
    renderAnnouncementItems();
}

function renderAnnouncementItems() {
    const box = document.getElementById('announcementItemsList');
    if (!box) return;
    const items = Array.isArray(window.state?.announcementItems) && window.state.announcementItems.length
        ? window.state.announcementItems
        : (typeof announcementItems !== 'undefined' && Array.isArray(announcementItems) ? announcementItems : []);
    if (!items.length) {
        box.innerHTML = '<span style="font-size:12px;color:#666">لم تُضف نصوص إعلانية متعددة بعد (سيُستخدم النص الإعلاني الأساسي).</span>';
        return;
    }
    box.innerHTML = items.map((txt, idx) => `
        <span class="badge" style="display:inline-flex;align-items:center;gap:6px;padding:6px 10px;font-size:12px">
            <span>${escapeHtml(typeof txt === 'string' ? txt : (txt?.text || ''))}</span>
            <button type="button" onclick="removeAnnouncementItem(${idx})" style="border:none;background:none;color:#c62828;font-weight:800;cursor:pointer;padding:0">✕</button>
        </span>
    `).join('');
}

function addPaymentAccount() {
    const name = (document.getElementById('pa_name')?.value || '').trim();
    const logo = (document.getElementById('pa_logo')?.value || '').trim();
    const account = (document.getElementById('pa_account')?.value || '').trim();
    const holder = (document.getElementById('pa_holder')?.value || '').trim();
    if (!name || !account) return showToast('أدخل اسم البنك/المحفظة ورقم الحساب');

    window.state = window.state || {};
    if (!Array.isArray(window.state.paymentAccounts)) window.state.paymentAccounts = [];
    window.state.paymentAccounts.push({
        name,
        logo,
        logo_url: logo,
        account,
        account_number: account,
        accounts: [{number: account, label: document.getElementById('pa_label')?.value.trim() || '',
            currency: document.getElementById('pa_currency')?.value.trim() || ''}],
        holder,
        holder_name: holder,
    });

    ['pa_name', 'pa_logo', 'pa_account', 'pa_holder', 'pa_label', 'pa_currency'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
    });
    renderPaymentAccounts();
}

function removePaymentAccount(index) {
    if (!Array.isArray(window.state?.paymentAccounts)) return;
    window.state.paymentAccounts.splice(index, 1);
    renderPaymentAccounts();
}

function renderPaymentAccounts() {
    const box = document.getElementById('paymentAccountsList');
    if (!box) return;
    const list = Array.isArray(window.state?.paymentAccounts)
        ? window.state.paymentAccounts
        : [];
    if (!list.length) {
        box.innerHTML = '<div style="font-size:12.5px;color:#666">لا توجد حسابات بنكية أو محافظ مضافة بعد.</div>';
        return;
    }
    box.innerHTML = list.map((acc, idx) => {
        const logoSrc = acc.logo_url || acc.logo || '';
        const inputs = acc.accounts.map((row, i) => `
            <div style="display:flex;flex-wrap:wrap;gap:6px;margin:8px 0">
                ${Object.entries({number:'رقم الحساب',label:'التسمية',currency:'العملة'}).map(([key,title]) => `
                    <label style="flex:1;min-width:100px">${title}
                        <input type="text" value="${escapeHtml(row[key])}"
                            oninput="window.state.paymentAccounts[${idx}].accounts[${i}].${key}=this.value">
                    </label>`).join('')}
                ${acc.accounts.length > 1 ? `<button type="button" class="btn btn-outline" onclick="changePaymentRows(${idx},${i})">حذف الرقم</button>` : ''}
            </div>`).join('');
        const holderName = acc.holder_name || acc.holder || '';
        const safeLogo = typeof safeUrl === 'function' ? safeUrl(logoSrc) : logoSrc;
        return `
        <div class="channel-item">
            <div>
                ${safeLogo
                ? `<img src="${escapeHtml(safeLogo)}" alt="${escapeHtml(acc.name)}" style="width:42px;height:42px;object-fit:contain;border-radius:8px;border:1px solid #e5e5e5;background:#fff" />`
                : `<span class="badge">${escapeHtml(acc.name)}</span>`} </div> <div> <strong>${escapeHtml(acc.name)}</strong> ${inputs}
                <button type="button" class="btn btn-outline" onclick="changePaymentRows(${idx})">+ إضافة رقم لهذه البطاقة</button> </div> <div style="font-size:12px;color:#666">${holderName ? `المستفيد: ${escapeHtml(holderName)}` : ''}</div>
            <div><button type="button" class="btn btn-danger" onclick="removePaymentAccount(${idx})">حذف</button></div>
        </div>
    `;
    }).join('');
}

async function loadCoupons() {
    try {
        const rows = await sbFetch('coupons?select=*&order=id.desc');
        const tb = document.getElementById('couponsTable');
        if (!tb) return;
        const list = Array.isArray(rows) ? rows : [];
        if (!list.length) {
            tb.innerHTML = '<tr><td colspan="6" style="text-align:center;padding:14px;color:#666">لا توجد أكواد خصم حالياً.</td></tr>';
            return;
        }
        tb.innerHTML = list.map(c => `
            <tr>
                <td><strong>${escapeHtml(c.code)}</strong></td>
                <td>${c.discount_type === 'percent' ? 'نسبة مئوية (%)' : 'مبلغ ثابت (ر.ي)'}</td>
                <td>${escapeHtml(c.discount_value)}</td>
                <td>${escapeHtml(c.used_count ?? 0)}${c.usage_limit ? ` / ${escapeHtml(c.usage_limit)}` : ''}</td>
                <td>${c.is_active !== false ? '<span class="badge">نشط</span>' : 'معطل'}</td>
                <td><button type="button" class="btn btn-danger" onclick="deleteCoupon('${escapeHtml(String(c.id))}')">حذف</button></td>
            </tr>
        `).join('');
    } catch (err) {
        console.error('loadCoupons error:', err);
    }
}

async function addCoupon() {
    const code = (document.getElementById('cp_code')?.value || '').trim().toUpperCase();
    const discount_type = document.getElementById('cp_discount_type')?.value || 'percent';
    const discount_value = Number(document.getElementById('cp_discount_value')?.value || 0);
    const min_subtotal_yer = Number(document.getElementById('cp_min_subtotal_yer')?.value || 0);
    const maxRaw = document.getElementById('cp_max_discount_yer')?.value;
    const limRaw = document.getElementById('cp_usage_limit')?.value;
    if (!code || !discount_value) return showToast('أدخل رمز الكود وقيمة الخصم');

    const payload = {
        code,
        discount_type,
        discount_value,
        min_subtotal_yer,
        max_discount_yer: maxRaw ? Number(maxRaw) : null,
        usage_limit: limRaw ? Number(limRaw) : null,
        is_active: true,
    };

    const res = await window.ofraRequest(`${SB_URL}/rest/v1/coupons`, {
        method: 'POST',
        headers: sbHeaders({ 'Content-Type': 'application/json', Prefer: 'return=minimal' }),
        body: JSON.stringify(payload),
    });
    if (!res.ok) return showToast(`تعذر حفظ الكود: ${await res.text()}`);
    showToast('تم حفظ كود الخصم');
    ['cp_code', 'cp_discount_value', 'cp_max_discount_yer', 'cp_usage_limit'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
    });
    await loadCoupons();
}

async function deleteCoupon(id) {
    const res = await window.ofraRequest(`${SB_URL}/rest/v1/coupons?id=eq.${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: sbHeaders(),
    });
    if (!res.ok) return showToast('تعذر حذف الكود');
    showToast('تم حذف الكود');
    await loadCoupons();
}
