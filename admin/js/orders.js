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

// Treat stored URLs as identifiers only. Never load the public URL.
function receiptPath(value) {
    const base = SB_URL.replace(/\/+$/, '');
    const raw = String(value ?? '').trim();
    const prefixes = [
        base + '/storage/v1/object/authenticated/payment-receipts/',
        base + '/storage/v1/object/public/store-media/',
    ];
    const prefix = prefixes.find(p => raw.startsWith(p));
    const path = prefix ? raw.slice(prefix.length) : raw;
    return /^receipts\/[A-Za-z0-9_-]{1,128}\.(?:jpe?g|png|webp)$/.test(path) ? path : '';
}

let receiptVersion = 0;

async function openReceiptModal(value) {
    if (!window.OfraAccess?.can('orders.read')) return;
    const path = receiptPath(value);
    const modal = document.getElementById('receiptModal');
    const img = document.getElementById('receiptModalImg');
    const status = document.getElementById('receiptModalStatus');
    if (!path || !modal || !img) return;
    closeReceiptModal();
    const version = receiptVersion;
    const base = SB_URL.replace(/\/+$/, '');
    const legacy = value === base + '/storage/v1/object/public/store-media/' + path;
    const fail = (message = 'تعذّر تحميل صورة الإيصال. أعد المحاولة.') => {
        if (version !== receiptVersion) return;
        if (img) {
            img.onerror = null;
            img.removeAttribute('src');
            if (img.style) img.style.display = 'none';
        }
        if (status) {
            status.hidden = false;
            status.textContent = message;
        }
        showToast(message);
    };
    modal.classList.remove('hidden');
    modal.classList.add('open');
    modal.style.display = 'flex';
    if (status) {
        status.hidden = false;
        status.textContent = 'جارٍ تحميل الإيصال…';
    }
    if (img.style) img.style.display = 'none';
    try {
        // auth.js attaches the current project session, including after refresh.
        const sign = endpoint => window.ofraRequest(base + '/storage/v1' + endpoint, {
            method: 'POST',
            headers: {apikey: SB_KEY, 'Content-Type': 'application/json'},
            body: JSON.stringify({expiresIn: 60}),
            cache: 'no-store',
            redirect: 'error',
        });
        let endpoint = '/object/sign/payment-receipts/' + path;
        let res = await sign(endpoint);
        if (legacy && (res.status === 400 || res.status === 404) &&
            version === receiptVersion && window.OfraAccess?.can('orders.read') &&
            base === SB_URL.replace(/\/+$/, '')) {
            // During migration only an explicit legacy reference may use this bucket.
            endpoint = '/object/sign/store-media/' + path;
            res = await sign(endpoint);
        }
        if (res.status === 401 || res.status === 403) {
            return fail('تحقق من جلسة الدخول وصلاحية قراءة الطلبات.');
        }
        if (!res.ok) return fail('تعذّر توقيع الإيصال. تحقق من وجود الملف وسياسة قراءة الإيصالات.');
        const result = await res.json();
        const signedURL = result?.signedURL ?? result?.signedUrl;
        if (version !== receiptVersion) return;
        if (!window.OfraAccess?.can('orders.read') ||
            base !== SB_URL.replace(/\/+$/, '')) {
            closeReceiptModal();
            return;
        }
        if (typeof signedURL !== 'string') throw new Error();
        const signed = new URL(signedURL, base + '/storage/v1/');
        const signedPath = signed.pathname.startsWith('/storage/v1/')
            ? signed.pathname.slice('/storage/v1'.length)
            : signed.pathname;
        if (signed.origin !== new URL(base).origin || signed.username || signed.password ||
            signedPath !== endpoint ||
            !signed.searchParams.get('token')) throw new Error();
        signed.pathname = '/storage/v1' + signedPath;
        img.onerror = () => fail('تعذّر عرض الصورة. تحقق من سلامة الملف أو أعد فتح الإيصال.');
        img.onload = () => {
            if (version !== receiptVersion) return;
            if (img.style) img.style.display = 'block';
            if (status) status.hidden = true;
        };
        img.src = signed.href;
    } catch {
        fail();
    }
}

function closeReceiptModal() {
    receiptVersion++;
    const modal = document.getElementById('receiptModal');
    const img = document.getElementById('receiptModalImg');
    if (modal) {
        modal.classList.remove('open');
        modal.classList.add('hidden');
        modal.style.display = 'none';
    }
    if (img) {
        img.onerror = null;
        img.onload = null;
        img.removeAttribute('src');
        if (img.style) img.style.display = '';
    }
    const status = document.getElementById('receiptModalStatus');
    if (status) {
        status.hidden = true;
        status.textContent = '';
    }
}

let orderVersion = 0;
const orderMessage = text => { document.getElementById('orderMessage').textContent = text; };

function clearStaffOrders() {
    orderVersion++;
    window.state.orders = [];
    document.getElementById('ordersTable').replaceChildren();
    document.getElementById('orderCreator').hidden = true;
    document.getElementById('createOrderForm').reset();
    document.getElementById('ofraStrongOrderBanner')?.remove();
    document.getElementById('orderItemsModalBody').replaceChildren();
    document.getElementById('orderItemsModalTitle').textContent = 'تفاصيل الطلب';
    window.closeOrderItemsModal?.();
    closeReceiptModal();
    window.resetOrderAlerts?.();
    orderMessage('يلزم تسجيل الدخول وصلاحية عرض الطلبات.');
}

