let categoryNavHistory = [];

function getStorefrontSectionLayout(sec) {
    const fallback = { display_mode: 'grid', marquee_speed: 28 };
    if (!sec) return fallback;
    try {
        const raw = localStorage.getItem('ofra_section_display_prefs_v1');
        const map = raw ? JSON.parse(raw) : {};
        const pref = sec.id && map && map[String(sec.id)] ? map[String(sec.id)] : null;
        return {
            display_mode: sec.display_mode || (pref && pref.display_mode) || 'grid',
            marquee_speed: Math.max(5, Number(sec.marquee_speed || (pref && pref.marquee_speed) || 28)),
        };
    } catch (_) {
        return fallback;
    }
}

function getStorefrontCategorySectionId(cat) {
    if (!cat) return '';
    try {
        const raw = localStorage.getItem('ofra_category_section_prefs_v1');
        const map = raw ? JSON.parse(raw) : {};
        if (cat.id && map && Object.prototype.hasOwnProperty.call(map, String(cat.id))) {
            return String(map[String(cat.id)] || '');
        }
    } catch (_) { }
    return cat.home_section_id ? String(cat.home_section_id) : '';
}

function getDescendantCategoryIds(rootCatId) {
    const result = [];
    const queue = [String(rootCatId)];
    const visited = new Set(queue);
    while (queue.length) {
        const curId = queue.shift();
        result.push(curId);
        (storeData.categories || []).forEach(c => {
            const pid = String(getCategoryParentId(c) ?? '');
            if (pid === curId && !visited.has(String(c.id))) {
                visited.add(String(c.id));
                queue.push(String(c.id));
            }
        });
    }
    return result;
}

function attachDragScroll(el) {
    if (!el) return;
    let dragging = false;
    let startX = 0;
    let startScrollLeft = 0;
    el.onmousedown = (e) => {
        if (e.button !== 0) return;
        dragging = true;
        startX = e.pageX - el.offsetLeft;
        startScrollLeft = el.scrollLeft;
    };
    el.onmouseleave = () => { dragging = false; };
    el.onmouseup = () => { dragging = false; };
    el.onmousemove = (e) => {
        if (!dragging) return;
        e.preventDefault();
        el.scrollLeft = startScrollLeft - (e.pageX - el.offsetLeft - startX) * 1.3;
    };
}

function buildCategoryChainBars(catId) {
    const wrap = document.createElement('div');
    wrap.id = 'categoryHierarchyBars';
    wrap.style.cssText = 'display:flex;flex-direction:column;gap:8px;margin-bottom:14px;';
    const subs = getSubcategoriesOf(catId);
    if (subs.length) {
        const bar = document.createElement('div');
        bar.style.cssText = 'display:flex;gap:8px;overflow-x:auto;padding:6px 2px;cursor:grab;-webkit-overflow-scrolling:touch;';
        attachDragScroll(bar);
        subs.forEach(sub => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'btn btn-outline';
            btn.style.cssText = 'white-space:nowrap;flex:0 0 auto;border-radius:999px;padding:7px 14px;font-weight:700;';
            btn.textContent = sub.name_ar || sub.name_en || 'فئة فرعية';
            btn.onclick = () => openCategoryView(sub);
            bar.appendChild(btn);
        });
        wrap.appendChild(bar);
    }
    return wrap;
}

