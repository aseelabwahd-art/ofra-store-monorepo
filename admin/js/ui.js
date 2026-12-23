function switchTab(tabName, btnEl) {
    if (!window.OfraAccess?.canOpen(tabName)) return;
    window.__OFRA_ACTIVE_STD_TAB__ = tabName || null;

    if (typeof restoreNormalAdminSectionOnOtherNavClick === 'function') {
        restoreNormalAdminSectionOnOtherNavClick(tabName);
    }

    const secEx = document.getElementById('sec-exchange-rates');
    const secHd = document.getElementById('sec-header-icons');
    if (secEx) secEx.style.display = 'none';
    if (secHd) secHd.style.display = 'none';

    document.querySelectorAll('.tab-panel').forEach(p => {
        p.classList.add('hidden');
        p.style.display = 'none';
    });
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));

    const panel = document.getElementById('tab-' + tabName);
    if (panel) {
        panel.classList.remove('hidden');
        panel.style.display = 'block';
    }
    if (btnEl) btnEl.classList.add('active');
}

function toggleAdminMenu() {
    if (document.body.classList.contains('admin-nav-open')) {
        closeAdminMenu();
    } else {
        document.body.classList.add('admin-nav-open');
        document.querySelector('.mobile-menu-toggle')?.setAttribute('aria-expanded', 'true');
    }
}

function closeAdminMenu() {
    document.body.classList.remove('admin-nav-open');
    document.querySelector('.mobile-menu-toggle')?.setAttribute('aria-expanded', 'false');
}

document.addEventListener('click', (event) => {
    const navButton = event.target.closest?.('.sidebar .nav-btn');
    if (navButton?.classList.contains('active')) {
        closeAdminMenu();
        if (window.matchMedia?.('(max-width: 850px)').matches) {
            document.getElementById(`tab-${navButton.dataset.tab}`)?.scrollIntoView({ block: 'start' });
        }
    }
});

document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeAdminMenu();
});

function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.style.display = 'block';
    clearTimeout(window._toastTimer);
    window._toastTimer = setTimeout(() => { el.style.display = 'none'; }, 3200);
}

// Receipt controls live in orders.js.
function renderProductMediaLists() {
    const galEl = document.getElementById('p_gallery_list');
    const descEl = document.getElementById('p_desc_images_list');
    const toThumbHtml = (img, label, index, listName) => {
        const raw = typeof img === 'string' ? img : (img?.url || img?.src || '');
        const safeSrc = typeof safeUrl === 'function' ? safeUrl(raw) : raw;
        const removeExpr = listName === 'gal'
            ? `prodGalleryImages.splice(${index},1);renderProductMediaLists()`
            : `prodDescImages.splice(${index},1);renderProductMediaLists()`;
        return `
          <div class="real-prod-img-card" style="display:inline-flex;align-items:center;gap:8px;background:#fff;border:1px solid #e2e2e2;border-radius:10px;padding:5px 8px;margin:4px">
            ${safeSrc ? `<img loading="lazy" decoding="async" src="${escapeHtml(safeSrc)}" alt="${escapeHtml(label)}" style="width:54px;height:54px;object-fit:cover;border-radius:7px;border:1px solid #eee;background:#fafafa" />` : ''}
            <span style="font-size:12px;font-weight:700">${escapeHtml(label)}</span>
            <button type="button" onclick="event.preventDefault();${removeExpr}" style="border:none;background:#fdecea;color:#c62828;border-radius:6px;padding:2px 7px;cursor:pointer;font-weight:800">✕</button>
          </div>
        `;
    };

    if (galEl) {
        galEl.innerHTML = (typeof prodGalleryImages !== 'undefined' ? prodGalleryImages : [])
            .map((img, i) => toThumbHtml(img, `صورة ${i + 1}`, i, 'gal')).join('');
    }
    if (descEl) {
        descEl.innerHTML = (typeof prodDescImages !== 'undefined' ? prodDescImages : [])
            .map((img, i) => toThumbHtml(img, `وصف ${i + 1}`, i, 'desc')).join('');
    }
}

