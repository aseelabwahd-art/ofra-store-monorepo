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

function normalizeMarqueeSpeedValue(rawSpeed, fallback = 15) {
    const num = Number(rawSpeed);
    if (!Number.isFinite(num) || num <= 0) return fallback;
    return Number(Math.max(3, Math.min(120, num)).toFixed(2));
}

function getStorefrontSectionLayout(sec) {
    const fallback = { display_mode: 'grid', marquee_speed: 15 };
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
        modeStr === 'marquee' ||
        modeStr === 'marquee_ltr' ||
        modeStr === 'marquee_rtl' ||
        modeStr.includes('marquee') ||
        modeStr.includes('auto') ||
        modeStr.includes('تمرير')
    ) {
        normalizedMode = 'marquee';
    } else if (
        modeStr === 'horizontal' ||
        modeStr === 'horizontal_scroll' ||
        modeStr.includes('horizontal') ||
        modeStr.includes('سحب') ||
        modeStr.includes('أفقي')
    ) {
        normalizedMode = 'horizontal';
    }

    const rawSpeed =
        sec.marquee_speed ??
        sec.scroll_speed ??
        sec.speed_sec ??
        (pref && (pref.marquee_speed ?? pref.scroll_speed)) ??
        15;

    return {
        display_mode: normalizedMode,
        marquee_speed: normalizeMarqueeSpeedValue(rawSpeed, 15),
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
        .ofra-sub-sections-bar {
            display: flex !important;
            flex-direction: row !important;
            flex-wrap: nowrap !important;
            gap: 8px;
            overflow-x: auto !important;
            padding: 6px 2px 12px;
            margin-bottom: 10px;
            scrollbar-width: thin;
            -webkit-overflow-scrolling: touch;
        }
        .ofra-sub-section-chip {
            flex: 0 0 auto !important;
            padding: 7px 15px;
            border-radius: 999px;
            border: 1px solid var(--primary-color, #C6A15B);
            background: #ffffff;
            color: #111111;
            font-weight: 700;
            font-size: 13px;
            cursor: pointer;
            white-space: nowrap;
            transition: all .2s ease;
        }
        .ofra-sub-section-chip.active {
            background: var(--primary-color, #C6A15B);
            color: #111111;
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
        (storeData.sections || []).filter(s =>
            s && s.is_active !== false && String(s.id) !== pid && getSectionParentId(s) === pid
        )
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
        if (!br || br.is_active === false) return false;
        if (Array.isArray(br.home_section_ids) && br.home_section_ids.map(String).includes(secId)) return true;
        if (Array.isArray(sec.brand_ids) && sec.brand_ids.map(String).includes(String(br.id))) return true;
        if (sec.brand_id && String(br.id) === String(sec.brand_id)) return true;
        return false;
    }));
    if (linked.length) return linked;
    if (String(sec.section_type || '').toLowerCase() === 'brands') {
        return sortEntitiesByOrder((storeData.brands || []).filter(b => b && b.is_active !== false));
    }
    return [];
}