function buildSectionRelatedBlocks(sec, secEl) {
    if (!sec || !secEl) return;
    const secBrands = (storeData.brands || []).filter(br =>
        Array.isArray(br.home_section_ids) && br.home_section_ids.map(String).includes(String(sec.id))
    );
    const isBrandSec = /برند|مارك|brand/i.test([sec.section_type, sec.title_ar, sec.title_en].filter(Boolean).join(' '));
    const bList = secBrands.length ? secBrands : (isBrandSec ? (storeData.brands || []) : []);
    if (bList.length) {
        const box = document.createElement('div');
        box.style.cssText = 'margin-bottom:14px;';
        const t = document.createElement('div');
        t.style.cssText = 'font-weight:800;font-size:14px;margin-bottom:8px;';
        t.textContent = 'البراندات المرتبطة';
        box.appendChild(t);
        renderBrandsStrip(box, bList);
        secEl.appendChild(box);
    }

    const isCatSec = /فئ|cat/i.test([sec.section_type, sec.title_ar, sec.title_en].filter(Boolean).join(' '));
    const lCats = (storeData.categories || []).filter(c => {
        const m = getStorefrontCategorySectionId(c);
        if (m) return m === String(sec.id);
        return isCatSec && !getCategoryParentId(c);
    });
    if (lCats.length) {
        const box = document.createElement('div');
        box.style.cssText = 'margin-bottom:14px;';
        const t = document.createElement('div');
        t.style.cssText = 'font-weight:800;font-size:14px;margin-bottom:8px;';
        t.textContent = 'الفئات المرتبطة';
        box.appendChild(t);
        const g = document.createElement('div');
        g.className = 'cats-square-grid';
        lCats.forEach(c => g.appendChild(renderCategorySquareCard(c)));
        box.appendChild(g);
        secEl.appendChild(box);
    }
}

