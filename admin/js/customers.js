async function loadCustomers() {
    if (!window.OfraAccess?.canOpen('customers')) return;
    try {
        const [{ data: custs }, { data: addrs }] = await Promise.all([
            sbReq('customers?select=*&order=created_at.desc.nullslast&limit=200'),
            sbReq('customer_addresses?select=*&order=created_at.desc.nullslast&limit=500'),
        ]);

        const tb = document.getElementById('customersTable');
        if (!tb || !window.OfraAccess?.canOpen('customers')) return;

        const addrByCust = new Map();
        (addrs || []).forEach(a => {
            const key = String(a.customer_id ?? '');
            if (!addrByCust.has(key)) addrByCust.set(key, []);
            addrByCust.get(key).push(a);
        });

        const rows = Array.isArray(custs) ? custs : [];
        if (!rows.length) {
            tb.innerHTML = '<tr><td colspan="4" style="text-align:center;padding:16px;color:#777">لا يوجد عملاء مسجلون حالياً.</td></tr>';
            return;
        }

        const esc = (v) => (typeof escapeHtml === 'function' ? escapeHtml(v) : String(v ?? ''));

        tb.innerHTML = rows.map(c => {
            const phones = Array.isArray(c.phones) && c.phones.length
                ? c.phones
                : (c.phone ? [c.phone] : []);
            const cAddrs = addrByCust.get(String(c.id ?? '')) || [];

            return `
                <tr>
                    <td><strong>${esc(c.full_name || c.name || '-')}</strong></td>
                    <td>${esc(c.email || '-')}</td>
                    <td>${phones.length ? phones.map(ph => `<span class="badge" style="direction:ltr">${esc(ph)}</span>`).join(' ') : '-'}</td>
                    <td>${cAddrs.length
                    ? cAddrs.map(a => `<div style="font-size:12px">• ${esc([a.governorate, a.city, a.full_address || a.street].filter(Boolean).join(' - '))}</div>`).join('')
                    : '-'}</td>
                </tr>
            `;
        }).join('');
    } catch (err) {
        console.error('loadCustomers error:', err);
    }
}