(function attachLiveImageFieldPreviews() {
    const previewIds = [
        'p_new_gallery_img', 'p_new_desc_img', 'v_image', 'v_icon',
        'b_desktop_image_url', 'b_mobile_image_url', 'b_video_url', 'b_new_gallery_img',
        'c_icon_url', 'c_banner_url', 'br_logo_url', 'br_banner_url',
        's_logo_url', 's_dark_logo_url', 's_favicon_url', 's_app_icon_url', 's_footer_store_icon_url', 'pa_logo'
    ];

    function syncInputPreview(inp) {
        if (!inp || !inp.parentElement) return;
        let box = inp.parentElement.querySelector('.live-url-thumb-preview');
        if (!box) {
            box = document.createElement('div');
            box.className = 'live-url-thumb-preview';
            box.style.cssText = 'display:none;align-items:center;margin-top:6px';
            inp.insertAdjacentElement('afterend', box);
        }
        const val = (inp.value || '').trim();
        if (box.previewInput === inp && box.previewValue === val) return;
        box.previewInput = inp;
        box.previewValue = val;
        const isImgUrl = /^(https?:\/\/|data:image\/|\/)/i.test(val) && !/\.(mp4|webm|ogg)(\?|$)/i.test(val);
        const safeSrc = isImgUrl && typeof safeUrl === 'function' ? safeUrl(val) : (isImgUrl ? val : '');
        if (safeSrc) {
            box.style.display = 'flex';
            box.innerHTML = `<img loading="lazy" decoding="async" src="${escapeHtml(safeSrc)}" alt="" style="width:68px;height:68px;object-fit:cover;border-radius:8px;border:1px solid #ddd;background:#fff" />`;
        } else {
            box.style.display = 'none';
            box.innerHTML = '';
        }
    }

    document.addEventListener('input', (e) => {
        if (e.target && previewIds.includes(e.target.id)) syncInputPreview(e.target);
    });
    document.addEventListener('change', (e) => {
        if (e.target && previewIds.includes(e.target.id)) syncInputPreview(e.target);
    });
    setInterval(() => {
        if (document.hidden) return;
        previewIds.forEach(id => {
            const el = document.getElementById(id);
            if (el) syncInputPreview(el);
        });
    }, 800);
})();

(function enforceRealProductImageCards() {
    function renderCardItem(img, label, index, listType) {
        const raw = typeof img === 'string' ? img : (img?.url || img?.src || '');
        const cleanSrc = typeof safeUrl === 'function' ? safeUrl(raw) : raw;
        const delAction = listType === 'gal'
            ? `prodGalleryImages.splice(${index},1);renderProductMediaLists()`
            : `prodDescImages.splice(${index},1);renderProductMediaLists()`;
        return `
          <div class="real-prod-img-card" style="display:inline-flex;align-items:center;gap:8px;background:#fff;border:1px solid #e0e0e0;border-radius:10px;padding:6px 8px;margin:4px">
            ${cleanSrc ? `<img loading="lazy" decoding="async" src="${escapeHtml(cleanSrc)}" alt="${escapeHtml(label)}" style="width:54px;height:54px;object-fit:cover;border-radius:7px;border:1px solid #eee;background:#fafafa" />` : ''}
            <span style="font-size:12px;font-weight:700">${escapeHtml(label)}</span>
            <button type="button" onclick="event.preventDefault();${delAction}" style="border:none;background:#fdecea;color:#c62828;border-radius:6px;padding:2px 7px;cursor:pointer;font-weight:800">✕</button>
          </div>
        `;
    }

    function upgradeContainer(boxId, arrRef, prefix, listType) {
        const box = document.getElementById(boxId);
        if (!box) return;
        const hasOldBadges = box.querySelector('a') || /https?:\/\//i.test(box.textContent || '');
        const hasRealCards = box.querySelectorAll('.real-prod-img-card').length > 0;
        const items = Array.isArray(arrRef) ? arrRef : [];
        if (items.length && (hasOldBadges || !hasRealCards)) {
            box.innerHTML = items.map((u, idx) => renderCardItem(u, `${prefix} ${idx + 1}`, idx, listType)).join('');
        }
    }

    function syncAllProductImageBoxes() {
        if (typeof prodGalleryImages !== 'undefined') {
            upgradeContainer('p_gallery_list', prodGalleryImages, 'صورة', 'gal');
        }
        if (typeof prodDescImages !== 'undefined') {
            upgradeContainer('p_desc_images_list', prodDescImages, 'وصف', 'desc');
        }
    }

    const observer = new MutationObserver(() => {
        syncAllProductImageBoxes();
    });

    function startObserving() {
        const gal = document.getElementById('p_gallery_list');
        const desc = document.getElementById('p_desc_images_list');
        if (gal) observer.observe(gal, { childList: true, subtree: true, characterData: true });
        if (desc) observer.observe(desc, { childList: true, subtree: true, characterData: true });
        syncAllProductImageBoxes();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', startObserving);
    } else {
        startObserving();
    }


})();
