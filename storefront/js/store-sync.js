class OfraStoreSync {
    constructor({ url, anonKey, bucket = 'store-media' }) {
        this.url = (url || '').replace(/\/+$/, '');
        this.anonKey = anonKey || '';
        this.bucket = bucket || 'store-media';
        this.announcementTimer = null;
        this.bannerTimers = [];
        this.cachedCatalog = [];
    }

    headers(extra = {}) {
        return {
            apikey: this.anonKey,
            Authorization: `Bearer ${this.anonKey}`,
            Accept: 'application/json',
            ...extra,
        };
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
        if (
            raw.startsWith('https://') ||
            raw.startsWith('http://') ||
            raw.startsWith('/') ||
            raw.startsWith('data:image/') ||
            raw.startsWith('data:video/')
        ) {
            return this.escapeHtml(raw);
        }
        return '';
    }

    async fetchTable(query) {
        if (!this.url || !this.anonKey) return [];
        try {
            const res = await fetch(`${this.url}/rest/v1/${query}`, {
                headers: this.headers(),
            });
            if (!res.ok) return [];
            const data = await res.json();
            return Array.isArray(data) ? data : [];
        } catch (_) {
            return [];
        }
    }

    async loadAll() {
        this.clearTimers();
        const [settingsRows, sections, banners, categories, brands, policies] = await Promise.all([
            this.fetchTable('store_settings?select=*&order=updated_at.desc.nullslast&limit=1'),
            this.fetchTable('home_sections?select=*&is_active=eq.true&order=sort_order.asc.nullslast'),
            this.fetchTable('banners?select=*&is_active=eq.true&order=sort_order.asc.nullslast'),
            this.fetchTable('categories?select=*&is_active=eq.true&order=sort_order.asc.nullslast'),
            this.fetchTable('brands?select=*&is_active=eq.true&order=sort_order.asc.nullslast'),
            this.fetchTable('store_policies?select=*&is_active=eq.true&show_in_footer=eq.true&order=sort_order.asc.nullslast'),
        ]);

        const settings = settingsRows[0] || {};
        this.applyThemeAndIdentity(settings);
        this.renderAnnouncementBar(settings);

        return { settings, sections, banners, categories, brands, policies };
    }

    clearTimers() {
        if (this.announcementTimer) clearInterval(this.announcementTimer);
        this.announcementTimer = null;
        this.bannerTimers.forEach(t => clearInterval(t));
        this.bannerTimers = [];
    }

    applyThemeAndIdentity(s) {
        if (!s || typeof s !== 'object') return;
        const root = document.documentElement.style;
        if (s.primary_color) root.setProperty('--primary-color', s.primary_color);
        if (s.secondary_color) root.setProperty('--secondary-color', s.secondary_color);
        if (s.background_color) root.setProperty('--bg-color', s.background_color);
        if (s.surface_color) root.setProperty('--surface-color', s.surface_color);
        if (s.text_primary_color) root.setProperty('--text-primary', s.text_primary_color);
        if (s.text_secondary_color) root.setProperty('--text-secondary', s.text_secondary_color);
        if (s.font_family_ar) root.setProperty('--font-ar', `'${s.font_family_ar}', sans-serif`);

        if (s.store_name_ar) document.title = s.store_name_ar;

        const favicon = document.querySelector('link[rel="icon"]');
        if (favicon && s.favicon_url) {
            const safeFav = this.safeUrl(s.favicon_url);
            if (safeFav) favicon.href = safeFav;
        }

        const safeLogo = this.safeUrl(s.logo_url);
        if (safeLogo) {
            const byId = document.getElementById('storeLogoImg');
            if (byId) {
                byId.src = safeLogo;
                byId.style.display = 'block';
            }
            document.querySelectorAll('[data-store-logo]').forEach(el => {
                if (el.tagName === 'IMG') {
                    el.src = safeLogo;
                    el.style.display = 'block';
                }
            });
        }

        if (s.store_name_ar) {
            document.querySelectorAll('[data-store-name]').forEach(el => {
                el.textContent = s.store_name_ar;
            });
        }
    }

    renderAnnouncementBar(s) {
        const bar = document.getElementById('storeAnnouncementBar');
        if (!bar || !s) return;
        if (s.announcement_active === false || s.announcement_active === 'false') {
            bar.style.display = 'none';
            return;
        }

        const items = Array.isArray(s.announcement_items) && s.announcement_items.length
            ? s.announcement_items.map(x => (typeof x === 'string' ? x : x?.text)).filter(Boolean)
            : [s.announcement_text_ar || s.announcement_text].filter(Boolean);

        if (!items.length) {
            bar.style.display = 'none';
            return;
        }

        bar.style.display = 'block';
        if (s.announcement_bg_color) bar.style.background = s.announcement_bg_color;
        if (s.announcement_text_color) bar.style.color = s.announcement_text_color;

        const mode = s.announcement_display_mode || 'rotate';
        const intervalMs = Math.max(1, Number(s.announcement_interval_sec || 5)) * 1000;
        const safeLink = this.safeUrl(s.announcement_link) || '#';

        if (mode === 'marquee_rtl') {
            const joined = items.map(t => this.escapeHtml(t)).join('  ✦  ');
            bar.innerHTML = `<marquee behavior="scroll" direction="right" scrollamount="3"><a href="${safeLink}" style="color:inherit;text-decoration:none">${joined}</a></marquee>`;
            return;
        }

        let idx = 0;
        const draw = () => {
            const text = this.escapeHtml(items[idx]);
            bar.innerHTML = `<a href="${safeLink}" style="color:inherit;text-decoration:none;font-weight:700">${text}</a>`;
            idx = (idx + 1) % items.length;
        };
        draw();
        if (items.length > 1) {
            this.announcementTimer = setInterval(draw, intervalMs);
        }
    }

    async fetchProducts({ page = 1, limit = 24, search = '', categoryId = '', brandId = '', featuredOnly = false } = {}) {
        const from = (Math.max(1, page) - 1) * limit;
        const to = from + limit - 1;
        let q = `products?select=*&is_active=eq.true&order=sku.asc.nullslast,name_ar.asc.nullslast`;
        if (search) {
            const clean = String(search).replace(/[%*,()]/g, '');
            q += `&or=(name_ar.ilike.*${encodeURIComponent(clean)}*,sku.ilike.*${encodeURIComponent(clean)}*)`;
        }
        if (categoryId) q += `&category_id=eq.${encodeURIComponent(String(categoryId))}`;
        if (brandId) q += `&brand_id=eq.${encodeURIComponent(String(brandId))}`;
        if (featuredOnly) q += `&is_featured=eq.true`;

        try {
            const res = await fetch(`${this.url}/rest/v1/${q}`, {
                headers: this.headers({ Range: `${from}-${to}` }),
            });
            if (!res.ok) return [];
            const data = await res.json();
            if (Array.isArray(data)) {
                const knownIds = new Set(this.cachedCatalog.map(p => String(p.id)));
                data.forEach(p => {
                    if (!knownIds.has(String(p.id))) {
                        this.cachedCatalog.push(p);
                        knownIds.add(String(p.id));
                    }
                });
                return data;
            }
            return [];
        } catch (_) {
            return [];
        }
    }
}