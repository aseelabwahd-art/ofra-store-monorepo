async function loadCustomers() {
    const [{ data: custs }, { data: addrs }] = await Promise.all([
        sbReq('customers?select=*&order=created_at.desc.nullslast&limit=100'),
        sbReq('customer_addresses?select=*&order=created_at.desc.nullslast&limit=200'),
    ]);
    const addrByCust = new Map();
    (addrs || []).forEach(a => {
        if (!addrByCust.has(a.customer_id)) addrByCust.set(a.customer_id, []);
        addrByCust.get(a.customer_id).push(a);
    });
    document.getElementById('customersTable').innerHTML = (custs || []).map(c => {
        const phones = Array.isArray(c.phones) && c.phones.length ? c.phones : (c.phone ? [c.phone] : []);
        const cAddrs = addrByCust.get(c.id) || [];
        return `
      <tr>
        <td><strong>${c.full_name || c.name || '-'}</strong></td>
        <td>${c.email || '-'}</td>
        <td>${phones.map(ph => `<span class="badge" style="direction:ltr">${ph}</span>`).join(' ') || '-'}</td>
        <td>${cAddrs.map(a => `<div style="font-size:12px">• ${a.governorate || ''} ${a.full_address || a.street || ''}</div>`).join('') || '-'}</td>
      </tr>
    `;
    }).join('');
}