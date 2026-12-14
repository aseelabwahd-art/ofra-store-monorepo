let categoryNavHistory = [];

function getHomeSectionsEl() {
    return document.getElementById('homeSectionsContainer') || document.getElementById('dynamicSectionsContainer');
}

function getAllProductsGridEl() {
    return document.getElementById('allProductsGrid') || document.getElementById('mainProductsGrid');
}

function getEntityOrderValue(item) {
    if (!item || typeof item !== 'object') return Number.MAX_SAFE_INTEGER;
    const orderKeys = ['sort_order', 'display_order', 'order_index', 'position', 'rank', 'sort'];
    for (const key of orderKeys) {
        if (item[key] !== undefined && item[key] !== null && String(item[key]).trim() !== '') {
            const parsed = Number(item[key]);
            if (Number.isFinite(parsed)) return parsed;
        }
    }
    return Number.MAX_SAFE_INTEGER;
}

function sortEntitiesByOrder(list) {
    if (!Array.isArray(list)) return [];
    return list
        .map((item, idx) => ({ item, idx, order: getEntityOrderValue(item) }))
        .sort((a, b) => (a.order !== b.order ? a.order - b.order : a.idx - b.idx))
        .map(entry => entry.item);
}

function readLocalMarqueePref(secId) {
    if (secId == null) return null;
    try {
        const raw = localStorage.getItem('ofra_section_display_prefs_v1');
        const map = raw ? JSON.parse(raw) : {};
        return map[String(secId)] || null;
    } catch (_) {
        return null;
    }
}

function normalizeMarqueeSpeedValue(rawSpeed, fallback = 25) {
    const num = Number(rawSpeed);
    if (!Number.isFinite(num) || num <= 0) return fallback;
    const clamped = Math.max(1, Math.min(200, num));
    const durationSec = 1800 / (clamped + 19);
    return Number(Math.max(4, Math.min(140, durationSec)).toFixed(2));
}

function getStorefrontSectionLayout(sec) {
    const fallback = { display_mode: 'grid', marquee_speed: 25 };
    if (!sec) return fallback;

    const pref = readLocalMarqueePref(sec.id);
    const rawMode =
        sec.display_mode ??
        sec.layout_mode ??
        sec.view_mode ??
        (pref && pref.display_mode) ??
        'grid';

    const modeStr = String(rawMode).trim().toLowerCase();
    let normalizedMode = 'grid';
    if (
        modeStr.includes('marquee') ||
        modeStr.includes('auto') ||
        modeStr.includes('scroll') ||
        modeStr.includes('متحرك') ||
        modeStr.includes('تمرير')
    ) {
        normalizedMode = 'marquee_ltr';
    } else if (
        modeStr.includes('horizontal') ||
        modeStr.includes('hand') ||
        modeStr.includes('سحب') ||
        modeStr.includes('أفقي')
    ) {
        normalizedMode = 'horizontal';
    }

    const rawSpeed =
        sec.marquee_speed ??
        sec.scroll_speed ??
        sec.speed_sec ??
        sec.speed ??
        (pref && (pref.marquee_speed ?? pref.scroll_speed ?? pref.speed)) ??
        25;

    return {
        display_mode: normalizedMode,
        marquee_speed: normalizeMarqueeSpeedValue(rawSpeed, 25),
    };
}

function ensureMarqueeLtrKeyframes() {
    if (document.getElementById('ofra-marquee-ltr-style')) return;
    const style = document.createElement('style');
    style.id = 'ofra-marquee-ltr-style';
    style.textContent = `
        @keyframes ofraMarqueeScrollLtr {
            0% { transform: translate3d(-50%, 0, 0); }
            100% { transform: translate3d(0%, 0, 0); }
        }
        .section-block .section-marquee-wrap {
            overflow: hidden !important;
            position: relative !important;
            width: 100% !important;
            max-width: 100% !important;
            direction: ltr !important;
            padding: 4px 0 !important;
        }
        .section-block .section-marquee-track {
            display: flex !important;
            flex-direction: row !important;
            flex-wrap: nowrap !important;
            align-items: stretch !important;
            gap: 10px;
            width: max-content !important;
            direction: ltr !important;
            will-change: transform;
            animation-name: ofraMarqueeScrollLtr !important;
            animation-timing-function: linear !important;
            animation-iteration-count: infinite !important;
            animation-direction: normal !important;
        }
        .section-block .section-marquee-track > * {
            flex: 0 0 auto !important;
            box-sizing: border-box !important;
            direction: var(--store-dir, rtl);
        }
        .section-block .section-marquee-track > .prod-card,
        .section-block .section-marquee-track > .product-card {
            width: 175px !important;
            min-width: 175px !important;
            max-width: 175px !important;
        }
        .section-block .section-marquee-track > .cat-square-card {
            width: 145px !important;
            min-width: 145px !important;
            max-width: 145px !important;
        }
        .section-block .section-marquee-track > .brand-circle {
            width: 86px !important;
            min-width: 86px !important;
            max-width: 86px !important;
        }
        @media (max-width: 600px) {
            .section-block .section-marquee-track > .prod-card,
            .section-block .section-marquee-track > .product-card {
                width: 150px !important;
                min-width: 150px !important;
                max-width: 150px !important;
            }
            .section-block .section-marquee-track > .cat-square-card {
                width: 124px !important;
                min-width: 124px !important;
                max-width: 124px !important;
            }
        }
        .section-block .section-marquee-wrap:hover .section-marquee-track {
            animation-play-state: paused;
        }
    `;
    document.head.appendChild(style);
}

