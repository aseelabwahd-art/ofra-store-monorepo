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

    renderPaymentAccounts(settings, containerId = 'checkoutPaymentAccounts') {
        const box = document.getElementById(containerId);
        if (!box) return;
        const accounts = Array.isArray(settings?.payment_accounts) ? settings.payment_accounts : [];
        if (!accounts.length) {
            box.innerHTML = '<div style="color:#666;font-size:13px">لا توجد حسابات تحويل مضافة حالياً</div>';
            return;
        }

        box.innerHTML = accounts.map(acc => {
            const rawLogo = acc.logo_url || acc.logo || '';
            const rawAcc = acc.account_number || acc.account || '';
            const rawHolder = acc.holder_name || acc.holder || '';
            const logoUrl = this.safeUrl(rawLogo);
            const name = this.escapeHtml(acc.name || '');
            const accNum = this.escapeHtml(rawAcc);
            const holder = this.escapeHtml(rawHolder);
            return `
      <div style="display:flex;align-items:center;gap:10px;padding:10px;border:1px solid #e5e5e5;border-radius:10px;margin-bottom:8px;background:#fff">
        ${logoUrl ? `<img src="${logoUrl}" alt="${name}" style="width:40px;height:40px;object-fit:contain;border-radius:8px" />` : ''}
        <div style="flex:1">
          <div style="font-weight:800">${name}</div>
          <div style="font-size:13px;color:#333">رقم الحساب / المحفظة: <strong>${accNum}</strong></div>
          ${holder ? `<div style="font-size:12px;color:#666">المستفيد: ${holder}</div>` : ''}
        </div>
      </div>
    `;
        }).join('');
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
            const itemsRows = this.cart.map(it => ({
                order_id: createdOrder.id,
                product_id: it.product_id,
                product_name: it.product_name,
                variant_name: it.variant_name,
                quantity: it.quantity,
                unit_price: it.unit_price,
                total_price: it.unit_price * it.quantity,
            }));

            await fetch(`${this.sync.url}/rest/v1/order_items`, {
                method: 'POST',
                headers: this.sync.headers({
                    'Content-Type': 'application/json',
                    Prefer: 'return=minimal',
                }),
                body: JSON.stringify(itemsRows),
            }).catch(() => { });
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