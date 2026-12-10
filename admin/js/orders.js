async function loadOrders() {
    const rows = await sbFetch('orders?select=*&order=created_at.desc.nullslast');
    state.orders = rows;
    const tb = document.getElementById('ordersTable');
    if (!tb) return;

    const statusLabels = {
        pending_review: 'قيد المراجعة',
        confirmed: 'مؤكد',
        preparing: 'قيد التجهيز',
        shipped: 'تم الشحن',
        delivered: 'تم التسليم',
        cancelled: 'ملغي',
    };

    tb.innerHTML = rows.map((o, idx) => {
        const addr = o.shipping_address && typeof o.shipping_address === 'object'
            ? [o.shipping_address.governorate, o.shipping_address.city, o.shipping_address.full_address].filter(Boolean).join(' - ')
            : (o.shipping_address || '');
        const items = Array.isArray(o.items) ? o.items : [];
        const itemsCount = items.reduce((s, it) => s + Number(it.quantity || 1), 0);
        const receiptUrl = safeUrl(o.payment_receipt_url);

        return `
            <tr>
                <td><strong>${escapeHtml(o.order_number || String(o.id).slice(0, 8))}</strong></td>
                <td>
                    <div><strong>${escapeHtml(o.customer_name || '')}</strong></div>
                    <div style="font-size:12px;color:#555">${escapeHtml(addr)}</div>
                </td>
                <td>
                    <div>${escapeHtml(o.customer_phone || '')}</div>
                    <div style="font-size:12px;color:#666">${escapeHtml(o.customer_email || '')}</div>
                </td>
                <td>
                    <button type="button" class="btn btn-outline" onclick="openOrderItemsModalByIndex(${idx})">
                        عرض المنتجات (${itemsCount || items.length})
                    </button>
                </td>
                <td><strong>${escapeHtml(o.total_amount ?? 0)}</strong> ${escapeHtml(o.currency_code || 'YER')}</td>
                <td>
                    ${receiptUrl
                ? `<button type="button" class="btn btn-outline" onclick="openReceiptModal('${receiptUrl}')">معاينة الإيصال</button>`
                : '<span style="font-size:12px;color:#888">بدون إيصال</span>'}
                </td>
                <td><span class="badge">${escapeHtml(statusLabels[o.order_status] || o.order_status || 'قيد المراجعة')}</span></td>
                <td>
                    <select onchange="updateOrderStatus('${escapeHtml(String(o.id))}', this.value)">
                        ${Object.entries(statusLabels).map(([val, lbl]) =>
                    `<option value="${val}" ${o.order_status === val ? 'selected' : ''}>${lbl}</option>`
                ).join('')}
                    </select>
                </td>
            </tr>
        `;
    }).join('');
}

function openOrderItemsModalByIndex(idx) {
    const order = Array.isArray(state.orders) ? state.orders[idx] : null;
    if (order && typeof openOrderItemsModal === 'function') {
        openOrderItemsModal(order);
    }
}

async function updateOrderStatus(id, order_status) {
    const res = await fetch(`${SB_URL}/rest/v1/orders?id=eq.${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: sbHeaders({ 'Content-Type': 'application/json', Prefer: 'return=minimal' }),
        body: JSON.stringify({ order_status }),
    });
    if (!res.ok) return showToast('تعذر تحديث حالة الطلب');
    showToast('تم تحديث حالة الطلب');
    loadOrders();
}

function openReceiptModal(url) {
    const modal = document.getElementById('receiptModal');
    const img = document.getElementById('receiptModalImg');
    if (!modal || !img) return;
    img.src = url;
    modal.classList.remove('hidden');
    modal.style.display = 'flex';
}

function closeReceiptModal() {
    const modal = document.getElementById('receiptModal');
    if (!modal) return;
    modal.classList.add('hidden');
    modal.style.display = 'none';
}