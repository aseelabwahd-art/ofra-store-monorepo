function safeUrl(url) {
    const raw = String(url ?? '').trim();
    if (!raw) return '';
    if (
        raw.startsWith('https://') ||
        raw.startsWith('http://') ||
        raw.startsWith('/') ||
        raw.startsWith('data:image/') ||
        raw.startsWith('data:video/')
    ) {
        return raw;
    }
    return '';
}

function escapeHtmlSafe(val) {
    if (typeof escapeHtml === 'function') return escapeHtml(val);
    return String(val ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

async function loadOrders() {
    try {
        const res = await sbReq('orders?select=*');
        const rows = Array.isArray(res && res.data) ? res.data : [];
        rows.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
        window.state = window.state || {};
        window.state.orders = rows;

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

        if (!rows.length) {
            tb.innerHTML = '<tr><td colspan="8" style="text-align:center;padding:16px;color:#777">لا توجد طلبات واردة حالياً.</td></tr>';
            return;
        }

        tb.innerHTML = rows.map((o, idx) => {
            const addrObj = o.shipping_address && typeof o.shipping_address === 'object' ? o.shipping_address : {};
            const addr = [
                o.governorate || addrObj.governorate,
                o.city || addrObj.city,
                o.full_address || addrObj.full_address
            ].filter(Boolean).join(' - ') || (typeof o.shipping_address === 'string' ? o.shipping_address : '');

            const items = Array.isArray(o.items) ? o.items : [];
            const itemsCount = items.reduce((s, it) => s + Number(it.quantity || 1), 0);
            const receiptUrl = safeUrl(o.payment_receipt_url || o.receipt_url);
            const isNew = o.order_status === 'pending_review';

            return `
                <tr style="${isNew ? 'background:#fffdf5;' : ''}">
                    <td>
                        <strong>${escapeHtmlSafe(o.order_number || String(o.id).slice(0, 8))}</strong>
                        ${isNew ? '<div style="margin-top:4px"><span class="badge">طلب جديد</span></div>' : ''}
                    </td>
                    <td>
                        <div><strong>${escapeHtmlSafe(o.customer_name || '-')}</strong></div>
                        <div style="font-size:12px;color:#555">${escapeHtmlSafe(addr || '-')}</div>
                    </td>
                    <td>
                        <div>${escapeHtmlSafe(o.customer_phone || '-')}</div>
                        <div style="font-size:12px;color:#666">${escapeHtmlSafe(o.customer_email || '-')}</div>
                    </td>
                    <td>
                        <button type="button" class="btn btn-outline" onclick="openOrderItemsModalByIndex(${idx})">
                            عرض المنتجات (${itemsCount || items.length})
                        </button>
                    </td>
                    <td><strong>${escapeHtmlSafe(Number(o.total_amount ?? 0).toLocaleString())}</strong> ${escapeHtmlSafe(o.currency_code || 'YER')}</td>
                    <td>
                        ${receiptUrl
                    ? `<button type="button" class="btn btn-outline" onclick="openReceiptModal('${escapeHtmlSafe(receiptUrl)}')">معاينة الإيصال</button>`
                    : '<span style="font-size:12px;color:#888">بدون إيصال</span>'}
                    </td>
                    <td><span class="badge">${escapeHtmlSafe(statusLabels[o.order_status] || o.order_status || 'قيد المراجعة')}</span></td>
                    <td>
                        <div class="row-actions" style="gap:6px;flex-wrap:wrap">
                            <button type="button" class="btn btn-gold" onclick="updateOrderStatus('${escapeHtmlSafe(String(o.id))}', 'confirmed')">قبول</button>
                            <button type="button" class="btn btn-danger" onclick="updateOrderStatus('${escapeHtmlSafe(String(o.id))}', 'cancelled')">رفض</button>
                            <select onchange="updateOrderStatus('${escapeHtmlSafe(String(o.id))}', this.value)">
                                ${Object.entries(statusLabels).map(([val, lbl]) =>
                        `<option value="${val}" ${o.order_status === val ? 'selected' : ''}>${lbl}</option>`
                    ).join('')}
                            </select>
                        </div>
                    </td>
                </tr>
            `;
        }).join('');
    } catch (err) {
        console.error('loadOrders error:', err);
    }
}

function openOrderItemsModalByIndex(idx) {
    const orders = Array.isArray(window.state?.orders) ? window.state.orders : [];
    const order = orders[idx];
    if (order && typeof openOrderItemsModal === 'function') {
        openOrderItemsModal(order);
    }
}

async function updateOrderStatus(id, order_status) {
    try {
        await sbReq(`orders?id=eq.${encodeURIComponent(String(id))}`, 'PATCH', { order_status });
        showToast('تم تحديث حالة الطلب بنجاح');
        await loadOrders();
    } catch (err) {
        showToast('تعذر تحديث حالة الطلب');
        console.error(err);
    }
}

function openReceiptModal(url) {
    const cleanUrl = safeUrl(url);
    const modal = document.getElementById('receiptModal');
    const img = document.getElementById('receiptModalImg');
    if (!modal || !img || !cleanUrl) return;
    img.src = cleanUrl;
    modal.classList.remove('hidden');
    modal.style.display = 'flex';
}

function closeReceiptModal() {
    const modal = document.getElementById('receiptModal');
    if (!modal) return;
    modal.classList.add('hidden');
    modal.style.display = 'none';
}

function getSafeReceiptUrlLocal(url) {
  if (typeof safeUrl === 'function') return safeUrl(url);
  const raw = String(url ?? '').trim();
  if (!raw) return '';
  if (
    raw.startsWith('https://') ||
    raw.startsWith('http://') ||
    raw.startsWith('/') ||
    raw.startsWith('./') ||
    raw.startsWith('data:image/') ||
    raw.startsWith('data:video/')
  ) {
    return raw;
  }
  return '';
}

function openReceiptModal(url) {
  const cleanUrl = getSafeReceiptUrlLocal(url);
  const modal = document.getElementById('receiptModal');
  const img = document.getElementById('receiptModalImg');
  if (!cleanUrl) {
    if (typeof showToast === 'function') showToast('لا يوجد إيصال مرفق لهذا الطلب');
    return;
  }
  if (!modal || !img) return;
  img.src = cleanUrl;
  modal.classList.remove('hidden');
  modal.style.display = 'flex';
}

function closeReceiptModal() {
  const modal = document.getElementById('receiptModal');
  const img = document.getElementById('receiptModalImg');
  if (modal) {
    modal.classList.add('hidden');
    modal.style.display = 'none';
  }
  if (img) img.src = '';
}

function renderBottomReceiptsNotificationBar(rows) {
  let bar = document.getElementById('ofraBottomReceiptsBar');
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'ofraBottomReceiptsBar';
    bar.style.cssText =
      'position:fixed;bottom:0;left:0;right:0;z-index:120;background:#0d0d0f;color:#fff;' +
      'border-top:2px solid #c6a15b;padding:8px 14px;display:flex;align-items:center;' +
      'justify-content:space-between;gap:12px;flex-wrap:wrap;box-shadow:0 -6px 24px rgba(0,0,0,.28);direction:rtl';
    bar.innerHTML = `
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
        <span style="background:#c6a15b;color:#0d0d0f;font-weight:800;font-size:12px;padding:3px 9px;border-radius:999px">
          إيصالات الدفع (<span id="ofraBottomReceiptsCount">0</span>)
        </span>
        <span id="ofraBottomReceiptsStatus" style="font-size:12.5px;color:#e3c992;font-weight:700">
          متابعة إيصالات الدفع الواردة
        </span>
      </div>
      <div id="ofraBottomReceiptsList" style="display:flex;align-items:center;gap:8px;overflow-x:auto;max-width:100%"></div>
    `;
    document.body.appendChild(bar);
    document.body.style.paddingBottom = '64px';
  }

  const list = Array.isArray(rows) ? rows : [];
  const receipts = list.filter((o) => Boolean(getSafeReceiptUrlLocal(o.payment_receipt_url || o.receipt_url)));
  const countEl = document.getElementById('ofraBottomReceiptsCount');
  const statusEl = document.getElementById('ofraBottomReceiptsStatus');
  const itemsEl = document.getElementById('ofraBottomReceiptsList');
  if (countEl) countEl.textContent = String(receipts.length);
  if (statusEl) {
    statusEl.textContent = receipts.length
      ? `يوجد ${receipts.length} إيصال مرفق — اضغط للمعاينة`
      : 'لا توجد إيصالات دفع مرفقة حالياً';
  }
  if (itemsEl) {
    itemsEl.innerHTML = receipts.slice(0, 6).map((o) => {
      const rUrl = getSafeReceiptUrlLocal(o.payment_receipt_url || o.receipt_url);
      const label = o.order_number || String(o.id || '').slice(0, 8) || 'طلب';
      return `<button type="button" onclick="openReceiptModal('${rUrl}')" style="background:#1a1a1f;color:#fff;border:1px solid #c6a15b;border-radius:8px;padding:4px 9px;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap">${label} — ${o.customer_name || ''}</button>`;
    }).join('');
  }
}

const _origLoadOrders = typeof loadOrders === 'function' ? loadOrders : null;
if (_origLoadOrders) {
  window.loadOrders = async function () {
    await _origLoadOrders();
    renderBottomReceiptsNotificationBar(window.state?.orders || []);
  };
}