function handleBannerClick(b) {
    if (!b) return;
    const tType = String(b.target_type || b.cta_type || b.action_type || '').toLowerCase().trim();
    const tVal = String(b.target_value || b.cta_url || b.cta_target || b.link_url || '').trim();

    if (tType === 'url' || tType === 'link' || (!tType && tVal && /^https?:\/\//i.test(tVal))) {
        const safe = storeSync.safeUrl(tVal);
        if (safe) window.open(safe, '_blank', 'noopener');
    } else if (tType === 'category') {
        openCategoryView({ id: tVal, name_ar: b.title_ar || 'فئة' });
    } else if (tType === 'brand') {
        openBrandView({ id: tVal, name_ar: b.title_ar || 'براند' });
    } else if (tType === 'section') {
        const sec = (storeData.sections || []).find(s => String(s.id) === String(tVal));
        if (sec) openSectionView(sec);
    } else if (tVal) {
        activeFilter = {
            mode: 'search',
            search: tVal,
            categoryId: '',
            brandId: '',
            sectionObj: null,
            label: b.title_ar || tVal,
        };
        renderAllStorefront();
    }
}

function renderBannerElement(b) {
    const wrap = document.createElement('div');
    wrap.className = 'banner-box';

    const mediaType = String(b.media_type || b.type || '').toLowerCase();
    const vidUrl = storeSync.safeUrl(b.video_url || b.media_url || '');

    if ((mediaType === 'video' || (!mediaType && vidUrl && /\.(mp4|webm|ogg)(\?|$)/i.test(vidUrl))) && vidUrl) {
        const vid = document.createElement('video');
        vid.src = vidUrl;
        vid.controls = true;
        vid.autoplay = true;
        vid.muted = true;
        vid.loop = true;
        vid.playsInline = true;
        vid.onclick = () => handleBannerClick(b);
        wrap.appendChild(vid);
    } else {
        const imgs = [];
        if (Array.isArray(b.images)) b.images.forEach(u => { if (u && !imgs.includes(u)) imgs.push(u); });
        if (Array.isArray(b.gallery_images)) b.gallery_images.forEach(u => { if (u && !imgs.includes(u)) imgs.push(u); });
        if (b.desktop_image_url && !imgs.includes(b.desktop_image_url)) imgs.push(b.desktop_image_url);
        if (b.image_url && !imgs.includes(b.image_url)) imgs.push(b.image_url);
        if (!imgs.length && b.mobile_image_url) imgs.push(b.mobile_image_url);

        const imgEl = document.createElement('img');
        imgEl.alt = b.title_ar || b.title_en || 'بانر';
        imgEl.onclick = () => handleBannerClick(b);

        const drawImg = (idx) => {
            const safe = storeSync.safeUrl(imgs[idx] || '');
            if (safe) imgEl.src = safe;
        };
        drawImg(0);
        wrap.appendChild(imgEl);

        if (imgs.length > 1) {
            let idx = 0;
            const dotsBox = document.createElement('div');
            dotsBox.className = 'banner-dots';
            const dots = imgs.map((_, i) => {
                const dot = document.createElement('button');
                dot.type = 'button';
                dot.className = `banner-dot${i === 0 ? ' active' : ''}`;
                dot.setAttribute('aria-label', `صورة ${i + 1}`);
                dot.onclick = (ev) => {
                    ev.stopPropagation();
                    idx = i;
                    drawImg(idx);
                    dots.forEach((d, di) => d.classList.toggle('active', di === idx));
                };
                dotsBox.appendChild(dot);
                return dot;
            });
            wrap.appendChild(dotsBox);

            const ms = Math.max(1, Number(b.slide_interval_sec || b.interval_sec || 5)) * 1000;
            const timer = setInterval(() => {
                idx = (idx + 1) % imgs.length;
                drawImg(idx);
                dots.forEach((d, di) => d.classList.toggle('active', di === idx));
            }, ms);
            storeSync.bannerTimers.push(timer);
        }
    }

    const titleText = (currentLang === 'en' && b.title_en) ? b.title_en : (b.title_ar || b.title || '');
    const showCta = b.show_cta !== false && b.show_cta !== 'false';
    const ctaText = showCta
        ? ((currentLang === 'en' && b.cta_text_en) ? b.cta_text_en : (b.cta_text_ar || b.cta_text || (titleText ? 'تسوق الآن' : '')))
        : '';

    if (titleText || ctaText) {
        const posRaw = String(b.text_position || b.cta_position || b.overlay_position || 'bottom').toLowerCase();
        let posClass = 'pos-bottom';
        if (posRaw.includes('top') || posRaw.includes('أعلى')) posClass = 'pos-top';
        else if (posRaw.includes('center') || posRaw.includes('منتصف') || posRaw.includes('وسط')) posClass = 'pos-center';

        const overlay = document.createElement('div');
        overlay.className = `banner-overlay ${posClass}`;

        if (titleText) {
            const h = document.createElement('div');
            h.className = 'banner-title-text';
            h.textContent = titleText;
            if (b.title_color || b.text_color) h.style.color = b.title_color || b.text_color;
            if (b.title_font_size || b.font_size) {
                const sz = String(b.title_font_size || b.font_size);
                h.style.fontSize = /^\d+$/.test(sz) ? `${sz}px` : sz;
            } else {
                h.style.fontSize = '20px';
            }
            if (b.title_font_family || b.font_family) {
                h.style.fontFamily = `'${b.title_font_family || b.font_family}', var(--font-ar)`;
            }
            overlay.appendChild(h);
        }

        if (ctaText) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'banner-cta-btn';
            btn.textContent = ctaText;
            if (b.cta_bg_color) btn.style.background = b.cta_bg_color;
            if (b.cta_text_color) btn.style.color = b.cta_text_color;
            btn.onclick = (ev) => {
                ev.stopPropagation();
                handleBannerClick(b);
            };
            overlay.appendChild(btn);
        }

        wrap.appendChild(overlay);
    }

    return wrap;
}

