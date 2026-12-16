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

    isSafeHexColor(val) {
        return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(String(val || '').trim());
    }

    decodeEntitiesOnce(str) {
        const ta = document.createElement('textarea');
        ta.innerHTML = String(str ?? '');
        return ta.value;
    }

    isImageUrl(rawUrl) {
        const u = String(rawUrl || '').trim().replace(/^["'()]+|["'(),;]+$/g, '');
        if (!/^(https?:\/\/|data:image\/|\/)/i.test(u)) return false;
        if (/\.(mp4|webm|ogg|mov|avi|m3u8)(\?|$)/i.test(u)) return false;
        return /(\.(png|jpe?g|webp|gif|svg|avif)(\?.*)?$|\/cdn\/shop\/files\/|\/cdn\/shop\/products\/|\/storage\/v1\/object\/public\/|image|photo|img|media)/i.test(u);
    }

    formatProductDescriptionHtml(rawDesc) {
        let html = this.decodeEntitiesOnce(rawDesc);
        html = this.decodeEntitiesOnce(html);

        html = html
            .replace(/["']?\s*;?\s*\/?\s*p\s+style\s*=\s*["'][^"']*["']\s*>/gi, '<br>')
            .replace(/<\/?\s*p\s+style\s*=\s*["'][^"']*["']\s*\/?>/gi, '<br>')
            .replace(/style\s*=\s*["'][^"']*text-align[^"']*$/gi, '')
            .replace(/\s*["']\s*>\s*(?=[A-Za-z\u0600-\u06FF\d\p{Emoji}])/gu, '<br>')
            .replace(/(?:^|[\s>])["']\s*;\s*$/gm, '');

        const seen = new Set();
        html = html.replace(/(https?:\/\/[^\s<>"']+|\/[^\s<>"']+\.(?:png|jpe?g|webp|gif|svg|avif)(?:\?[^\s<>"']*)?)/gi, (match) => {
            const cleaned = match.replace(/[),.;]+$/, '');
            if (!this.isImageUrl(cleaned)) return match;
            const safeSrc = this.safeUrl(cleaned);
            if (!safeSrc || seen.has(safeSrc)) return '';
            seen.add(safeSrc);
            return `<div style="margin:10px 0;text-align:center"><img src="${safeSrc}" alt="صورة الوصف" loading="lazy" style="max-width:100%;max-height:300px;border-radius:10px;border:1px solid #eee;object-fit:contain;background:#fafafa" /></div>`;
        });

        const allowed = new Set(['BR', 'SPAN', 'DIV', 'P', 'STRONG', 'B', 'EM', 'I', 'U', 'UL', 'OL', 'LI', 'IMG', 'H1', 'H2', 'H3', 'H4']);
        const holder = document.createElement('div');
        holder.innerHTML = html;

        holder.querySelectorAll('*').forEach((node) => {
            if (!allowed.has(node.tagName)) {
                node.replaceWith(document.createTextNode(node.textContent || ''));
                return;
            }
            if (node.tagName === 'IMG') {
                const src = node.getAttribute('src') || '';
                const safeSrc = this.safeUrl(src);
                if (!safeSrc) {
                    node.remove();
                    return;
                }
                node.setAttribute('src', safeSrc);
                node.style.maxWidth = '100%';
                node.style.borderRadius = '8px';
            } else {
                Array.from(node.attributes).forEach((attr) => {
                    if (attr.name.toLowerCase().startsWith('on')) node.removeAttribute(attr.name);
                });
            }
        });

        return holder.innerHTML.trim();
    }

    async fetchTable(query) {
        if (!this.url || !this.anonKey) return [];
        try {
            const res = await fetch(`${this.url}/rest/v1/${query}`, {
                headers: this.headers({ 'Cache-Control': 'no-cache, no-store, must-revalidate', Pragma: 'no-cache' }),
                cache: 'no-store',
            });
            if (!res.ok) {
                console.warn('[OfraStoreSync] fetchTable failed:', query, res.status);
                return [];
            }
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
            this.fetchTable('policies?select=*&is_active=eq.true&order=sort_order.asc.nullslast'),
        ]);

        const settings = settingsRows[0] || {};
        this.syncLocalCachesFromSettings(settings);
        this.applyThemeAndIdentity(settings);

        return { settings, sections, banners, categories, brands, policies };
    }

    async refreshStoreData() {
        const fresh = await this.loadAll();
        if (typeof storeData !== 'undefined') {
            storeData = fresh;
        }
        if (Array.isArray(fresh.sections)) {
            window.cachedSections = fresh.sections;
        }
        return fresh;
    }

    syncLocalCachesFromSettings(s) {
        if (!s || typeof s !== 'object') return;
        const sl = (s.social_links && typeof s.social_links === 'object') ? s.social_links : {};

        const nestedRates = sl.__exchange_rates || {};
        const sarRate = Number(s.sar_to_yer || nestedRates.sar_to_yer || 0);
        const usdRate = Number(s.usd_to_yer || nestedRates.usd_to_yer || 0);
        if (sarRate > 0 || usdRate > 0) {
            try {
                localStorage.setItem('ofra_exchange_rates_yer_v1', JSON.stringify({
                    base_currency: s.base_currency || 'YER',
                    sar_to_yer: sarRate || 140,
                    usd_to_yer: usdRate || 530,
                }));
            } catch (_) { }
        }

        const headerState = {
            icons: (s.header_icons && Object.keys(s.header_icons).length)
                ? s.header_icons
                : (sl.__header_custom && sl.__header_custom.icons) || null,
            searchBox: (s.search_box && Object.keys(s.search_box).length)
                ? s.search_box
                : (sl.__header_custom && sl.__header_custom.searchBox) || null,
        };
        if (headerState.icons || headerState.searchBox) {
            try {
                localStorage.setItem('ofra_header_custom_v1', JSON.stringify(headerState));
            } catch (_) { }
        }

        if (Array.isArray(sl.__sections_meta) && sl.__sections_meta.length) {
            try {
                localStorage.setItem('ofra_sections_hierarchy_tags_v1', JSON.stringify(sl.__sections_meta));
            } catch (_) { }
        }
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

        const safeLogo = this.safeUrl(s.logo_url || s.dark_logo_url || '');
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

    async fetchProducts({ page = 1, limit = 24, search = '', categoryId = '', brandId = '', featuredOnly = false, filterRule = '' } = {}) {
        const from = (Math.max(1, page) - 1) * limit;
        const to = from + limit - 1;
        let q = `products?select=*&is_active=eq.true&order=sku.asc.nullslast,name_ar.asc.nullslast`;
        if (search) {
            const clean = String(search).replace(/[%*,()]/g, '');
            q += `&or=(name_ar.ilike.*${encodeURIComponent(clean)}*,name_en.ilike.*${encodeURIComponent(clean)}*,sku.ilike.*${encodeURIComponent(clean)}*)`;
        }
        if (categoryId) q += `&category_id=eq.${encodeURIComponent(String(categoryId))}`;
        if (brandId) q += `&brand_id=eq.${encodeURIComponent(String(brandId))}`;
        if (featuredOnly || String(filterRule).toLowerCase() === 'featured') q += `&is_featured=eq.true`;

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