function getCategoriesForSection(sec) {
    if (!sec) return [];
    const secId = String(sec.id);
    const isCatSec = String(sec.section_type || '').toLowerCase() === 'categories';
    const linked = sortEntitiesByOrder((storeData.categories || []).filter(c => {
        if (!c || c.is_active === false) return false;
        const mappedSecId = getStorefrontCategorySectionId(c);
        if (mappedSecId) return mappedSecId === secId;
        if (Array.isArray(c.home_section_ids) && c.home_section_ids.map(String).includes(secId)) return true;
        if (Array.isArray(sec.category_ids) && sec.category_ids.map(String).includes(String(c.id))) return true;
        if (sec.category_id && String(c.id) === String(sec.category_id)) return true;
        return false;
    }));
    if (linked.length) return linked;
    if (isCatSec) {
        return sortEntitiesByOrder(
            (storeData.categories || []).filter(c => c && c.is_active !== false && !(typeof getCategoryParentId === 'function' ? getCategoryParentId(c) : c.parent_id))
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
        renderBrandsCollection(box, bList, 'grid', 15);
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
        renderCategoriesCollection(box, lCats, 'grid', 15);
        secEl.appendChild(box);
    }
}

function buildSubSectionsHorizontalStrip(parentSec, onSelectSubSec, selectedSubSecId = '') {
    const subs = getSubSectionsForParent(parentSec);
    if (!subs.length) return null;

    const strip = document.createElement('div');
    strip.className = 'ofra-sub-sections-bar';

    const allBtn = document.createElement('button');
    allBtn.type = 'button';
    const isAllSelected = !selectedSubSecId;
    allBtn.className = `ofra-sub-section-chip${isAllSelected ? ' active' : ''}`;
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
        btn.className = `ofra-sub-section-chip${isSelected ? ' active' : ''}`;
        if ((sub.title_color || sub.text_color) && !isSelected) {
            const c = sub.title_color || sub.text_color;
            if (storeSync.isSafeHexColor(c)) btn.style.color = c;
        }
        if (sub.font_family) {
            btn.style.fontFamily = `'${sub.font_family}', sans-serif`;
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
    wrap.dataset.position = String(b.position || b.placement || 'hero').toLowerCase();
    if (b.bg_color && storeSync.isSafeHexColor(b.bg_color)) {
        wrap.style.backgroundColor = b.bg_color;
    }

    const slides = [];
    const mobileView = window.matchMedia && window.matchMedia('(max-width: 700px)').matches;
    const preferredImg = mobileView
        ? (b.mobile_image_url || b.desktop_image_url || b.image_url)
        : (b.desktop_image_url || b.mobile_image_url || b.image_url);
    const mainImg = storeSync.safeUrl(preferredImg || '');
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

    const videoUrl = b.media_type === 'video' ? storeSync.safeUrl(b.video_url || '') : '';
    if (videoUrl) {
        const video = document.createElement('video');
        video.src = videoUrl;
        video.controls = true;
        video.playsInline = true;
        video.preload = 'metadata';
        video.addEventListener('click', event => event.stopPropagation());
        wrap.appendChild(video);
    } else if (slides.length) {
        const img = document.createElement('img');
        img.src = slides[0];
        img.alt = b.title_ar || b.title_en || 'Banner';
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
    const hasTarget = Boolean(b.target_type || b.target_value || b.link_url);

    if (titleText || subText || (ctaText && b.show_cta !== false) || (videoUrl && hasTarget)) {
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
        if ((ctaText && b.show_cta !== false) || (videoUrl && hasTarget)) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'banner-cta-btn';
            if (b.cta_bg_color && storeSync.isSafeHexColor(b.cta_bg_color)) btn.style.backgroundColor = b.cta_bg_color;
            if (b.cta_text_color && storeSync.isSafeHexColor(b.cta_text_color)) btn.style.color = b.cta_text_color;
            if (b.font_family) btn.style.fontFamily = `'${b.font_family}', sans-serif`;
            btn.textContent = ctaText || (currentLang === 'en' ? 'View details' : 'عرض التفاصيل');
            btn.onclick = e => {
                e.stopPropagation();
                handleBannerClick(b);
            };
            overlay.appendChild(btn);
        }
        wrap.appendChild(overlay);
    }

    if (!videoUrl) wrap.onclick = () => handleBannerClick(b);
    return wrap;
}

function showBannerPopup(banner) {
    if (!banner || !document.body) return;
    if (!window.__ofraShownBannerPopups) window.__ofraShownBannerPopups = new Set();
    const shown = window.__ofraShownBannerPopups;
    const key = String(banner.id || banner.video_url || banner.desktop_image_url || banner.title_ar || '');
    if (!key || shown.has(key)) return;
    shown.add(key);

    window.setTimeout(() => {
        const backdrop = document.createElement('div');
        backdrop.setAttribute('role', 'presentation');
        backdrop.style.cssText = 'position:fixed;inset:0;z-index:10000;display:grid;place-items:center;padding:16px;background:rgba(0,0,0,.65)';
        const dialog = document.createElement('div');
        dialog.setAttribute('role', 'dialog');
        dialog.setAttribute('aria-modal', 'true');
        dialog.setAttribute('aria-label', banner.title_ar || banner.title_en || 'Store promotion');
        dialog.style.cssText = 'position:relative;width:min(760px,100%);max-height:90vh;overflow:auto;background:#fff;border-radius:14px;padding:12px';
        const close = document.createElement('button');
        close.type = 'button';
        close.textContent = '×';
        close.setAttribute('aria-label', currentLang === 'en' ? 'Close' : 'إغلاق');
        close.style.cssText = 'position:absolute;top:8px;inset-inline-end:8px;z-index:1;width:36px;height:36px;border:0;border-radius:50%;background:#fff;font-size:26px;cursor:pointer';
        const bannerElement = renderBannerElement(banner);
        dialog.append(close, bannerElement);
        backdrop.appendChild(dialog);

        const previousOverflow = document.body.style.overflow;
        const dismiss = () => {
            backdrop.remove();
            document.body.style.overflow = previousOverflow;
            document.removeEventListener('keydown', onKeyDown);
        };
        const onKeyDown = event => {
            if (event.key === 'Escape') dismiss();
        };
        close.addEventListener('click', dismiss);
        backdrop.addEventListener('click', event => {
            if (event.target === backdrop) dismiss();
        });
        const originalClick = bannerElement.onclick;
        if (originalClick) {
            bannerElement.onclick = event => {
                originalClick.call(bannerElement, event);
                dismiss();
            };
        }
        bannerElement.querySelector('.banner-cta-btn')?.addEventListener('click', dismiss);
        document.addEventListener('keydown', onKeyDown);
        document.body.style.overflow = 'hidden';
        document.body.appendChild(backdrop);
        close.focus();
    }, 500);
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

function isQuickCartImageSource(val) {
    const str = String(val || '').trim();
    if (!str) return false;
    return (
        /^https?:\/\//i.test(str) ||
        str.startsWith('/') ||
        str.startsWith('./') ||
        str.startsWith('../') ||
        str.startsWith('data:image/') ||
        /\.(png|jpe?g|webp|gif|svg)(\?.*)?$/i.test(str)
    );
}

function getQuickCartIconValue() {
    const inputEl = document.getElementById('s_quick_cart_icon');
    const liveInputVal = inputEl ? String(inputEl.value || '').trim() : '';

    const s = (typeof storeSync !== 'undefined' && storeSync?.currentSettings)
        ? storeSync.currentSettings
        : (window.state?.settings || window.storeSettings || (typeof storeData !== 'undefined' ? storeData?.settings : {}) || {});

    const customIcon = (
        liveInputVal ||
        s?.quick_cart_icon ||
        s?.cart_quick_icon ||
        s?.quick_cart_emoji ||
        window.OFRA_QUICK_CART_ICON ||
        document.body?.dataset?.quickCartIcon ||
        ''
    ).toString().trim();

    return customIcon || '🛒';
}

function applyQuickCartIconToButton(btnEl) {
    if (!btnEl) return;
    const rawIcon = getQuickCartIconValue();
    btnEl.innerHTML = '';

    if (isQuickCartImageSource(rawIcon)) {
        const safeSrc = (typeof storeSync !== 'undefined' && typeof storeSync.safeUrl === 'function')
            ? storeSync.safeUrl(rawIcon)
            : rawIcon;
        const img = document.createElement('img');
        img.src = safeSrc;
        img.alt = (typeof currentLang !== 'undefined' && currentLang === 'en') ? 'Add to cart' : 'إضافة إلى السلة';
        img.style.cssText = 'width:18px;height:18px;object-fit:contain;display:block;pointer-events:none;';
        btnEl.appendChild(img);
    } else {
        btnEl.textContent = rawIcon || '🛒';
    }
}

function ensureQuickCartCardStyle() {
    if (document.getElementById('ofra-quick-cart-card-style')) return;
    const st = document.createElement('style');
    st.id = 'ofra-quick-cart-card-style';
    st.textContent = `
        .product-card {
            position: relative;
        }
        .ofra-card-quick-cart-btn {
            position: absolute;
            bottom: 10px;
            left: 10px;
            width: 34px;
            height: 34px;
            border-radius: 50%;
            border: 1px solid var(--ctrl-add_cart-bg, var(--primary-color, #C6A15B));
            background-color: var(--ctrl-quick_cart-bg, var(--ctrl-add_cart-bg, var(--primary-color, #C6A15B))) !important;
            color: var(--ctrl-quick_cart-text, var(--ctrl-add_cart-text, #0d0d0d)) !important;
            font-family: var(--ctrl-add_cart-font, inherit) !important;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            font-size: 15px;
            line-height: 1;
            cursor: pointer;
            opacity: 0;
            pointer-events: none;
            transition: opacity 0.18s ease, transform 0.18s ease;
            z-index: 3;
            box-shadow: 0 3px 10px rgba(0, 0, 0, 0.18);
        }
        @media (hover: hover) {
            .product-card:hover .ofra-card-quick-cart-btn,
            .product-card:focus-within .ofra-card-quick-cart-btn {
                opacity: 1;
                pointer-events: auto;
            }
        }
        .product-card.is-touch-active .ofra-card-quick-cart-btn {
            opacity: 1;
            pointer-events: auto;
        }
        .ofra-card-quick-cart-btn:active {
            transform: scale(0.94);
        }
    `;
    document.head.appendChild(st);
}

function renderProductCard(p) {
    ensureQuickCartCardStyle();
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

    card.addEventListener('touchstart', () => {
        document.querySelectorAll('.product-card.is-touch-active').forEach(el => {
            if (el !== card) el.classList.remove('is-touch-active');
        });
        card.classList.add('is-touch-active');
    }, { passive: true });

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

    const quickCartBtn = document.createElement('button');
    quickCartBtn.type = 'button';
    quickCartBtn.className = 'ofra-card-quick-cart-btn add-cart-btn';
    quickCartBtn.title = currentLang === 'en' ? 'Add to cart' : 'إضافة إلى السلة';
    quickCartBtn.setAttribute('aria-label', currentLang === 'en' ? 'Add to cart' : 'إضافة إلى السلة');
    applyQuickCartIconToButton(quickCartBtn);
    quickCartBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (typeof storeCheckout !== 'undefined' && typeof storeCheckout.addToCart === 'function') {
            const firstVar = Array.isArray(p.variants) && p.variants.length ? p.variants[0] : null;
            storeCheckout.addToCart(p, firstVar, 1);
            if (typeof updateCartBadge === 'function') updateCartBadge();
            if (typeof showToast === 'function') {
                showToast('تمت إضافة المنتج إلى السلة');
            } else {
                alert('تمت إضافة المنتج إلى السلة');
            }
        }
    });
    card.appendChild(quickCartBtn);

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
    const logoBgColor = br.logo_bg_color || br.bg_color;
    const logoStyle = [`object-fit:${br.logo_fit === 'cover' ? 'cover' : 'contain'}`];
    if (logoBgColor && storeSync.isSafeHexColor(logoBgColor)) logoStyle.push(`background-color:${logoBgColor}`);
    if (br.title_color && storeSync.isSafeHexColor(br.title_color)) labelElStyle.push(`color:${br.title_color}`);
    else if (br.text_color && storeSync.isSafeHexColor(br.text_color)) labelElStyle.push(`color:${br.text_color}`);
    if (br.font_family) labelElStyle.push(`font-family:'${br.font_family}', sans-serif`);
    item.innerHTML = `
        ${safeLogo
            ? `<img src="${safeLogo}" alt="${storeSync.escapeHtml(label)}" loading="lazy" style="${logoStyle.join(';')}" />`
            : '<div class="brand-fallback-badge">★</div>'}
        <span${labelElStyle.length ? ` style="${labelElStyle.join(';')}"` : ''}>${storeSync.escapeHtml(label)}</span>
    `;
    return item;
}

function renderItemsWithDisplayMode(parentEl, items, renderItemFn, displayMode = 'grid', marqueeSpeed = 15, kind = 'products') {
    if (!Array.isArray(items) || !items.length) return;
    const modeStr = String(displayMode || 'grid').trim().toLowerCase();
    const durationSec = normalizeMarqueeSpeedValue(marqueeSpeed, 15);

    const isMarquee =
        modeStr === 'marquee' ||
        modeStr === 'marquee_ltr' ||
        modeStr === 'marquee_rtl' ||
        modeStr.includes('marquee') ||
        modeStr.includes('auto') ||
        modeStr.includes('تمرير');

    const isHorizontal =
        !isMarquee &&
        (modeStr === 'horizontal' ||
            modeStr === 'horizontal_scroll' ||
            modeStr.includes('horizontal') ||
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
        loopItems.forEach((it, idx) => {
            const elCard = renderItemFn(it);
            elCard.style.cursor = 'pointer';
            elCard.dataset.marqueeIndex = String(idx);
            track.appendChild(elCard);
        });

        track.addEventListener('click', (e) => {
            const cardEl = e.target.closest('[data-marquee-index]');
            if (!cardEl) return;
            const idx = Number(cardEl.dataset.marqueeIndex);
            const targetItem = loopItems[idx];
            if (!targetItem) return;

            wrap.dataset.dragging = '0';
            cardEl.dataset.dragging = '0';

            if (kind === 'products') {
                const fn = typeof openProductModal === 'function' ? openProductModal : window.openProductModal;
                if (typeof fn === 'function') fn(targetItem);
            } else if (kind === 'categories') {
                const fn = typeof handleCategorySelection === 'function' ? handleCategorySelection : window.handleCategorySelection;
                if (typeof fn === 'function') fn(targetItem);
            } else if (kind === 'brands') {
                const fn = typeof openBrandView === 'function' ? openBrandView : window.openBrandView;
                if (typeof fn === 'function') fn(targetItem);
            }
        });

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

function renderCategoriesCollection(container, catsList, displayMode = 'grid', marqueeSpeed = 15) {
    renderItemsWithDisplayMode(container, sortEntitiesByOrder(catsList), renderCategorySquareCard, displayMode, marqueeSpeed, 'categories');
}

function renderBrandsCollection(container, brandsList, displayMode = 'grid', marqueeSpeed = 15) {
    renderItemsWithDisplayMode(container, sortEntitiesByOrder(brandsList), renderBrandCircleCard, displayMode, marqueeSpeed, 'brands');
}

function renderBrandsStrip(container, brandsList, displayMode = 'grid', marqueeSpeed = 15) {
    renderBrandsCollection(container, brandsList, displayMode, marqueeSpeed);
}

function getProductsForSection(sec, catalog) {
    if (!sec) return [];
    const activeCatalog = (catalog || []).filter(p => p && p.is_active !== false);
    const secId = String(sec.id);
    const rule = String(sec.filter_rule || '').trim().toLowerCase();
    const fVal = String(sec.filter_value || '').trim();
    const tagSlug = String(sec.tag_slug || (rule === 'by_tag' ? fVal : '') || '').trim().toLowerCase();

    if (tagSlug) {
        const taggedProducts = activeCatalog.filter(p => {
            const pTags = getProductTagStrings(p);
            return pTags.some(t => t === tagSlug || t.includes(tagSlug));
        });
        if (taggedProducts.length || rule === 'by_tag') {
            return taggedProducts;
        }
    }

    if (rule === 'by_category' && fVal) {
        const descIds = new Set(getDescendantCategoryIds(fVal));
        return activeCatalog.filter(p => descIds.has(String(p.category_id || '')));
    }

    if (rule === 'by_brand' && fVal) {
        return activeCatalog.filter(p => String(p.brand_id || '') === fVal);
    }

    if (rule === 'by_branch' && fVal) {
        const subSec = (storeData.sections || []).find(s => String(s.id) === fVal);
        if (subSec && String(subSec.id) !== secId) {
            return getProductsForSection(subSec, activeCatalog);
        }
        return activeCatalog.filter(p =>
            Array.isArray(p.home_section_ids) && p.home_section_ids.map(String).includes(fVal)
        );
    }

    if (rule === 'featured') {
        return activeCatalog.filter(p => Boolean(p.is_featured));
    }

    if (rule === 'newest') {
        const flaggedNew = activeCatalog.filter(p => Boolean(p.is_new));
        const baseList = flaggedNew.length ? flaggedNew : activeCatalog;
        return [...baseList].sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
    }

    if (rule === 'best_seller' || rule === 'bestsellers') {
        const badged = activeCatalog.filter(p =>
            Boolean(p.is_best_seller) || /أكثر|مبيع|best/i.test(String(p.badge_text || '')) || Number(p.sales_count || 0) > 0
        );
        if (badged.length) {
            return [...badged].sort((a, b) => Number(b.sales_count || 0) - Number(a.sales_count || 0));
        }
        return activeCatalog;
    }

    if (rule === 'most_viewed') {
        const viewed = [...activeCatalog].sort((a, b) => Number(b.views_count || b.view_count || 0) - Number(a.views_count || a.view_count || 0));
        return viewed;
    }

    const linked = activeCatalog.filter(p =>
        Array.isArray(p.home_section_ids) && p.home_section_ids.map(String).includes(secId)
    );
    if (linked.length) return linked;

    return (sec.section_type === 'products' || sec.section_type === 'sub_sections') ? activeCatalog : [];
}

function applySectionTitleTypography(titleEl, sec) {
    if (!titleEl || !sec) return;
    const tColor = sec.title_color || sec.text_color;
    if (tColor && storeSync.isSafeHexColor(tColor)) {
        titleEl.style.setProperty('color', tColor, 'important');
    } else {
        titleEl.style.removeProperty('color');
    }
    const cleanFont = sec.font_family ? String(sec.font_family).trim() : '';
    if (cleanFont && cleanFont !== 'inherit') {
        titleEl.style.setProperty('font-family', `'${cleanFont}', sans-serif`, 'important');
    } else {
        titleEl.style.removeProperty('font-family');
    }
}

async function renderAllStorefront(opts = {}) {
    if (opts && opts.reload && typeof storeSync !== 'undefined' && typeof storeSync.refreshStoreData === 'function') {
        try { await storeSync.refreshStoreData(); } catch (_) { }
    }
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
                const activeSec = activeFilter.subSectionObj || activeFilter.sectionObj;
                if (activeSec) applySectionTitleTypography(headTitle, activeSec);
            }

            let filteredList = [];
            if (activeFilter.mode === 'category' && activeFilter.categoryId) {
                const gEl = allSecEl.querySelector('#allProductsGrid') || allSecEl.querySelector('#mainProductsGrid');
                if (gEl) allSecEl.insertBefore(buildCategoryChainBars(activeFilter.categoryId), gEl);
                const catIds = new Set(getDescendantCategoryIds(activeFilter.categoryId));
                const rawProds = await storeSync.fetchProducts({ page: 1, limit: 300, search: activeFilter.search });
                const categoryRows = (storeData.categories || []).filter(cat => catIds.has(String(cat.id)));
                const filterTags = new Set(categoryRows
                    .flatMap(cat => String(cat.filter_tag || '').split(/[,،]+/))
                    .map(tag => tag.trim().toLowerCase())
                    .filter(Boolean));
                filteredList = rawProds.filter(p =>
                    catIds.has(String(p.category_id || '')) ||
                    getProductTagStrings(p).some(tag => filterTags.has(tag))
                );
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

                const rawProds = await storeSync.fetchProducts({ page: 1, limit: 500 });
                filteredList = getProductsForSection(targetSec, rawProds);
            } else {
                filteredList = await storeSync.fetchProducts({
                    page: 1,
                    limit: 300,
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
    const catalog = await storeSync.fetchProducts({ page: 1, limit: 300 });
    window.latestCatalog = catalog;

    if (heroBox) {
        heroBox.innerHTML = '';
        const unlinkedBanners = sortEntitiesByOrder((storeData.banners || []).filter(b => {
            if (!b || b.is_active === false || b.section_id || b.home_section_id) return false;
            const position = String(b.position || b.placement || 'hero').toLowerCase();
            return !['mid', 'bottom', 'popup'].includes(position);
        }));
        unlinkedBanners.forEach(b => heroBox.appendChild(renderBannerElement(b)));
    }

    const activeBanners = sortEntitiesByOrder((storeData.banners || []).filter(b => b && b.is_active !== false));
    const positionOf = banner => String(banner.position || banner.placement || 'hero').toLowerCase();
    const sectionIdOf = banner => String(banner.section_id || banner.home_section_id || '');
    const sectionBanners = activeBanners.filter(b => sectionIdOf(b) && positionOf(b) !== 'popup');
    const middleBanners = activeBanners.filter(b => !sectionIdOf(b) && positionOf(b) === 'mid');
    const bottomBanners = activeBanners.filter(b => !sectionIdOf(b) && positionOf(b) === 'bottom');
    const popupBanner = activeBanners.find(b => positionOf(b) === 'popup');
    if (popupBanner) showBannerPopup(popupBanner);

    if (!secBox) {
        [...middleBanners, ...bottomBanners].forEach(b => heroBox?.appendChild(renderBannerElement(b)));
        renderFooter();
        return;
    }

    secBox.innerHTML = '';
    const allActiveBrands = sortEntitiesByOrder((storeData.brands || []).filter(b => b && b.is_active !== false));
    const topSections = sortEntitiesByOrder(
        (storeData.sections || []).filter(s => s && s.is_active !== false && !getSectionParentId(s))
    );
    const hasExplicitBrandSection = topSections.some(s => String(s.section_type || '').toLowerCase() === 'brands');
    if (allActiveBrands.length && !hasExplicitBrandSection) {
        const brandsBlock = document.createElement('section');
        brandsBlock.className = 'section-block';
        brandsBlock.dataset.sectionId = 'brands-strip';
        const bHead = document.createElement('div');
        bHead.className = 'section-head';
        const bTitle = document.createElement('h2');
        bTitle.className = 'section-title';
        bTitle.textContent = currentLang === 'en' ? 'Brands' : 'البراندات';
        bHead.appendChild(bTitle);
        brandsBlock.appendChild(bHead);
        renderBrandsCollection(brandsBlock, allActiveBrands, 'horizontal', 15);
        secBox.appendChild(brandsBlock);
    }

    let renderedFirstSection = false;
    for (const sec of topSections) {
        const secEl = document.createElement('section');
        secEl.className = 'section-block';
        secEl.dataset.sectionId = String(sec.id);

        const layout = getStorefrontSectionLayout(sec);
        secEl.dataset.displayMode = layout.display_mode;
        secEl.dataset.marqueeSpeed = String(layout.marquee_speed);

        if (sec.bg_color && storeSync.isSafeHexColor(sec.bg_color)) {
            secEl.style.setProperty('background-color', sec.bg_color, 'important');
        }
        const secTitleColor = sec.title_color || sec.text_color;
        if (secTitleColor && storeSync.isSafeHexColor(secTitleColor)) {
            secEl.style.color = secTitleColor;
        }
        if (sec.font_family) {
            secEl.style.fontFamily = `'${sec.font_family}', sans-serif`;
        }

        const head = document.createElement('div');
        head.className = 'section-head';
        const titleEl = document.createElement('h2');
        titleEl.className = 'section-title';
        applySectionTitleTypography(titleEl, sec);
        titleEl.textContent = currentLang === 'en' ? (sec.title_en || sec.title_ar || '') : (sec.title_ar || sec.title_en || '');
        head.appendChild(titleEl);

        const viewAllBtn = document.createElement('button');
        viewAllBtn.type = 'button';
        viewAllBtn.className = 'view-all-link-btn';
        viewAllBtn.textContent = currentLang === 'en' ? 'View All' : 'عرض الكل';
        viewAllBtn.onclick = () => openSectionView(sec);
        head.appendChild(viewAllBtn);

        secEl.appendChild(head);

        const subSections = getSubSectionsForParent(sec);
        const secType = String(sec.section_type || 'products').toLowerCase();

        if (subSections.length || secType === 'sub_sections') {
            const subBar = document.createElement('div');
            subBar.className = 'ofra-sub-sections-bar';
            attachDragScroll(subBar);

            const chipAll = document.createElement('button');
            chipAll.type = 'button';
            chipAll.className = 'ofra-sub-section-chip active';
            chipAll.textContent = currentLang === 'en' ? 'All' : 'الكل';

            const renderBodyForTarget = (targetObj) => {
                secEl.querySelector('.section-dynamic-body')?.remove();
                const bodyHolder = document.createElement('div');
                bodyHolder.className = 'section-dynamic-body';

                const targetLayout = getStorefrontSectionLayout(targetObj);
                const limitVal = Math.max(1, Number(targetObj.items_limit || sec.items_limit || 8));

                const bList = getBrandsForSection(targetObj);
                if (bList.length) {
                    renderBrandsCollection(bodyHolder, bList.slice(0, limitVal), targetLayout.display_mode, targetLayout.marquee_speed);
                }

                const cList = getCategoriesForSection(targetObj);
                if (cList.length) {
                    renderCategoriesCollection(bodyHolder, cList.slice(0, limitVal), targetLayout.display_mode, targetLayout.marquee_speed);
                }

                let pList = getProductsForSection(targetObj, catalog);
                if (!pList.length && String(targetObj.id) === String(sec.id) && subSections.length) {
                    const seenIds = new Set();
                    subSections.forEach(sub => {
                        getProductsForSection(sub, catalog).forEach(prod => {
                            if (!seenIds.has(String(prod.id))) {
                                seenIds.add(String(prod.id));
                                pList.push(prod);
                            }
                        });
                    });
                }

                if (pList.length) {
                    renderItemsWithDisplayMode(
                        bodyHolder,
                        pList.slice(0, limitVal),
                        renderProductCard,
                        targetLayout.display_mode,
                        targetLayout.marquee_speed,
                        'products'
                    );
                }
                secEl.appendChild(bodyHolder);
            };

            chipAll.onclick = () => {
                if (subBar.dataset.dragging === '1') return;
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
                    if (subBar.dataset.dragging === '1') return;
                    subBar.querySelectorAll('.ofra-sub-section-chip').forEach(c => c.classList.remove('active'));
                    chip.classList.add('active');
                    renderBodyForTarget(sub);
                };
                subBar.appendChild(chip);
            });

            if (subSections.length) secEl.appendChild(subBar);
            const secBanners = sectionBanners.filter(b => sectionIdOf(b) === String(sec.id));
            secBanners.forEach(b => secEl.appendChild(renderBannerElement(b)));
            renderBodyForTarget(sec);
        } else {
            const limitVal = Math.max(1, Number(sec.items_limit || 8));
            const secBanners = sectionBanners.filter(b => sectionIdOf(b) === String(sec.id));
            secBanners.forEach(b => secEl.appendChild(renderBannerElement(b)));

            if (secType === 'brands') {
                const secBrands = getBrandsForSection(sec);
                if (secBrands.length) {
                    renderBrandsCollection(secEl, secBrands.slice(0, limitVal), layout.display_mode, layout.marquee_speed);
                }
            } else if (secType === 'categories') {
                const linkedCats = getCategoriesForSection(sec);
                if (linkedCats.length) {
                    renderCategoriesCollection(secEl, linkedCats.slice(0, limitVal), layout.display_mode, layout.marquee_speed);
                }
            } else {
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
                        listForSec.slice(0, limitVal),
                        renderProductCard,
                        layout.display_mode,
                        layout.marquee_speed,
                        'products'
                    );
                }
            }
        }

        secBox.appendChild(secEl);
        if (!renderedFirstSection) {
            middleBanners.forEach(b => secBox.appendChild(renderBannerElement(b)));
            renderedFirstSection = true;
        }
    }
    if (!renderedFirstSection) middleBanners.forEach(b => secBox.appendChild(renderBannerElement(b)));
    bottomBanners.forEach(b => secBox.appendChild(renderBannerElement(b)));

    if (window.OfraCustomizationPatch && typeof window.OfraCustomizationPatch.applyStorefrontTypographyToTitles === 'function') {
        window.OfraCustomizationPatch.applyStorefrontTypographyToTitles();
    }
    if (window.OfraCustomizationPatch && typeof window.OfraCustomizationPatch.applyHeaderStateToDom === 'function') {
        window.OfraCustomizationPatch.applyHeaderStateToDom(null);
    }
    renderFooter();
}