function buildSeamlessMarqueeSequence(items, kind = 'products') {
    const cleanItems = Array.isArray(items) ? items.filter(Boolean) : [];
    if (!cleanItems.length) return [];
    const approxCardWidth = kind === 'brands' ? 96 : (kind === 'categories' ? 155 : 185);
    const viewportW = (typeof window !== 'undefined' && window.innerWidth) ? window.innerWidth : 1200;
    const minItemsPerHalf = Math.max(4, Math.ceil((viewportW * 1.15) / approxCardWidth));
    const halfUnit = [];
    while (halfUnit.length < minItemsPerHalf) {
        halfUnit.push(...cleanItems);
    }
    return [...halfUnit, ...halfUnit];
}

function getStorefrontCategorySectionId(cat) {
    if (!cat) return '';
    try {
        const raw = localStorage.getItem('ofra_category_section_prefs_v1');
        const map = raw ? JSON.parse(raw) : {};
        if (cat.id != null && map[String(cat.id)]) return String(map[String(cat.id)]);
    } catch (_) { }
    return cat.home_section_id ? String(cat.home_section_id) : '';
}

function getSectionParentId(sec) {
    if (!sec) return '';
    return String(sec.parent_section_id ?? sec.parent_id ?? '');
}

function getSubSectionsForParent(parentSec) {
    if (!parentSec || parentSec.id == null) return [];
    const pid = String(parentSec.id);
    return sortEntitiesByOrder(
        (storeData.sections || []).filter(s => s && String(s.id) !== pid && getSectionParentId(s) === pid)
    );
}

function getDescendantCategoryIds(rootCatId) {
    const root = String(rootCatId || '');
    if (!root) return [];
    const childrenByParent = new Map();
    sortEntitiesByOrder(storeData.categories || []).forEach(c => {
        const p = String((typeof getCategoryParentId === 'function' ? getCategoryParentId(c) : c.parent_id) ?? '');
        if (!childrenByParent.has(p)) childrenByParent.set(p, []);
        childrenByParent.get(p).push(String(c.id));
    });
    const visited = new Set([root]);
    const queue = [root];
    while (queue.length) {
        const cur = queue.shift();
        for (const childId of (childrenByParent.get(cur) || [])) {
            if (!visited.has(childId)) {
                visited.add(childId);
                queue.push(childId);
            }
        }
    }
    return Array.from(visited);
}

function buildCategoryChainBars(activeCatId) {
    const wrapper = document.createElement('div');
    wrapper.id = 'categoryHierarchyBars';
    wrapper.style.cssText = 'display:flex;flex-direction:column;gap:8px;margin-bottom:14px;';

    const allCats = sortEntitiesByOrder(storeData.categories || []);
    const byId = new Map(allCats.map(c => [String(c.id), c]));
    const activeCat = byId.get(String(activeCatId));
    if (!activeCat) return wrapper;

    const chain = [];
    let cursor = activeCat;
    const guard = new Set();
    while (cursor && !guard.has(String(cursor.id))) {
        guard.add(String(cursor.id));
        chain.unshift(cursor);
        const pId = String((typeof getCategoryParentId === 'function' ? getCategoryParentId(cursor) : cursor.parent_id) ?? '');
        cursor = pId ? byId.get(pId) : null;
    }

    const rootCat = chain[0];
    if (rootCat && rootCat.show_categories_bar !== false) {
        const directChildren = allCats.filter(c =>
            String((typeof getCategoryParentId === 'function' ? getCategoryParentId(c) : c.parent_id) ?? '') === String(activeCat.id)
        );
        const siblingCats = allCats.filter(c =>
            String((typeof getCategoryParentId === 'function' ? getCategoryParentId(c) : c.parent_id) ?? '') ===
            String((typeof getCategoryParentId === 'function' ? getCategoryParentId(activeCat) : activeCat.parent_id) ?? '')
        );
        const barCats = directChildren.length ? directChildren : (siblingCats.length > 1 ? siblingCats : []);

        if (barCats.length) {
            const bar = document.createElement('div');
            bar.className = 'section-horizontal-row';
            bar.style.cssText = 'display:flex;gap:8px;overflow-x:auto;padding:4px 2px 8px;';
            barCats.forEach(c => {
                const isCur = String(c.id) === String(activeCat.id);
                const chip = document.createElement('button');
                chip.type = 'button';
                chip.style.cssText = `flex:0 0 auto;padding:7px 14px;border-radius:999px;border:1px solid var(--primary-color,#C6A15B);background:${isCur ? 'var(--primary-color,#C6A15B)' : '#fff'};color:#111;font-weight:700;font-size:12.5px;cursor:pointer;white-space:nowrap;`;
                chip.textContent = currentLang === 'en' ? (c.name_en || c.name_ar || '') : (c.name_ar || c.name_en || '');
                chip.onclick = () => {
                    if (bar.dataset.dragging === '1') return;
                    openCategoryView(c);
                };
                bar.appendChild(chip);
            });
            attachDragScroll(bar);
            wrapper.appendChild(bar);
        }
    }
    return wrapper;
}

function attachDragScroll(el) {
    if (!el || el.dataset.dragBound === '1') return;
    el.dataset.dragBound = '1';
    let isDown = false, startX = 0, scrollLeft = 0, moved = false;
    el.addEventListener('mousedown', e => {
        if (e.button !== 0) return;
        isDown = true;
        moved = false;
        startX = e.pageX - el.offsetLeft;
        scrollLeft = el.scrollLeft;
    });
    window.addEventListener('mouseup', () => {
        if (!isDown) return;
        isDown = false;
        if (moved) {
            setTimeout(() => { el.dataset.dragging = '0'; }, 40);
        }
    });
    el.addEventListener('mousemove', e => {
        if (!isDown) return;
        const x = e.pageX - el.offsetLeft;
        const walk = (x - startX) * 1.2;
        if (Math.abs(walk) > 5) {
            moved = true;
            el.dataset.dragging = '1';
        }
        el.scrollLeft = scrollLeft - walk;
    });
}