function renderProductCard(p) {
    const card = document.createElement('div');
    card.className = 'prod-card';
    card.dataset.productId = String(p.id || '');
    const tagsList = Array.isArray(p.tags) ? p.tags.join(',') : String(p.tags || p.badge_text || '');
    card.dataset.tags = tagsList;
    card.onclick = () => openProductModal(p);

    const imgSrc = (Array.isArray(p.gallery_images) && p.gallery_images[0]) || p.main_image_url || '';
    const safeImg = storeSync.safeUrl(imgSrc);
    const effPrice = p.sale_price != null && Number(p.sale_price) > 0 ? Number(p.sale_price) : Number(p.base_price || 0);
    const hasDisc = p.sale_price != null && Number(p.sale_price) > 0 && Number(p.sale_price) < Number(p.base_price || 0);

    const titleStyle = [
        p.text_color ? `color:${storeSync.escapeHtml(p.text_color)};` : '',
        p.font_family ? `font-family:'${storeSync.escapeHtml(p.font_family)}',var(--font-ar);` : ''
    ].join('');

    card.innerHTML = `
        <div class="prod-card-img-wrap">
            ${safeImg ? `<img src="${safeImg}" alt="${storeSync.escapeHtml(p.name_ar || '')}" loading="lazy" />` : ''}
            ${p.badge_text ? `<span class="prod-badge">${storeSync.escapeHtml(p.badge_text)}</span>` : (hasDisc ? `<span class="prod-badge">عرض</span>` : '')}
        </div>
        <div class="prod-card-body">
            <div class="prod-card-title" style="${titleStyle}">${storeSync.escapeHtml(p.name_ar || p.name_en || '')}</div>
            <div class="prod-price">${formatPrice(effPrice)}</div>
            ${hasDisc ? `<div class="prod-old-price">${formatPrice(p.base_price)}</div>` : ''}
        </div>
    `;
    return card;
}

function renderCategorySquareCard(cat) {
    const card = document.createElement('div');
    card.className = 'cat-square-card';
    card.onclick = () => openCategoryView(cat);
    const imgRaw = cat.icon_url || cat.banner_url || cat.image_url || '';
    const safeImg = storeSync.safeUrl(imgRaw);
    card.innerHTML = `
        ${safeImg ? `<img src="${safeImg}" alt="${storeSync.escapeHtml(cat.name_ar || '')}" loading="lazy" />` : '<div style="width:100%;aspect-ratio:1/1;border-radius:10px;background:var(--surface-color);display:flex;align-items:center;justify-content:center;font-weight:800">فئة</div>'}
        <span>${storeSync.escapeHtml(cat.name_ar || cat.name_en || '')}</span>
    `;
    return card;
}

function renderBrandsStrip(container, brandsList) {
    if (!brandsList.length) return;
    const strip = document.createElement('div');
    strip.className = 'brands-strip';
    brandsList.forEach(br => {
        const item = document.createElement('div');
        item.className = 'brand-circle';
        item.onclick = () => openBrandView(br);
        const safeLogo = storeSync.safeUrl(br.logo_url);
        item.innerHTML = `
            ${safeLogo ? `<img src="${safeLogo}" alt="${storeSync.escapeHtml(br.name_ar)}" />` : '<div style="width:64px;height:64px;border-radius:50%;border:1.5px solid var(--primary-color);margin:0 auto 6px;display:flex;align-items:center;justify-content:center;font-weight:800">★</div>'}
            <span>${storeSync.escapeHtml(br.name_ar || '')}</span>
        `;
        strip.appendChild(item);
    });
    container.appendChild(strip);
}

function renderItemsWithDisplayMode(parentEl, items, renderItemFn, displayMode = 'grid', marqueeSpeed = 28, isCategoryGroup = false) {
    if (!items.length) return;
    if (displayMode === 'marquee_rtl') {
        const wrap = document.createElement('div');
        wrap.className = 'section-marquee-wrap';
        const track = document.createElement('div');
        track.className = 'section-marquee-track';
        track.style.setProperty('--sec-marquee-duration', `${Math.max(5, Number(marqueeSpeed || 28))}s`);
        const loopItems = items.length > 1 ? [...items, ...items] : items;
        loopItems.forEach(it => track.appendChild(renderItemFn(it)));
        wrap.appendChild(track);
        parentEl.appendChild(wrap);
        return;
    }
    if (displayMode === 'horizontal') {
        const row = document.createElement('div');
        row.className = 'section-horizontal-row';
        items.forEach(it => row.appendChild(renderItemFn(it)));
        parentEl.appendChild(row);
        return;
    }
    const grid = document.createElement('div');
    grid.className = isCategoryGroup ? 'cats-square-grid' : 'products-grid-3';
    items.forEach(it => grid.appendChild(renderItemFn(it)));
    parentEl.appendChild(grid);
}

