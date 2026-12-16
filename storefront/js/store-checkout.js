class OfraStoreCheckout {
    constructor(syncInstance) {
        this.sync = syncInstance;
        this.cartKey = 'ofra_store_cart_v1';
        this.cart = this.loadCart();
        this.appliedCoupon = null;
    }

    escapeHtml(val) {
        return String(val ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    safeUrl(url) {
        const raw = String(url ?? '').trim();
        if (!raw) return '';
        if (raw.startsWith('https://') || raw.startsWith('http://') || raw.startsWith('/') || raw.startsWith('data:image/')) {
            return this.escapeHtml(raw);
        }
        return '';
    }

    loadCart() {
        try {
            const raw = localStorage.getItem(this.cartKey);
            const parsed = raw ? JSON.parse(raw) : [];
            return Array.isArray(parsed) ? parsed : [];
        } catch (_) {
            return [];
        }
    }

    saveCart() {
        try {
            localStorage.setItem(this.cartKey, JSON.stringify(this.cart));
        } catch (_) { }
    }

    getProductPrimaryImage(product) {
        if (Array.isArray(product?.gallery_images) && product.gallery_images.length) {
            return product.gallery_images[0];
        }
        return product?.main_image_url || product?.image_url || '';
    }

    addToCart(product, variant = null, quantity = 1) {
        const unitPrice = variant && variant.price != null && variant.price !== ''
            ? Number(variant.price)
            : Number(product.sale_price ?? product.base_price ?? 0);

        const variantKey = variant
            ? (variant.name || variant.option_name || variant.option_value || '')
            : '';
        const itemKey = `${product.id}::${variantKey}`;
        const existing = this.cart.find(it => it.key === itemKey);

        if (existing) {
            existing.quantity += Math.max(1, Number(quantity));
        } else {
            this.cart.push({
                key: itemKey,
                product_id: product.id,
                product_name: product.name_ar || product.name_en || 'منتج',
                sku: product.sku || null,
                variant_name: variantKey || null,
                image_url: (variant && (variant.image_url || variant.image)) || this.getProductPrimaryImage(product),
                unit_price: unitPrice,
                quantity: Math.max(1, Number(quantity)),
            });
        }
        this.saveCart();
        return this.cart;
    }

    updateQuantity(itemKey, quantity) {
        const q = Number(quantity);
        if (q <= 0) {
            this.cart = this.cart.filter(it => it.key !== itemKey);
        } else {
            const target = this.cart.find(it => it.key === itemKey);
            if (target) target.quantity = q;
        }
        this.saveCart();
        return this.cart;
    }

    clearCart() {
        this.cart = [];
        this.appliedCoupon = null;
        this.saveCart();
    }

    getSubtotal() {
        return this.cart.reduce((sum, it) => sum + (Number(it.unit_price) * Number(it.quantity)), 0);
    }

    async applyCoupon(codeInput) {
        const code = String(codeInput || '').trim().toUpperCase();
        if (!code) throw new Error('أدخل كود الخصم أولاً');

        const rows = await this.sync.fetchTable(`coupons?select=*&code=eq.${encodeURIComponent(code)}&is_active=eq.true&limit=1`);
        const coupon = rows[0];
        if (!coupon) throw new Error('كود الخصم غير صالح أو منتهي');

        if (coupon.usage_limit != null && Number(coupon.used_count || 0) >= Number(coupon.usage_limit)) {
            throw new Error('تم استهلاك الحد الأقصى لاستخدام هذا الكود');
        }

        const subtotal = this.getSubtotal();
        const minSub = Number(coupon.min_subtotal_yer || 0);
        if (subtotal < minSub) {
            throw new Error(`الحد الأدنى للطلب لاستخدام الكود هو ${minSub} ر.ي`);
        }

        this.appliedCoupon = coupon;
        return this.getTotals();
    }

    getTotals(shippingFee = 0) {
        const subtotal = this.getSubtotal();
        let discount = 0;

        if (this.appliedCoupon) {
            const val = Number(this.appliedCoupon.discount_value || 0);
            if (this.appliedCoupon.discount_type === 'percent') {
                discount = (subtotal * val) / 100;
                const maxDisc = this.appliedCoupon.max_discount_yer != null ? Number(this.appliedCoupon.max_discount_yer) : null;
                if (maxDisc != null && discount > maxDisc) discount = maxDisc;
            } else {
                discount = val;
            }
        }

        discount = Math.min(subtotal, Math.max(0, discount));
        const total = Math.max(0, subtotal - discount + Number(shippingFee || 0));
        return { subtotal, discount, shipping: Number(shippingFee || 0), total };
    }

    normalizeAccountNumbers(acc) {
        if (!acc || typeof acc !== 'object') return [];
        const entries = [];

        if (Array.isArray(acc.accounts)) {
            acc.accounts.forEach(item => {
                if (typeof item === 'string') {
                    const num = item.trim();
                    if (num) entries.push({ currency: '', number: num });
                } else if (item && typeof item === 'object') {
                    const num = String(item.account_number || item.number || item.account || item.value || '').trim();
                    const cur = String(item.currency || item.currency_label || '').trim();
                    if (num) entries.push({ currency: cur, number: num });
                }
            });
        }

        if (!entries.length) {
            const rawMulti = String(acc.account_number || acc.account || '').trim();
            if (rawMulti) {
                const parts = rawMulti.split(/[\n|]+/).map(s => s.trim()).filter(Boolean);
                const listToParse = parts.length > 1 ? parts : rawMulti.split(/\s*\/\s*/).map(s => s.trim()).filter(Boolean);
                listToParse.forEach(seg => {
                    const match = seg.match(/^(.*?)\s*[:\-–]\s*(.+)$/);
                    if (match && /[0-9]{4,}/.test(match[2])) {
                        entries.push({ currency: match[1].trim(), number: match[2].trim() });
                    } else {
                        entries.push({ currency: String(acc.currency || '').trim(), number: seg });
                    }
                });
            }
        }

        return entries;
    }

    async copyAccountText(text, btnEl) {
        const clean = String(text || '').trim();
        if (!clean) return;
        let copied = false;
        try {
            if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
                await navigator.clipboard.writeText(clean);
                copied = true;
            }
        } catch (_) { }

        if (!copied) {
            try {
                const ta = document.createElement('textarea');
                ta.value = clean;
                ta.style.position = 'fixed';
                ta.style.opacity = '0';
                document.body.appendChild(ta);
                ta.focus();
                ta.select();
                copied = document.execCommand('copy');
                ta.remove();
            } catch (_) { }
        }

        if (btnEl) {
            const prev = btnEl.textContent;
            btnEl.textContent = copied ? '✓' : '!';
            setTimeout(() => { btnEl.textContent = prev || '📋'; }, 1200);
        }
        if (typeof showToast === 'function') {
            showToast(copied ? `تم نسخ الرقم: ${clean}` : 'تعذر النسخ التلقائي');
        }
    }

    renderPaymentAccounts(settings, containerId = 'checkoutPaymentAccounts') {
        const box = document.getElementById(containerId);
        if (!box) return;
        const accounts = Array.isArray(settings?.payment_accounts) ? settings.payment_accounts : [];
        if (!accounts.length) {
            box.innerHTML = '<div style="color:#666;font-size:13px">لا توجد حسابات تحويل مضافة حالياً</div>';
            return;
        }

        if (!document.getElementById('ofra-payment-carousel-style')) {
            const st = document.createElement('style');
            st.id = 'ofra-payment-carousel-style';
            st.textContent = `
                .ofra-pay-scroll-row {
                    display: flex;
                    flex-direction: row;
                    flex-wrap: nowrap;
                    gap: 10px;
                    overflow-x: auto;
                    overflow-y: hidden;
                    scroll-snap-type: x mandatory;
                    -webkit-overflow-scrolling: touch;
                    padding: 4px 2px 10px;
                    scrollbar-width: thin;
                }
                .ofra-pay-card {
                    flex: 0 0 calc((100% - 20px) / 3);
                    min-width: 112px;
                    max-width: 210px;
                    scroll-snap-align: start;
                    border: 1px solid #e5e5e5;
                    border-radius: 12px;
                    padding: 10px 8px;
                    background: #fff;
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    text-align: center;
                    gap: 6px;
                    box-sizing: border-box;
                }
                .ofra-pay-logo {
                    width: 42px;
                    height: 42px;
                    object-fit: contain;
                    border-radius: 8px;
                    background: #fafafa;
                    padding: 2px;
                }
                .ofra-pay-name {
                    font-weight: 800;
                    font-size: 12.5px;
                    line-height: 1.3;
                    color: #111;
                    word-break: break-word;
                }
                .ofra-pay-nums {
                    width: 100%;
                    display: flex;
                    flex-direction: column;
                    gap: 5px;
                    margin-top: 2px;
                }
                .ofra-pay-num-item {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 4px;
                    background: #f8f8f8;
                    border: 1px solid #ececec;
                    border-radius: 7px;
                    padding: 4px 6px;
                    font-size: 11px;
                }
                .ofra-pay-num-meta {
                    display: flex;
                    flex-direction: column;
                    align-items: flex-start;
                    min-width: 0;
                    flex: 1;
                }
                .ofra-pay-cur {
                    font-size: 10px;
                    font-weight: 700;
                    color: #8c6239;
                    line-height: 1.2;
                }
                .ofra-pay-val {
                    font-weight: 800;
                    color: #111;
                    direction: ltr;
                    unicode-bidi: isolate;
                    overflow: hidden;
                    text-overflow: ellipsis;
                    white-space: nowrap;
                    max-width: 100%;
                }
                .ofra-pay-copy-btn {
                    flex: 0 0 auto;
                    border: 1px solid #d4af37;
                    background: #fffdf5;
                    color: #111;
                    border-radius: 6px;
                    padding: 2px 6px;
                    font-size: 11px;
                    font-weight: 700;
                    cursor: pointer;
                    line-height: 1.3;
                }
                .ofra-pay-holder {
                    font-size: 10.5px;
                    color: #666;
                    line-height: 1.3;
                    word-break: break-word;
                }
            `;
            document.head.appendChild(st);
        }

        box.innerHTML = '';
        const row = document.createElement('div');
        row.className = 'ofra-pay-scroll-row';

        accounts.forEach(acc => {
            const rawLogo = acc.logo_url || acc.logo || '';
            const logoUrl = this.safeUrl(rawLogo);
            const name = this.escapeHtml(acc.name || '');
            const holder = this.escapeHtml(acc.holder_name || acc.holder || '');
            const numEntries = this.normalizeAccountNumbers(acc);

            const card = document.createElement('div');
            card.className = 'ofra-pay-card';

            if (logoUrl) {
                const img = document.createElement('img');
                img.className = 'ofra-pay-logo';
                img.src = logoUrl;
                img.alt = name;
                card.appendChild(img);
            }

            const titleEl = document.createElement('div');
            titleEl.className = 'ofra-pay-name';
            titleEl.textContent = acc.name || '';
            card.appendChild(titleEl);

            const numsBox = document.createElement('div');
            numsBox.className = 'ofra-pay-nums';

            numEntries.forEach(entry => {
                const itemEl = document.createElement('div');
                itemEl.className = 'ofra-pay-num-item';

                const metaEl = document.createElement('div');
                metaEl.className = 'ofra-pay-num-meta';
                if (entry.currency) {
                    const curEl = document.createElement('span');
                    curEl.className = 'ofra-pay-cur';
                    curEl.textContent = entry.currency;
                    metaEl.appendChild(curEl);
                }
                const valEl = document.createElement('span');
                valEl.className = 'ofra-pay-val';
                valEl.textContent = entry.number;
                metaEl.appendChild(valEl);

                const copyBtn = document.createElement('button');
                copyBtn.type = 'button';
                copyBtn.className = 'ofra-pay-copy-btn';
                copyBtn.title = 'نسخ الرقم';
                copyBtn.textContent = '📋';
                copyBtn.addEventListener('click', (ev) => {
                    ev.stopPropagation();
                    this.copyAccountText(entry.number, copyBtn);
                });

                itemEl.appendChild(metaEl);
                itemEl.appendChild(copyBtn);
                numsBox.appendChild(itemEl);
            });

            card.appendChild(numsBox);

            if (holder) {
                const holderEl = document.createElement('div');
                holderEl.className = 'ofra-pay-holder';
                holderEl.textContent = `المستفيد: ${acc.holder_name || acc.holder || ''}`;
                card.appendChild(holderEl);
            }

            row.appendChild(card);
        });

        box.appendChild(row);
    }

    async uploadReceipt(file) {
        if (!file) return null;
        const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
        const filePath = `receipts/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
        const bucket = encodeURIComponent(this.sync.bucket || 'store-media');

        const res = await fetch(`${this.sync.url}/storage/v1/object/${bucket}/${filePath}`, {
            method: 'POST',
            headers: {
                apikey: this.sync.anonKey,
                Authorization: `Bearer ${this.sync.anonKey}`,
                'Content-Type': file.type || 'application/octet-stream',
                'x-upsert': 'true',
            },
            body: file,
        });

        if (!res.ok) {
            const errText = await res.text();
            throw new Error(`فشل رفع إيصال الدفع: ${errText}`);
        }

        return `${this.sync.url}/storage/v1/object/public/${bucket}/${filePath}`;
    }

    async submitOrder({
        customerName,
        customerPhone,
        customerEmail = '',
        governorate = '',
        city = '',
        fullAddress = '',
        paymentMethod = 'bank_transfer',
        receiptFile = null,
        shippingFee = 0,
        currencyCode = 'YER',
        customerNote = '',
    }) {
        if (!this.cart.length) throw new Error('السلة فارغة');
        if (!String(customerName || '').trim() || !String(customerPhone || '').trim()) {
            throw new Error('يرجى إدخال الاسم ورقم الهاتف');
        }

        const receiptUrl = receiptFile ? await this.uploadReceipt(receiptFile) : null;
        const totals = this.getTotals(shippingFee);
        const orderNumber = `OFRA-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`;

        const addressObj = {
            governorate: String(governorate || '').trim(),
            city: String(city || '').trim(),
            full_address: String(fullAddress || '').trim(),
        };

        const orderPayload = {
            order_number: orderNumber,
            customer_name: String(customerName).trim(),
            customer_phone: String(customerPhone).trim(),
            customer_email: String(customerEmail || '').trim() || null,
            shipping_address: addressObj,
            payment_method: paymentMethod,
            payment_receipt_url: receiptUrl,
            subtotal_amount: totals.subtotal,
            discount_amount: totals.discount,
            shipping_amount: totals.shipping,
            total_amount: totals.total,
            currency_code: currencyCode,
            coupon_code: this.appliedCoupon ? this.appliedCoupon.code : null,
            items: this.cart,
            customer_note: String(customerNote || '').trim() || null,
            order_status: 'pending_review',
        };

        const orderRes = await fetch(`${this.sync.url}/rest/v1/orders`, {
            method: 'POST',
            headers: this.sync.headers({
                'Content-Type': 'application/json',
                Prefer: 'return=representation',
            }),
            body: JSON.stringify(orderPayload),
        });

        if (!orderRes.ok) {
            const err = await orderRes.text();
            throw new Error(`تعذر إنشاء الطلب: ${err}`);
        }

        const createdRows = await orderRes.json();
        const createdOrder = Array.isArray(createdRows) ? createdRows[0] : createdRows;

        if (createdOrder && createdOrder.id) {
            const itemsRows = this.cart.map(it => {
                const qty = Math.max(1, Number(it.quantity || 1));
                const unitPrice = Number(it.unit_price || 0);
                const lineTotal = unitPrice * qty;
                return {
                    order_id: createdOrder.id,
                    product_id: it.product_id || null,
                    variant_id: it.variant_id || null,
                    product_name_ar: String(it.product_name || 'منتج').trim(),
                    variant_label_ar: it.variant_name || null,
                    sku: it.sku || null,
                    image_url: it.image_url || null,
                    unit_price: unitPrice,
                    quantity: qty,
                    line_total: lineTotal,
                    variant_name: it.variant_name || null,
                    total_price: lineTotal,
                };
            });

            const itemsRes = await fetch(`${this.sync.url}/rest/v1/order_items`, {
                method: 'POST',
                headers: this.sync.headers({
                    'Content-Type': 'application/json',
                    Prefer: 'return=minimal',
                }),
                body: JSON.stringify(itemsRows),
            });

            if (!itemsRes.ok) {
                const itemsErr = await itemsRes.text();
                throw new Error(`تعذر حفظ عناصر الطلب: ${itemsErr}`);
            }
        }

        if (this.appliedCoupon && this.appliedCoupon.id) {
            const nextCount = Number(this.appliedCoupon.used_count || 0) + 1;
            await fetch(`${this.sync.url}/rest/v1/coupons?id=eq.${encodeURIComponent(String(this.appliedCoupon.id))}`, {
                method: 'PATCH',
                headers: this.sync.headers({
                    'Content-Type': 'application/json',
                    Prefer: 'return=minimal',
                }),
                body: JSON.stringify({ used_count: nextCount }),
            }).catch(() => { });
        }

        this.clearCart();
        return createdOrder || orderPayload;
    }
}