function getBrandsForSection(sec) {
    if (!sec) return [];
    const secId = String(sec.id);
    const linked = sortEntitiesByOrder((storeData.brands || []).filter(br => {
        if (!br) return false;
        if (Array.isArray(br.home_section_ids) && br.home_section_ids.map(String).includes(secId)) return true;
        if (Array.isArray(sec.brand_ids) && sec.brand_ids.map(String).includes(String(br.id))) return true;
        if (sec.brand_id && String(br.id) === String(sec.brand_id)) return true;
        return false;
    }));
    if (linked.length) return linked;
    if (String(sec.section_type || '').toLowerCase() === 'brands') {
        return sortEntitiesByOrder(storeData.brands || []);
    }
    return [];
}

function getCategoriesForSection(sec) {
    if (!sec) return [];
    const secId = String(sec.id);
    const isCatSec = /فئ|cat/i.test(`${sec.section_type || ''} ${sec.title_ar || ''} ${sec.title_en || ''}`);
    const linked = sortEntitiesByOrder((storeData.categories || []).filter(c => {
        if (!c) return false;
        const mappedSecId = getStorefrontCategorySectionId(c);
        if (mappedSecId) return mappedSecId === secId;
        if (Array.isArray(c.home_section_ids) && c.home_section_ids.map(String).includes(secId)) return true;
        if (Array.isArray(sec.category_ids) && sec.category_ids.map(String).includes(String(c.id))) return true;
        if (sec.category_id && String(c.id) === String(sec.category_id)) return true;
        return false;
    }));
    if (linked.length) return linked;
    if (String(sec.section_type || '').toLowerCase() === 'categories' || isCatSec) {
        return sortEntitiesByOrder(
            (storeData.categories || []).filter(c => !(typeof getCategoryParentId === 'function' ? getCategoryParentId(c) : c.parent_id))
        );
    }
    return [];
}

function buildSectionRelatedBlocks(sec, secEl) {
    if (!sec || !secEl) return;
    const bList = getBrandsForSection(sec);
    if (bList.length) {
        const box = document.createElement('div');
        box.style.cssText = 'margin-bottom:14px;';
        const t = document.createElement('div');
        t.style.cssText = 'font-weight:800;font-size:14px;margin-bottom:8px;';
        t.textContent = currentLang === 'en' ? 'Related Brands' : 'البراندات المرتبطة';
        box.appendChild(t);
        renderBrandsCollection(box, bList, 'grid', 28);
        secEl.appendChild(box);
    }

    const lCats = getCategoriesForSection(sec);
    if (lCats.length) {
        const box = document.createElement('div');
        box.style.cssText = 'margin-bottom:14px;';
        const t = document.createElement('div');
        t.style.cssText = 'font-weight:800;font-size:14px;margin-bottom:8px;';
        t.textContent = currentLang === 'en' ? 'Related Categories' : 'الفئات المرتبطة';
        box.appendChild(t);
        renderCategoriesCollection(box, lCats, 'grid', 28);
        secEl.appendChild(box);
    }
}

function buildSubSectionsHorizontalStrip(parentSec, onSelectSubSec, selectedSubSecId = '') {
    const subs = getSubSectionsForParent(parentSec);
    if (!subs.length) return null;

    const strip = document.createElement('div');
    strip.className = 'sub-sections-horizontal-strip section-horizontal-row';
    strip.style.cssText = 'display:flex;gap:8px;overflow-x:auto;padding:8px 2px 12px;margin-bottom:10px;scrollbar-width:thin;';

    const allBtn = document.createElement('button');
    allBtn.type = 'button';
    const isAllSelected = !selectedSubSecId;
    allBtn.className = `sub-sec-chip${isAllSelected ? ' active' : ''}`;
    allBtn.style.cssText = `flex:0 0 auto;padding:8px 14px;border-radius:999px;border:1px solid var(--primary-color, #C6A15B);background:${isAllSelected ? 'var(--primary-color, #C6A15B)' : '#fff'};color:#111;font-weight:700;font-size:12.5px;cursor:pointer;white-space:nowrap;`;
    allBtn.textContent = currentLang === 'en' ? 'All' : 'الكل';
    allBtn.onclick = () => {
        if (strip.dataset.dragging === '1') return;
        if (typeof onSelectSubSec === 'function') onSelectSubSec(null);
    };
    strip.appendChild(allBtn);

    subs.forEach(sub => {
        const btn = document.createElement('button');
        btn.type = 'button';
        const isSelected = String(sub.id) === String(selectedSubSecId);
        btn.className = `sub-sec-chip${isSelected ? ' active' : ''}`;
        btn.style.cssText = `flex:0 0 auto;padding:8px 14px;border-radius:999px;border:1px solid var(--primary-color, #C6A15B);background:${isSelected ? 'var(--primary-color, #C6A15B)' : '#fff'};color:${isSelected ? '#111' : 'var(--text-primary, #111)'};font-weight:700;font-size:12.5px;cursor:pointer;white-space:nowrap;`;
        if (sub.text_color && storeSync.isSafeHexColor(sub.text_color) && !isSelected) {
            btn.style.color = sub.text_color;
        }
        if (sub.font_family) {
            btn.style.fontFamily = sub.font_family;
        }
        btn.textContent = currentLang === 'en' ? (sub.title_en || sub.title_ar || '') : (sub.title_ar || sub.title_en || '');
        btn.onclick = () => {
            if (strip.dataset.dragging === '1') return;
            if (typeof onSelectSubSec === 'function') onSelectSubSec(sub);
        };
        strip.appendChild(btn);
    });

    attachDragScroll(strip);
    return strip;
}