async function loadOrders() {
    const version = ++orderVersion;
    orderMessage('جارٍ تحميل الطلبات…');
    try {
        const access = window.OfraAccess;
        await access.require('orders.read', true);
        const rows = [];
        const seen = new Set();
        for (let offset = 0; ; offset += 100) {
            if (version !== orderVersion) return false;
            const page = await access.rpc('ofra_admin_orders', {action:'list', page_offset:offset});
            if (version !== orderVersion) return false;
            if (!Array.isArray(page)) throw new Error('استجابة الطلبات غير صالحة.');
            const before = rows.length;
            for (const row of page) {
                if (!row?.id || seen.has(row.id)) continue;
                seen.add(row.id);
                rows.push(row);
            }
            if (page.length < 100 || rows.length === before) break;
        }
        document.getElementById('orderCreator').hidden = !access.can('orders.create');
        orderMessage('');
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
                    const receiptUrl = [o.payment_receipt_url, o.receipt_url]
                        .find(ref => receiptPath(ref))?.trim();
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
                            ? `<button type="button" class="btn btn-outline" data-url="${escapeHtmlSafe(receiptUrl)}" onclick="openReceiptModal(this.dataset.url)">معاينة الإيصال</button>`
                            : '<span style="font-size:12px;color:#888">بدون إيصال</span>'}
                            </td>
                            <td><span class="badge">${escapeHtmlSafe(statusLabels[o.order_status] || o.order_status || 'قيد المراجعة')}</span></td>
                            <td>
                                <div class="row-actions" style="gap:6px;flex-wrap:wrap">
                                    ${access.can('orders.update') ? `
                                    <button type="button" class="btn btn-gold" onclick="updateOrderStatus('${escapeHtmlSafe(String(o.id))}', 'confirmed')">قبول</button>
                                    <button type="button" class="btn btn-danger" onclick="updateOrderStatus('${escapeHtmlSafe(String(o.id))}', 'cancelled')">رفض</button>
                                    <select onchange="updateOrderStatus('${escapeHtmlSafe(String(o.id))}', this.value)">
                                        ${Object.entries(statusLabels).map(([val, lbl]) =>
                                `<option value="${val}" ${o.order_status === val ? 'selected' : ''}>${lbl}</option>`
                            ).join('')}
                                    </select>` : 'عرض فقط'}
                                    ${access.can('orders.delete') ? `<button type="button" class="btn btn-danger"
                                      data-id="${escapeHtmlSafe(o.id)}" onclick="deleteOrder(this.dataset.id)">حذف من اللوحة</button>` : ''}
                                </div>
                            </td>
                        </tr>
                    `;
                }).join('');
            }
        }

        return true;
    } catch (err) {
        if (version === orderVersion) {
            clearStaffOrders();
            orderMessage(err.message || 'تعذر تحميل الطلبات.');
        }
        return false;
    }
}

function openOrderItemsModalByIndex(idx) {
    if (!window.OfraAccess?.can('orders.read')) return;
    const orders = Array.isArray(window.state?.orders) ? window.state.orders : [];
    const order = orders[idx];
    if (order && typeof openOrderItemsModal === 'function') {
        openOrderItemsModal(order);
    }
}

const pendingOrderWrites = new Set();
async function writeOrder(action, args, success) {
    const key = args.order_id || 'create';
    if (pendingOrderWrites.has(key)) return false;
    pendingOrderWrites.add(key);
    try {
        await window.OfraAccess.require('orders.' + action, true);
        if (action === 'delete' && !confirm('أرشفة الطلب وإزالته من اللوحة؟ سيبقى في سجل العميل.')) return false;
        const result = await window.OfraAccess.rpc('ofra_admin_orders', {action, ...args});
        if (!result?.ok || !result.id) throw new Error('لم تؤكد الخدمة حفظ التغيير.');
        showToast(success);
        await loadOrders();
        return true;
    } catch (err) {
        showToast(err.message || 'تعذر تنفيذ العملية.');
        if (action === 'update' && window.OfraAccess?.can('orders.read')) await loadOrders();
        return false;
    } finally {
        pendingOrderWrites.delete(key);
    }
}

function updateOrderStatus(id, order_status) {
    return writeOrder('update', {order_id:id, new_status:order_status}, 'تم تحديث حالة الطلب.');
}

function deleteOrder(id) {
    return writeOrder('delete', {order_id:id}, 'تمت أرشفة الطلب.');
}

function createOrder(payload) {
    return writeOrder('create', {payload}, 'تم إنشاء الطلب.');
}

document.getElementById('createOrderForm').onsubmit = async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector('button');
    button.disabled = true;
    try {
        if (await createOrder(Object.fromEntries(new FormData(form)))) form.reset();
    } finally { button.disabled = false; }
};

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

    window.resetOrderAlerts = () => {
        initialized = false;
        seenIds.clear();
        stopTitleBlink();
    };

    let polling = false;
    async function pollOrdersForAlerts() {
        if (polling || !window.OfraAdminAuth?.isLoggedIn()) return;
        polling = true;
        try {
            await window.OfraAccess.require('orders.read');
            const rows = await window.OfraAccess.rpc('ofra_admin_orders', {action:'alerts'});
            if (!Array.isArray(rows)) throw new Error('تعذر قراءة إشعارات الطلبات.');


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

                if (!await loadOrders()) return;
                playStrongRing();
                showStrongBanner(newlyArrived);
            }
        } catch (err) {
            if (!window.OfraAccess?.can('orders.read')) orderMessage(err.message);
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
