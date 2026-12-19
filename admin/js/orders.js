function safeUrl(url) {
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

function escapeHtmlSafe(val) {
    if (typeof escapeHtml === 'function') return escapeHtml(val);
    return String(val ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function getSafeReceiptUrlLocal(url) {
    return safeUrl(url);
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
            const label = escapeHtmlSafe(o.order_number || String(o.id || '').slice(0, 8) || 'طلب');
            const custName = escapeHtmlSafe(o.customer_name || '');
            return `<button type="button" onclick="openReceiptModal('${escapeHtmlSafe(rUrl)}')" style="background:#1a1a1f;color:#fff;border:1px solid #c6a15b;border-radius:8px;padding:4px 9px;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap">${label} — ${custName}</button>`;
        }).join('');
    }
}

async function loadOrders() {
    try {
        const res = await sbReq('orders?select=*');
        const rows = Array.isArray(res && res.data) ? res.data : [];
        rows.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
        window.state = window.state || {};
        window.state.orders = rows;

        const tb = document.getElementById('ordersTable');
        if (tb) {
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
            } else {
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
            }
        }

        renderBottomReceiptsNotificationBar(rows);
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

(function initStrongOrderAlert() {
    if (typeof window === 'undefined' || window.__OFRA_STRONG_ORDER_ALERT__) return;
    window.__OFRA_STRONG_ORDER_ALERT__ = true;

    const STORAGE_SEEN_KEY = 'ofra_seen_order_ids_v1';
    const POLL_MS = 5000;
    const originalTitle = document.title;

    let initialized = false;
    let seenIds = new Set();
    let audioCtx = null;
    let titleBlinkTimer = null;

    try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_SEEN_KEY) || '[]');
        if (Array.isArray(saved)) seenIds = new Set(saved.map(String));
    } catch (_) { }

    function saveSeenIds() {
        try {
            localStorage.setItem(STORAGE_SEEN_KEY, JSON.stringify(Array.from(seenIds).slice(-300)));
        } catch (_) { }
    }

    function ensureAudioContext() {
        try {
            const Ctx = window.AudioContext || window.webkitAudioContext;
            if (!Ctx) return null;
            if (!audioCtx) audioCtx = new Ctx();
            if (audioCtx.state === 'suspended') {
                audioCtx.resume().catch(() => { });
            }
            return audioCtx;
        } catch (_) {
            return null;
        }
    }

    function playStrongRing() {
        const ctx = ensureAudioContext();
        if (!ctx) return;

        const ringBurst = (startOffset) => {
            const freqs = [1046.5, 1318.5, 1567.98];
            freqs.forEach((f, idx) => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = 'triangle';
                const t0 = ctx.currentTime + startOffset + idx * 0.06;
                const dur = 0.22;

                osc.frequency.setValueAtTime(f, t0);
                gain.gain.setValueAtTime(0.0001, t0);
                gain.gain.exponentialRampToValueAtTime(0.35, t0 + 0.02);
                gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(t0);
                osc.stop(t0 + dur + 0.02);
            });
        };

        ringBurst(0);
        ringBurst(0.65);
        ringBurst(1.3);
    }

    function startTitleBlink(text) {
        stopTitleBlink();
        let toggle = false;
        titleBlinkTimer = setInterval(() => {
            document.title = toggle ? `🔔 ${text}` : originalTitle;
            toggle = !toggle;
        }, 900);
    }

    function stopTitleBlink() {
        if (titleBlinkTimer) {
            clearInterval(titleBlinkTimer);
            titleBlinkTimer = null;
        }
        document.title = originalTitle;
    }

    function showStrongBanner(newOrders) {
        if (!Array.isArray(newOrders) || !newOrders.length) return;
        const first = newOrders[0];
        const orderNum = first.order_number || String(first.id || '').slice(0, 8);
        const customer = first.customer_name || 'عميل';
        const amount = Number(first.total_amount ?? 0).toLocaleString();
        const currency = first.currency_code || 'YER';

        const summary = newOrders.length === 1
            ? `طلب جديد #${orderNum} — ${customer} (${amount} ${currency})`
            : `${newOrders.length} طلبات جديدة! آخرها #${orderNum} — ${customer}`;

        startTitleBlink(summary);
        if (typeof showToast === 'function') showToast(summary);

        let box = document.getElementById('ofraStrongOrderBanner');
        if (!box) {
            box = document.createElement('div');
            box.id = 'ofraStrongOrderBanner';
            box.style.cssText =
                'position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:999999;' +
                'background:#111;color:#fff;border:2px solid #d4af37;border-radius:14px;' +
                'padding:14px 18px;min-width:min(92vw,460px);box-shadow:0 14px 36px rgba(0,0,0,.45);' +
                'direction:rtl;display:flex;align-items:center;justify-content:space-between;gap:12px;' +
                'animation:ofraPulseAlert 0.8s ease-in-out 4;';

            if (!document.getElementById('ofraStrongOrderAnimStyle')) {
                const st = document.createElement('style');
                st.id = 'ofraStrongOrderAnimStyle';
                st.textContent = `
          @keyframes ofraPulseAlert {
            0%, 100% { transform: translateX(-50%) scale(1); }
            50% { transform: translateX(-50%) scale(1.03); }
          }
        `;
                document.head.appendChild(st);
            }

            document.body.appendChild(box);
        }

        box.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:4px">
        <div style="font-weight:900;font-size:15px;color:#ffd54f">🔔 وصل طلب جديد!</div>
        <div style="font-size:13.5px;font-weight:700">${escapeHtmlSafe(summary)}</div>
      </div>
      <div style="display:flex;align-items:center;gap:8px;flex-shrink:0">
        <button type="button" id="ofraReplayRingBtn" style="background:#d4af37;color:#111;border:none;border-radius:8px;padding:6px 10px;font-weight:800;cursor:pointer;font-size:12px">رنة</button>
        <button type="button" id="ofraDismissAlertBtn" style="background:#2a2a2a;color:#fff;border:1px solid #555;border-radius:8px;padding:6px 10px;font-weight:700;cursor:pointer;font-size:12px">إغلاق</button>
      </div>
    `;

        const replayBtn = document.getElementById('ofraReplayRingBtn');
        const dismissBtn = document.getElementById('ofraDismissAlertBtn');
        if (replayBtn) replayBtn.onclick = () => playStrongRing();
        if (dismissBtn) {
            dismissBtn.onclick = () => {
                stopTitleBlink();
                box.remove();
            };
        }
    }

    let polling = false;
    async function pollOrdersForAlerts() {
        if (polling || typeof sbReq !== 'function') return;
        polling = true;
        try {
            const res = await sbReq('orders?select=id,order_number,customer_name,total_amount,currency_code,created_at&order=created_at.desc,id.desc&limit=100');
            const rows = Array.isArray(res && res.data) ? res.data : [];


            const currentIds = rows.map((o) => String(o.id ?? o.order_number ?? '')).filter(Boolean);

            if (!initialized) {
                currentIds.forEach((id) => seenIds.add(id));
                saveSeenIds();
                initialized = true;
                return;
            }

            const newlyArrived = rows.filter((o) => {
                const key = String(o.id ?? o.order_number ?? '');
                return key && !seenIds.has(key);
            });

            if (newlyArrived.length) {
                newlyArrived.forEach((o) => {
                    const key = String(o.id ?? o.order_number ?? '');
                    if (key) seenIds.add(key);
                });
                saveSeenIds();

                if (typeof window.loadOrders === 'function') {
                    window.loadOrders().catch(() => { });
                } else if (typeof loadOrders === 'function') {
                    loadOrders().catch(() => { });
                }
                playStrongRing();
                showStrongBanner(newlyArrived);
            }
        } catch (err) {
            console.error('pollOrdersForAlerts error:', err);
        } finally {
            polling = false;
        }
    }

    ['pointerdown', 'keydown'].forEach((ev) => {
        document.addEventListener(ev, () => ensureAudioContext(), { once: true, passive: true });
    });

    function addTestSoundButton() {
        if (document.getElementById('ofraSoundTestFloatBtn')) return;
        const btn = document.createElement('button');
        btn.id = 'ofraSoundTestFloatBtn';
        btn.type = 'button';
        btn.textContent = '🔊 اختبار رنة الطلبات';
        btn.style.cssText =
            'position:fixed;bottom:72px;left:14px;z-index:99998;background:#111;color:#ffd54f;' +
            'border:1.5px solid #d4af37;border-radius:10px;padding:7px 12px;font-size:12px;' +
            'font-weight:800;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.25);direction:rtl';
        btn.onclick = () => {
            ensureAudioContext();
            playStrongRing();
        };
        document.body.appendChild(btn);
    }

    function start() {
        addTestSoundButton();
        pollOrdersForAlerts();
        setInterval(pollOrdersForAlerts, POLL_MS);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', start);
    } else {
        start();
    }
})();