function handleBannerClick(b) {
    if (!b) return;
    const tType = String(b.target_type || b.cta_type || b.action_type || '').toLowerCase().trim();
    const tVal = String(b.target_value || b.cta_url || b.cta_target || b.link_url || '').trim();
    if (!tType && !tVal) return;

    if (tType === 'product' && tVal) {
        const prod = (window.latestCatalog || []).find(p => String(p.id) === tVal || String(p.slug || '') === tVal);
        if (prod) { openProductModal(prod); return; }
    } else if (tType === 'category' && tVal) {
        const cat = (storeData.categories || []).find(c => String(c.id) === tVal || String(c.slug || '') === tVal);
        if (cat) { handleCategorySelection(cat); return; }
    } else if (tType === 'brand' && tVal) {
        const br = (storeData.brands || []).find(item => String(item.id) === tVal || String(item.slug || '') === tVal);
        if (br) { openBrandView(br); return; }
    } else if (tType === 'section' && tVal) {
        const sec = (storeData.sections || []).find(s => String(s.id) === tVal);
        if (sec) { openSectionView(sec); return; }
    }

    if (/^https?:\/\//i.test(tVal)) {
        window.open(storeSync.safeUrl(tVal), '_blank', 'noopener,noreferrer');
    }
}

function renderBannerElement(b) {
    const wrap = document.createElement('div');
    wrap.className = 'banner-box';
    if (b.bg_color && storeSync.isSafeHexColor(b.bg_color)) {
        wrap.style.backgroundColor = b.bg_color;
    }

    const slides = [];
    const mainImg = storeSync.safeUrl(b.desktop_image_url || b.mobile_image_url || b.image_url || '');
    if (mainImg) slides.push(mainImg);
    if (Array.isArray(b.gallery_images)) {
        b.gallery_images.forEach(u => {
            const safe = storeSync.safeUrl(u);
            if (safe && !slides.includes(safe)) slides.push(safe);
        });
    }
    if (Array.isArray(b.images)) {
        b.images.forEach(u => {
            const safe = storeSync.safeUrl(u);
            if (safe && !slides.includes(safe)) slides.push(safe);
        });
    }

    if (slides.length) {
        const img = document.createElement('img');
        img.src = slides[0];
        img.alt = storeSync.escapeHtml(b.title_ar || b.title_en || 'Banner');
        img.loading = 'lazy';
        wrap.appendChild(img);

        if (slides.length > 1) {
            let idx = 0;
            const dotsBox = document.createElement('div');
            dotsBox.className = 'banner-dots';
            const dots = slides.map((_, i) => {
                const dot = document.createElement('span');
                dot.className = `banner-dot${i === 0 ? ' active' : ''}`;
                dot.onclick = e => {
                    e.stopPropagation();
                    idx = i;
                    img.src = slides[idx];
                    dots.forEach((d, di) => d.classList.toggle('active', di === idx));
                };
                dotsBox.appendChild(dot);
                return dot;
            });
            wrap.appendChild(dotsBox);

            const secVal = Number(b.slide_interval_sec || 0);
            const intervalMs = secVal > 0 ? Math.max(2000, secVal * 1000) : Math.max(2500, Number(b.slide_interval_ms || 4500));
            const timer = setInterval(() => {
                if (!document.body.contains(wrap)) {
                    clearInterval(timer);
                    return;
                }
                idx = (idx + 1) % slides.length;
                img.src = slides[idx];
                dots.forEach((d, di) => d.classList.toggle('active', di === idx));
            }, intervalMs);
            storeSync.bannerTimers.push(timer);
        }
    }

    const titleText = currentLang === 'en' ? (b.title_en || b.title_ar || '') : (b.title_ar || b.title_en || '');
    const subText = currentLang === 'en' ? (b.subtitle_en || b.subtitle_ar || '') : (b.subtitle_ar || b.subtitle_en || '');
    const ctaText = currentLang === 'en' ? (b.cta_text_en || b.cta_text_ar || '') : (b.cta_text_ar || b.cta_text_en || '');

    if (titleText || subText || (ctaText && b.show_cta !== false)) {
        const overlay = document.createElement('div');
        const pos = ['top', 'center', 'bottom'].includes(String(b.text_position || '').toLowerCase())
            ? String(b.text_position).toLowerCase()
            : 'bottom';
        overlay.className = `banner-overlay pos-${pos}`;
        if (titleText) {
            const h = document.createElement('div');
            h.className = 'banner-title-text';
            if (b.title_color && storeSync.isSafeHexColor(b.title_color)) h.style.color = b.title_color;
            else if (b.text_color && storeSync.isSafeHexColor(b.text_color)) h.style.color = b.text_color;
            if (b.title_font_family || b.font_family) h.style.fontFamily = `'${b.title_font_family || b.font_family}', sans-serif`;
            if (b.title_font_size) h.style.fontSize = b.title_font_size;
            h.textContent = titleText;
            overlay.appendChild(h);
        }
        if (subText) {
            const p = document.createElement('div');
            p.className = 'banner-subtitle-text';
            if (b.text_color && storeSync.isSafeHexColor(b.text_color)) p.style.color = b.text_color;
            if (b.font_family) p.style.fontFamily = `'${b.font_family}', sans-serif`;
            p.textContent = subText;
            overlay.appendChild(p);
        }
        if (ctaText && b.show_cta !== false) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'banner-cta-btn';
            if (b.cta_bg_color && storeSync.isSafeHexColor(b.cta_bg_color)) btn.style.backgroundColor = b.cta_bg_color;
            if (b.cta_text_color && storeSync.isSafeHexColor(b.cta_text_color)) btn.style.color = b.cta_text_color;
            if (b.font_family) btn.style.fontFamily = `'${b.font_family}', sans-serif`;
            btn.textContent = ctaText;
            btn.onclick = e => {
                e.stopPropagation();
                handleBannerClick(b);
            };
            overlay.appendChild(btn);
        }
        wrap.appendChild(overlay);
    }

    wrap.onclick = () => handleBannerClick(b);
    return wrap;
}

