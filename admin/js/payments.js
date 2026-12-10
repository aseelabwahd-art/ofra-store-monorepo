function addAnnouncementItem() {
    const inp = document.getElementById('s_new_announcement_text');
    const val = (inp?.value || '').trim();
    if (!val) return;
    if (!Array.isArray(state.announcementItems)) state.announcementItems = [];
    state.announcementItems.push(val);
    inp.value = '';
    renderAnnouncementItems();
}

function removeAnnouncementItem(index) {
    if (!Array.isArray(state.announcementItems)) return;
    state.announcementItems.splice(index, 1);
    renderAnnouncementItems();
}

function renderAnnouncementItems() {
    const box = document.getElementById('announcementItemsList');
    if (!box) return;
    const items = Array.isArray(state.announcementItems) ? state.announcementItems : [];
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

    if (!Array.isArray(state.paymentAccounts)) state.paymentAccounts = [];
    state.paymentAccounts.push({
        name,
        logo,
        logo_url: logo,
        account,
        account_number: account,
        holder,
        holder_name: holder,
    });

    ['pa_name', 'pa_logo', 'pa_account', 'pa_holder'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
    });
    renderPaymentAccounts();
}

function removePaymentAccount(index) {
    if (!Array.isArray(state.paymentAccounts)) return;
    state.paymentAccounts.splice(index, 1);
    renderPaymentAccounts();
}

function renderPaymentAccounts() {
    const box = document.getElementById('paymentAccountsList');
    if (!box) return;
    const list = Array.isArray(state.paymentAccounts) ? state.paymentAccounts : [];
    if (!list.length) {
        box.innerHTML = '<div style="font-size:12.5px;color:#666">لا توجد حسابات بنكية أو محافظ مضافة بعد.</div>';
        return;
    }
    box.innerHTML = list.map((acc, idx) => {
        const logoSrc = acc.logo_url || acc.logo || '';
        const accNum = acc.account_number || acc.account || '';
        const holderName = acc.holder_name || acc.holder || '';
        return `
        <div class="channel-item">
            <div>
                ${safeUrl(logoSrc)
                ? `<img src="${safeUrl(logoSrc)}" alt="${escapeHtml(acc.name)}" style="width:42px;height:42px;object-fit:contain;border-radius:8px;border:1px solid #e5e5e5;background:#fff" />`
                : `<span class="badge">${escapeHtml(acc.name)}</span>`}
            </div>
            <div>
                <strong>${escapeHtml(acc.name)}</strong>
                <div style="font-size:12px;color:#444">رقم الحساب/المحفظة: ${escapeHtml(accNum)}</div>
            </div>
            <div style="font-size:12px;color:#666">${holderName ? `المستفيد: ${escapeHtml(holderName)}` : ''}</div>
            <div><button type="button" class="btn btn-danger" onclick="removePaymentAccount(${idx})">حذف</button></div>
        </div>
    `;
    }).join('');
}

async function loadCoupons() {
    const rows = await sbFetch('coupons?select=*&order=id.desc');
    const tb = document.getElementById('couponsTable');
    if (!tb) return;
    tb.innerHTML = rows.map(c => `
        <tr>
            <td><strong>${escapeHtml(c.code)}</strong></td>
            <td>${c.discount_type === 'percent' ? 'نسبة مئوية (%)' : 'مبلغ ثابت (ر.ي)'}</td>
            <td>${escapeHtml(c.discount_value)}</td>
            <td>${escapeHtml(c.used_count ?? 0)}${c.usage_limit ? ` / ${escapeHtml(c.usage_limit)}` : ''}</td>
            <td>${c.is_active ? '<span class="badge">نشط</span>' : 'معطل'}</td>
            <td><button class="btn btn-danger" onclick="deleteCoupon('${escapeHtml(String(c.id))}')">حذف</button></td>
        </tr>
    `).join('');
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

    const res = await fetch(`${SB_URL}/rest/v1/coupons`, {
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
    loadCoupons();
}

async function deleteCoupon(id) {
    const res = await fetch(`${SB_URL}/rest/v1/coupons?id=eq.${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: sbHeaders(),
    });
    if (!res.ok) return showToast('تعذر حذف الكود');
    showToast('تم حذف الكود');
    loadCoupons();
}