function getProductsForSection(sec, catalog) {
    const linked = catalog.filter(p =>
        p && Array.isArray(p.home_section_ids) && p.home_section_ids.map(String).includes(String(sec.id))
    );
    if (linked.length) return linked;
    const rule = String(sec.filter_rule || '').toLowerCase();
    if (rule.includes('best_seller')) {
        const badged = catalog.filter(p => /أكثر|best/i.test(String(p.badge_text || '')));
        return badged.length ? badged : catalog;
    }
    if (rule.includes('featured')) {
        return catalog.filter(p => Boolean(p.is_featured));
    }
    return sec.section_type === 'products' ? catalog : [];
}

async function renderAllStorefront() {
    applySettingsToHeader(storeData.settings || {});
    storeSync.bannerTimers.forEach(t => clearInterval(t));
    storeSync.bannerTimers = [];

    const notice = document.getElementById('filterBannerNotice');
    const noticeText = document.getElementById('filterBannerText');
    const heroBox = document.getElementById('heroBannersContainer');
    const secBox = document.getElementById('dynamicSectionsContainer');
    const allSecEl = document.getElementById('allProductsSection');
    const mainGrid = document.getElementById('mainProductsGrid');

    heroBox.innerHTML = '';
    secBox.innerHTML = '';
    mainGrid.innerHTML = '';

    const isFilteredView = activeFilter.mode !== 'home' && Boolean(
        activeFilter.label || activeFilter.search || activeFilter.categoryId || activeFilter.brandId || activeFilter.sectionObj
    );

    if (isFilteredView) {
        if (notice && noticeText) {
            notice.style.display = 'flex';
            noticeText.textContent = activeFilter.label || 'عرض المنتجات';
            const existingBackBtn = notice.querySelector('#catBackBtn');
            if (activeFilter.mode === 'category' && !existingBackBtn) {
                const bb = document.createElement('button');
                bb.id = 'catBackBtn';
                bb.type = 'button';
                bb.className = 'btn btn-outline';
                bb.style.marginInlineEnd = '8px';
                bb.textContent = '← رجوع';
                bb.onclick = () => goBackCategoryView();
                notice.prepend(bb);
            } else if (activeFilter.mode !== 'category' && existingBackBtn) {
                existingBackBtn.remove();
            }
        }

        if (allSecEl) {
            allSecEl.style.display = 'block';
            allSecEl.querySelector('#categoryHierarchyBars')?.remove();
            allSecEl.querySelector('#sectionRelatedContainer')?.remove();
            const headTitle = allSecEl.querySelector('.section-title');
            if (headTitle) headTitle.textContent = activeFilter.label || 'المنتجات';
        }

        let filteredList = [];
        if (activeFilter.mode === 'category' && activeFilter.categoryId) {
            if (allSecEl) {
                const gEl = allSecEl.querySelector('#mainProductsGrid');
                if (gEl) allSecEl.insertBefore(buildCategoryChainBars(activeFilter.categoryId), gEl);
            }
            const catIds = new Set(getDescendantCategoryIds(activeFilter.categoryId));
            const rawProds = await storeSync.fetchProducts({ page: 1, limit: 120 });
            filteredList = rawProds.filter(p => catIds.has(String(p.category_id || '')));
        } else if (activeFilter.mode === 'section' && activeFilter.sectionObj) {
            if (allSecEl) {
                const rw = document.createElement('div');
                rw.id = 'sectionRelatedContainer';
                buildSectionRelatedBlocks(activeFilter.sectionObj, rw);
                const gEl = allSecEl.querySelector('#mainProductsGrid');
                if (gEl) allSecEl.insertBefore(rw, gEl);
            }
            const rawProds = await storeSync.fetchProducts({
                page: 1,
                limit: Math.max(40, Number(activeFilter.sectionObj.items_limit || 24)),
                categoryId: activeFilter.sectionObj.category_id || '',
                brandId: activeFilter.sectionObj.brand_id || '',
                filterRule: activeFilter.sectionObj.filter_rule || '',
            });
            filteredList = getProductsForSection(activeFilter.sectionObj, rawProds);
        } else {
            filteredList = await storeSync.fetchProducts({
                page: 1,
                limit: 80,
                search: activeFilter.search,
                brandId: activeFilter.brandId,
                categoryId: activeFilter.categoryId,
            });
        }

        if (!filteredList.length) {
            mainGrid.innerHTML = '<div style="grid-column:1/-1;padding:18px;color:#666">لا توجد منتجات مرتبطة حالياً.</div>';
        } else {
            filteredList.forEach(p => mainGrid.appendChild(renderProductCard(p)));
        }
        renderFooter();
        return;
    }

    if (notice) notice.style.display = 'none';
    if (allSecEl) allSecEl.style.display = 'none';

    const unlinkedBanners = (storeData.banners || []).filter(b => !b.section_id);
    unlinkedBanners.forEach(b => heroBox.appendChild(renderBannerElement(b)));

    const catalog = await storeSync.fetchProducts({ page: 1, limit: 60 });

    for (const sec of (storeData.sections || [])) {
        const secEl = document.createElement('section');
        secEl.className = 'section-block';
        secEl.id = `home-sec-${sec.id}`;
        if (sec.bg_color) secEl.style.background = sec.bg_color;

        const layout = getStorefrontSectionLayout(sec);
        const head = document.createElement('div');
        head.className = 'section-head';
        const titleEl = document.createElement('h2');
        titleEl.className = 'section-title';
        titleEl.textContent = sec.title_ar || sec.title_en || '';
        if (sec.text_color) titleEl.style.color = sec.text_color;
        if (sec.font_family) titleEl.style.fontFamily = `'${sec.font_family}', var(--font-ar)`;

        const viewAllBtn = document.createElement('button');
        viewAllBtn.type = 'button';
        viewAllBtn.className = 'view-all-link-btn';
        viewAllBtn.textContent = 'عرض الكل ←';
        viewAllBtn.onclick = () => openSectionView(sec);

        head.appendChild(titleEl);
        head.appendChild(viewAllBtn);
        secEl.appendChild(head);

        const secBanners = (storeData.banners || []).filter(b => String(b.section_id) === String(sec.id));
        secBanners.forEach(b => secEl.appendChild(renderBannerElement(b)));

        const secBrands = (storeData.brands || []).filter(br =>
            Array.isArray(br.home_section_ids) && br.home_section_ids.map(String).includes(String(sec.id))
        );
        if (sec.section_type === 'brands' && !secBrands.length) {
            renderBrandsStrip(secEl, storeData.brands || []);
        } else {
            renderBrandsStrip(secEl, secBrands);
        }

        const isCategorySection = /فئ|cat/i.test(`${sec.section_type || ''} ${sec.title_ar || ''} ${sec.title_en || ''}`);
        const linkedCats = (storeData.categories || []).filter(c => {
            const mappedSecId = getStorefrontCategorySectionId(c);
            if (mappedSecId) return mappedSecId === String(sec.id);
            return isCategorySection && !getCategoryParentId(c);
        });
        if (linkedCats.length) {
            renderItemsWithDisplayMode(secEl, linkedCats, renderCategorySquareCard, layout.display_mode, layout.marquee_speed, true);
        }

        const listForSec = getProductsForSection(sec, catalog);
        if (listForSec.length) {
            renderItemsWithDisplayMode(
                secEl,
                listForSec.slice(0, Number(sec.items_limit || 12)),
                renderProductCard,
                layout.display_mode,
                layout.marquee_speed,
                false
            );
        }

        secBox.appendChild(secEl);
    }

    if (window.OfraCustomizationPatch && typeof window.OfraCustomizationPatch.applyHeaderStateToDom === 'function') {
        window.OfraCustomizationPatch.applyHeaderStateToDom(null);
    }
    renderFooter();
}