function getProductTagStrings(p) {
    if (!p) return [];
    const list = [];
    if (Array.isArray(p.tags)) {
        p.tags.forEach(t => { if (t != null) list.push(String(t).trim().toLowerCase()); });
    } else if (typeof p.tags === 'string' && p.tags.trim()) {
        p.tags.split(/[,،]+/).forEach(t => list.push(t.trim().toLowerCase()));
    }
    if (p.tag_slug) list.push(String(p.tag_slug).trim().toLowerCase());
    if (p.badge_text) list.push(String(p.badge_text).trim().toLowerCase());
    return list.filter(Boolean);
}

function renderProductCard(p) {
    const card = document.createElement('div');
    card.className = 'product-card';
    card.dataset.productId = String(p.id || '');
    const pTags = getProductTagStrings(p);
    if (pTags.length) card.dataset.tags = pTags.join(',');

    if (p.text_color && storeSync.isSafeHexColor(p.text_color)) {
        card.style.color = p.text_color;
    }
    if (p.font_family) {
        card.style.fontFamily = p.font_family;
    }
    card.onclick = () => {
        if (card.closest('[data-dragging="1"]')) return;
        openProductModal(p);
    };

    const imgs = [];
    if (p.main_image_url) imgs.push(p.main_image_url);
    if (p.image_url && !imgs.includes(p.image_url)) imgs.push(p.image_url);
    if (Array.isArray(p.gallery_images)) p.gallery_images.forEach(u => { if (u && !imgs.includes(u)) imgs.push(u); });
    if (Array.isArray(p.images)) p.images.forEach(u => { if (u && !imgs.includes(u)) imgs.push(u); });

    const safeImg = storeSync.safeUrl(imgs[0] || '');
    const title = currentLang === 'en' ? (p.name_en || p.name_ar || '') : (p.name_ar || p.name_en || '');
    const baseNum = Number(p.base_price ?? p.price ?? 0);
    const saleNum = Number(p.sale_price ?? 0);
    const hasSale = saleNum > 0 && (baseNum <= 0 || saleNum < baseNum);
    const priceNum = hasSale ? saleNum : baseNum;
    const oldPriceNum = hasSale ? baseNum : 0;

    card.innerHTML = `
        ${p.badge_text ? `<span class="product-badge">${storeSync.escapeHtml(p.badge_text)}</span>` : ''}
        <div class="product-img-wrap">
            ${safeImg ? `<img src="${safeImg}" alt="${storeSync.escapeHtml(title)}" loading="lazy" />` : '<div class="product-no-img">OFRA</div>'}
        </div>
        <div class="product-title">${storeSync.escapeHtml(title)}</div>
        <div class="product-price-row">
            <span class="product-price">${storeSync.escapeHtml(formatPrice(priceNum))}</span>
            ${oldPriceNum ? `<span class="product-old-price">${storeSync.escapeHtml(formatPrice(oldPriceNum))}</span>` : ''}
        </div>
    `;
    return card;
}

function renderCategorySquareCard(cat) {
    const card = document.createElement('div');
    card.className = 'cat-square-card';
    card.onclick = () => {
        if (card.closest('[data-dragging="1"]')) return;
        handleCategorySelection(cat);
    };

    const imgRaw = cat.icon_url || cat.banner_url || cat.image_url || '';
    const safeImg = storeSync.safeUrl(imgRaw);
    const label = currentLang === 'en' ? (cat.name_en || cat.name_ar || '') : (cat.name_ar || cat.name_en || '');
    const lblStyle = [];
    if (cat.title_color && storeSync.isSafeHexColor(cat.title_color)) lblStyle.push(`color:${cat.title_color}`);
    else if (cat.text_color && storeSync.isSafeHexColor(cat.text_color)) lblStyle.push(`color:${cat.text_color}`);
    if (cat.font_family) lblStyle.push(`font-family:'${cat.font_family}', sans-serif`);

    card.innerHTML = `
        <div class="cat-square-img">
            ${safeImg ? `<img src="${safeImg}" alt="${storeSync.escapeHtml(label)}" loading="lazy" />` : '<span>❖</span>'}
        </div>
        <span class="cat-square-title"${lblStyle.length ? ` style="${lblStyle.join(';')}"` : ''}>${storeSync.escapeHtml(label)}</span>
    `;
    return card;
}

function renderBrandCircleCard(br) {
    const item = document.createElement('div');
    item.className = 'brand-circle';
    item.onclick = () => {
        if (item.closest('[data-dragging="1"]')) return;
        openBrandView(br);
    };
    const safeLogo = storeSync.safeUrl(br.logo_url || br.image_url || '');
    const label = currentLang === 'en' ? (br.name_en || br.name_ar || '') : (br.name_ar || br.name_en || '');
    const labelElStyle = [];
    if (br.title_color && storeSync.isSafeHexColor(br.title_color)) labelElStyle.push(`color:${br.title_color}`);
    else if (br.text_color && storeSync.isSafeHexColor(br.text_color)) labelElStyle.push(`color:${br.text_color}`);
    if (br.font_family) labelElStyle.push(`font-family:'${br.font_family}', sans-serif`);
    item.innerHTML = `
        ${safeLogo
            ? `<img src="${safeLogo}" alt="${storeSync.escapeHtml(label)}" loading="lazy" />`
            : '<div class="brand-fallback-badge">★</div>'}
        <span${labelElStyle.length ? ` style="${labelElStyle.join(';')}"` : ''}>${storeSync.escapeHtml(label)}</span>
    `;
    return item;
}

function renderItemsWithDisplayMode(parentEl, items, renderItemFn, displayMode = 'grid', marqueeSpeed = 25, kind = 'products') {
    if (!Array.isArray(items) || !items.length) return;
    const modeStr = String(displayMode || 'grid').trim().toLowerCase();
    const durationSec = normalizeMarqueeSpeedValue(marqueeSpeed, 25);

    const isMarquee =
        modeStr === 'marquee_ltr' ||
        modeStr === 'marquee_rtl' ||
        modeStr.includes('marquee') ||
        modeStr.includes('auto') ||
        modeStr.includes('scroll') ||
        modeStr.includes('متحرك') ||
        modeStr.includes('تمرير');

    const isHorizontal =
        !isMarquee &&
        (modeStr === 'horizontal' ||
            modeStr.includes('horizontal') ||
            modeStr.includes('hand') ||
            modeStr.includes('سحب') ||
            modeStr.includes('أفقي'));

    if (isMarquee) {
        ensureMarqueeLtrKeyframes();
        const wrap = document.createElement('div');
        wrap.className = `section-marquee-wrap kind-${kind}`;
        wrap.style.setProperty('--store-dir', currentLang === 'en' ? 'ltr' : 'rtl');

        const track = document.createElement('div');
        track.className = `section-marquee-track kind-${kind}`;
        track.style.setProperty('--sec-marquee-duration', `${durationSec}s`);
        track.style.setProperty('--store-dir', currentLang === 'en' ? 'ltr' : 'rtl');
        track.style.animationName = 'ofraMarqueeScrollLtr';
        track.style.animationDuration = `${durationSec}s`;
        track.style.animationTimingFunction = 'linear';
        track.style.animationIterationCount = 'infinite';
        track.style.animationDirection = 'normal';

        const loopItems = buildSeamlessMarqueeSequence(items, kind);
        loopItems.forEach(it => track.appendChild(renderItemFn(it)));
        wrap.appendChild(track);
        attachDragScroll(wrap);
        parentEl.appendChild(wrap);
        return;
    }

    if (isHorizontal) {
        const row = document.createElement('div');
        row.className = `section-horizontal-row kind-${kind}`;
        items.forEach(it => row.appendChild(renderItemFn(it)));
        attachDragScroll(row);
        parentEl.appendChild(row);
        return;
    }

    const grid = document.createElement('div');
    if (kind === 'categories') {
        grid.className = 'cats-square-grid';
    } else if (kind === 'brands') {
        grid.className = 'brands-strip brands-grid';
    } else {
        grid.className = 'products-grid-3';
    }
    items.forEach(it => grid.appendChild(renderItemFn(it)));
    parentEl.appendChild(grid);
}

function renderCategoriesCollection(container, catsList, displayMode = 'grid', marqueeSpeed = 28) {
    renderItemsWithDisplayMode(container, sortEntitiesByOrder(catsList), renderCategorySquareCard, displayMode, marqueeSpeed, 'categories');
}

function renderBrandsCollection(container, brandsList, displayMode = 'grid', marqueeSpeed = 28) {
    renderItemsWithDisplayMode(container, sortEntitiesByOrder(brandsList), renderBrandCircleCard, displayMode, marqueeSpeed, 'brands');
}

function renderBrandsStrip(container, brandsList, displayMode = 'grid', marqueeSpeed = 28) {
    renderBrandsCollection(container, brandsList, displayMode, marqueeSpeed);
}

function getProductsForSection(sec, catalog) {
    if (!sec) return [];
    const secId = String(sec.id);
    const linked = (catalog || []).filter(p =>
        p && Array.isArray(p.home_section_ids) && p.home_section_ids.map(String).includes(secId)
    );
    if (linked.length) return linked;

    const tagSlug = String(sec.tag_slug || sec.slug || '').trim().toLowerCase();
    const catIds = Array.isArray(sec.category_ids) ? sec.category_ids.map(String) : (sec.category_id ? [String(sec.category_id)] : []);
    const brandIds = Array.isArray(sec.brand_ids) ? sec.brand_ids.map(String) : (sec.brand_id ? [String(sec.brand_id)] : []);

    const matchedByRel = (catalog || []).filter(p => {
        if (!p) return false;
        const byCat = catIds.length && catIds.includes(String(p.category_id ?? ''));
        const byBrand = brandIds.length && brandIds.includes(String(p.brand_id ?? ''));
        const pTags = getProductTagStrings(p);
        const byTag = tagSlug && pTags.some(t => t === tagSlug || t.includes(tagSlug));
        return byCat || byBrand || byTag;
    });
    if (matchedByRel.length) return matchedByRel;

    const rule = String(sec.filter_rule || '').toLowerCase();
    if (rule.includes('best_seller')) {
        const badged = (catalog || []).filter(p => /أكثر|best/i.test(String(p.badge_text || '')));
        return badged.length ? badged : (catalog || []);
    }
    if (rule.includes('featured')) {
        return (catalog || []).filter(p => Boolean(p.is_featured));
    }
    return sec.section_type === 'products' ? (catalog || []) : [];
}

async function renderAllStorefront() {
    applySettingsToHeader(storeData.settings || {});
    storeSync.bannerTimers.forEach(t => clearInterval(t));
    storeSync.bannerTimers = [];
    ensureMarqueeLtrKeyframes();

    const notice = document.getElementById('filterBannerNotice');
    const noticeText = document.getElementById('filterBannerText');
    const heroBox = document.getElementById('heroBannersContainer');
    const secBox = getHomeSectionsEl();
    const allSecEl = document.getElementById('allProductsSection');
    const allGrid = getAllProductsGridEl();

    const hasFilter = Boolean(
        activeFilter.label || activeFilter.search || activeFilter.categoryId || activeFilter.brandId || activeFilter.sectionObj
    );

    if (notice && noticeText) {
        notice.style.display = hasFilter ? 'flex' : 'none';
        if (hasFilter) {
            noticeText.textContent = activeFilter.label || activeFilter.search || '';
        }
    }

    if (hasFilter) {
        if (heroBox) heroBox.innerHTML = '';
        if (secBox) secBox.innerHTML = '';
        if (allSecEl) {
            allSecEl.style.display = 'block';
            let existingBackBtn = allSecEl.querySelector('#categoryBackBtn');
            if (activeFilter.mode === 'category' && !existingBackBtn) {
                const headRow = allSecEl.querySelector('.section-head') || allSecEl;
                existingBackBtn = document.createElement('button');
                existingBackBtn.id = 'categoryBackBtn';
                existingBackBtn.type = 'button';
                existingBackBtn.className = 'btn btn-outline';
                existingBackBtn.style.marginInlineEnd = '8px';
                existingBackBtn.textContent = currentLang === 'en' ? '← Back' : '← رجوع';
                existingBackBtn.onclick = goBackCategoryView;
                headRow.prepend(existingBackBtn);
            } else if (activeFilter.mode !== 'category' && existingBackBtn) {
                existingBackBtn.remove();
            }

            allSecEl.querySelector('#categoryHierarchyBars')?.remove();
            allSecEl.querySelector('#sectionRelatedContainer')?.remove();
            const headTitle = allSecEl.querySelector('.section-title');
            if (headTitle) {
                headTitle.textContent = activeFilter.label || (currentLang === 'en' ? 'Products' : 'المنتجات');
            }

            let filteredList = [];
            if (activeFilter.mode === 'category' && activeFilter.categoryId) {
                const gEl = allSecEl.querySelector('#allProductsGrid') || allSecEl.querySelector('#mainProductsGrid');
                if (gEl) allSecEl.insertBefore(buildCategoryChainBars(activeFilter.categoryId), gEl);
                const catIds = new Set(getDescendantCategoryIds(activeFilter.categoryId));
                const rawProds = await storeSync.fetchProducts({ page: 1, limit: 150, search: activeFilter.search });
                filteredList = rawProds.filter(p => catIds.has(String(p.category_id || '')));
            } else if (activeFilter.mode === 'section' && activeFilter.sectionObj) {
                const targetSec = activeFilter.subSectionObj || activeFilter.sectionObj;
                const rw = document.createElement('div');
                rw.id = 'sectionRelatedContainer';
                const subStrip = buildSubSectionsHorizontalStrip(
                    activeFilter.sectionObj,
                    (subSec) => {
                        activeFilter.subSectionObj = subSec || null;
                        const activeObj = subSec || activeFilter.sectionObj;
                        activeFilter.label = currentLang === 'en' ? (activeObj.title_en || activeObj.title_ar) : (activeObj.title_ar || activeObj.title_en);
                        renderAllStorefront();
                    },
                    activeFilter.subSectionObj ? activeFilter.subSectionObj.id : ''
                );
                if (subStrip) rw.appendChild(subStrip);
                buildSectionRelatedBlocks(targetSec, rw);
                if (allGrid) allSecEl.insertBefore(rw, allGrid);
                const rawProds = await storeSync.fetchProducts({
                    page: 1,
                    limit: Math.max(80, Number(targetSec.items_limit || 24)),
                    categoryId: targetSec.category_id || '',
                    brandId: targetSec.brand_id || '',
                    filterRule: targetSec.filter_rule || '',
                });
                filteredList = getProductsForSection(targetSec, rawProds);
            } else {
                filteredList = await storeSync.fetchProducts({
                    page: 1,
                    limit: 100,
                    search: activeFilter.search,
                    brandId: activeFilter.brandId,
                    categoryId: activeFilter.categoryId,
                });
            }

            window.latestCatalog = filteredList;
            if (allGrid) {
                allGrid.innerHTML = '';
                if (!filteredList.length) {
                    allGrid.innerHTML = `<div style="padding:18px;color:#666">${currentLang === 'en' ? 'No matching items found.' : 'لا توجد عناصر مطابقة حالياً.'}</div>`;
                } else {
                    filteredList.forEach(p => allGrid.appendChild(renderProductCard(p)));
                }
            }
        }
        renderFooter();
        return;
    }

    if (allSecEl) allSecEl.style.display = 'none';
    const catalog = await storeSync.fetchProducts({ page: 1, limit: 100 });
    window.latestCatalog = catalog;

    if (heroBox) {
        heroBox.innerHTML = '';
        const unlinkedBanners = sortEntitiesByOrder((storeData.banners || []).filter(b => !b.section_id));
        unlinkedBanners.forEach(b => heroBox.appendChild(renderBannerElement(b)));
    }

    if (!secBox) {
        renderFooter();
        return;
    }

    secBox.innerHTML = '';
    const topSections = sortEntitiesByOrder((storeData.sections || []).filter(s => !getSectionParentId(s)));
    for (const sec of topSections) {
        const secEl = document.createElement('section');
        secEl.className = 'section-block';
        secEl.dataset.sectionId = String(sec.id);

        const layout = getStorefrontSectionLayout(sec);
        secEl.dataset.displayMode = layout.display_mode;
        secEl.dataset.marqueeSpeed = String(layout.marquee_speed);

        if (sec.bg_color && storeSync.isSafeHexColor(sec.bg_color)) {
            secEl.style.backgroundColor = sec.bg_color;
        }
        if (sec.text_color && storeSync.isSafeHexColor(sec.text_color)) {
            secEl.style.color = sec.text_color;
        }
        if (sec.font_family) {
            secEl.style.fontFamily = `'${sec.font_family}', sans-serif`;
        }

        const head = document.createElement('div');
        head.className = 'section-head';
        const titleEl = document.createElement('h2');
        titleEl.className = 'section-title';
        if (sec.title_color && storeSync.isSafeHexColor(sec.title_color)) {
            titleEl.style.color = sec.title_color;
        }
        titleEl.textContent = currentLang === 'en' ? (sec.title_en || sec.title_ar || '') : (sec.title_ar || sec.title_en || '');
        head.appendChild(titleEl);

        const viewAllBtn = document.createElement('button');
        viewAllBtn.type = 'button';
        viewAllBtn.className = 'view-all-link-btn';
        viewAllBtn.textContent = currentLang === 'en' ? 'View All' : 'عرض الكل';
        viewAllBtn.onclick = () => openSectionView(sec);
        head.appendChild(viewAllBtn);

        secEl.appendChild(head);

        // عرض شريط الأقسام الفرعية إن وُجدت في قاعدة البيانات
        const subSections = getSubSectionsForParent(sec);
        if (subSections.length) {
            const subBar = document.createElement('div');
            subBar.className = 'ofra-sub-sections-bar';
            const chipAll = document.createElement('button');
            chipAll.type = 'button';
            chipAll.className = 'ofra-sub-section-chip active';
            chipAll.textContent = currentLang === 'en' ? 'All' : 'الكل';

            const renderBodyForTarget = (targetObj) => {
                secEl.querySelector('.section-dynamic-body')?.remove();
                const bodyHolder = document.createElement('div');
                bodyHolder.className = 'section-dynamic-body';

                const bList = getBrandsForSection(targetObj);
                if (bList.length) renderBrandsCollection(bodyHolder, bList, layout.display_mode, layout.marquee_speed);

                const cList = getCategoriesForSection(targetObj);
                if (cList.length) renderCategoriesCollection(bodyHolder, cList, layout.display_mode, layout.marquee_speed);

                const pList = getProductsForSection(targetObj, catalog);
                if (pList.length) {
                    renderItemsWithDisplayMode(
                        bodyHolder,
                        pList.slice(0, Number(targetObj.items_limit || 12)),
                        renderProductCard,
                        layout.display_mode,
                        layout.marquee_speed,
                        'products'
                    );
                }
                secEl.appendChild(bodyHolder);
            };

            chipAll.onclick = () => {
                subBar.querySelectorAll('.ofra-sub-section-chip').forEach(c => c.classList.remove('active'));
                chipAll.classList.add('active');
                renderBodyForTarget(sec);
            };
            subBar.appendChild(chipAll);

            subSections.forEach(sub => {
                const chip = document.createElement('button');
                chip.type = 'button';
                chip.className = 'ofra-sub-section-chip';
                chip.textContent = currentLang === 'en' ? (sub.title_en || sub.title_ar || '') : (sub.title_ar || sub.title_en || '');
                chip.onclick = () => {
                    subBar.querySelectorAll('.ofra-sub-section-chip').forEach(c => c.classList.remove('active'));
                    chip.classList.add('active');
                    renderBodyForTarget(sub);
                };
                subBar.appendChild(chip);
            });

            secEl.appendChild(subBar);
            const secBanners = sortEntitiesByOrder((storeData.banners || []).filter(b => String(b.section_id) === String(sec.id)));
            secBanners.forEach(b => secEl.appendChild(renderBannerElement(b)));
            renderBodyForTarget(sec);
        } else {
            const secBanners = sortEntitiesByOrder((storeData.banners || []).filter(b => String(b.section_id) === String(sec.id)));
            secBanners.forEach(b => secEl.appendChild(renderBannerElement(b)));

            const secBrands = getBrandsForSection(sec);
            if (secBrands.length) {
                renderBrandsCollection(secEl, secBrands, layout.display_mode, layout.marquee_speed);
            }

            const linkedCats = getCategoriesForSection(sec);
            if (linkedCats.length) {
                renderCategoriesCollection(secEl, linkedCats, layout.display_mode, layout.marquee_speed);
            }

            const listForSec = getProductsForSection(sec, catalog);
            if (listForSec.length) {
                renderItemsWithDisplayMode(
                    secEl,
                    listForSec.slice(0, Number(sec.items_limit || 12)),
                    renderProductCard,
                    layout.display_mode,
                    layout.marquee_speed,
                    'products'
                );
            }
        }

        secBox.appendChild(secEl);
    }

    if (window.OfraCustomizationPatch && typeof window.OfraCustomizationPatch.applyHeaderStateToDom === 'function') {
        window.OfraCustomizationPatch.applyHeaderStateToDom(null);
    }
    renderFooter();
}
