/* OFRA customization patch - Unified v14 (Direct DB Columns + Clean Tab Isolation + Full Storefront & Admin Sync) */
(function () {
  if (window.__OFRA_PATCH_V14_LOADED__) return;
  window.__OFRA_PATCH_V14_LOADED__ = true;

  const PALETTE_COLUMNS = [
    '#000000', '#0D0D0F', '#1A1A1E', '#3A3A42', '#6E6D73', '#FFFFFF',
    '#D4AF37', '#C6A15B', '#E3C78D', '#8C6239', '#5A3E1B', '#F8F7F4',
    '#1E7E5A', '#14533B', '#B83232', '#7F1D1D', '#1D4ED8', '#6D28D9'
  ];

  const FONT_OPTIONS = [
    { label: 'افتراضي المتجر (Inherit)', value: 'inherit' },
    { label: 'Cairo (كايرو)', value: 'Cairo' },
    { label: 'Tajawal (تجوال)', value: 'Tajawal' },
    { label: 'IBM Plex Sans Arabic', value: 'IBM Plex Sans Arabic' },
    { label: 'Almarai (المراعي)', value: 'Almarai' },
    { label: 'Noto Kufi Arabic', value: 'Noto Kufi Arabic' },
    { label: 'Amiri (أميري)', value: 'Amiri' },
    { label: 'Playfair Display (كلاسيكي)', value: 'Playfair Display' }
  ];

  const HEADER_ITEMS = [
    { key: 'menu', label: 'أيقونة القائمة' },
    { key: 'language', label: 'أيقونة تحويل اللغة' },
    { key: 'home', label: 'أيقونة الرئيسية' },
    { key: 'currency', label: 'أيقونة تحويل العملة' },
    { key: 'account', label: 'أيقونة حساب العميل' },
    { key: 'cart', label: 'أيقونة السلة' },
    { key: 'search', label: 'أيقونة البحث' }
  ];

  const STORAGE_KEY_HEADER = 'ofra_header_custom_v1';
  const STORAGE_KEY_TEXT_COLORS = 'ofra_text_colors_v1';
  const STORAGE_KEY_SECTIONS_META = 'ofra_sections_hierarchy_tags_v1';
  const STORAGE_KEY_EXCHANGE_RATES = 'ofra_exchange_rates_yer_v1';
  const STORAGE_KEY_SECTION_DISPLAY_PREFS = 'ofra_section_display_prefs_v1';

  let activePopover = null;
  let observer = null;
  let isRunning = false;
  let activeCustomAdminSectionId = null;

  function isStorefrontPage() {
    if (document.getElementById('homeSectionsContainer') || document.getElementById('dynamicSectionsContainer')) {
      return true;
    }
    const path = (window.location && window.location.pathname || '').toLowerCase();
    if (path.includes('/admin')) return false;
    return path.includes('/storefront') || !document.querySelector('.tab-panel, [id^="tab-"], .nav-btn');
  }

  function safeInsertBefore(parent, newNode, refNode) {
    try {
      if (!parent || !newNode || newNode === parent) return false;
      if (refNode && refNode.parentNode === parent && refNode !== newNode) {
        parent.insertBefore(newNode, refNode);
        return true;
      }
      parent.appendChild(newNode);
      return true;
    } catch (_) {
      try {
        parent.appendChild(newNode);
        return true;
      } catch (__) {
        return false;
      }
    }
  }

  function normalizeHex(val) {
    if (!val) return '';
    let s = String(val).trim();
    if (!s.startsWith('#') && s.endsWith('#')) s = '#' + s.slice(0, -1);
    else if (s.startsWith('#') && s.endsWith('#') && s.length > 1) s = s.slice(0, -1);
    if (/^[0-9A-Fa-f]{6}$/.test(s)) s = '#' + s.toUpperCase();
    else if (/^#[0-9A-Fa-f]{6}$/.test(s)) s = s.toUpperCase();
    return s;
  }

  function isHexLikeString(val) {
    if (!val) return false;
    const s = String(val).trim();
    return /^#?[0-9A-Fa-f]{6}#?$/.test(s) || /^#?[0-9A-Fa-f]{3}#?$/.test(s);
  }

  function sanitizeAllHexInputsInDom() {
    document.querySelectorAll('input[type="text"], input:not([type])').forEach((inp) => {
      if (isHexLikeString(inp.value)) {
        const clean = normalizeHex(inp.value);
        if (clean && inp.value !== clean) inp.value = clean;
      }
    });
  }

  function closePopover() {
    if (activePopover) {
      activePopover.remove();
      activePopover = null;
    }
  }

  document.addEventListener('click', (e) => {
    if (
      activePopover &&
      !activePopover.contains(e.target) &&
      !e.target.closest('[data-ofra-color-field], [data-ofra-font-field]')
    ) {
      closePopover();
    }
  });

  function positionPopover(popover, anchorEl) {
    document.body.appendChild(popover);
    const rect = anchorEl.getBoundingClientRect();
    const popHeight = 250;
    const spaceBelow = window.innerHeight - rect.bottom;
    const top = spaceBelow >= popHeight
      ? rect.bottom + 6
      : Math.max(12, rect.top - popHeight - 6);
    const left = Math.max(12, Math.min(window.innerWidth - 342, rect.left));
    popover.style.top = `${Math.max(12, top)}px`;
    popover.style.left = `${left}px`;
  }

  function openColorPicker(inputEl) {
    closePopover();
    const popover = document.createElement('div');
    popover.className = 'ofra-picker-popover';

    const header = document.createElement('div');
    header.className = 'ofra-picker-header';
    header.innerHTML = '<span>جدول الألوان ودبوس تحديد اللون</span>';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'ofra-btn-close';
    closeBtn.textContent = '✕';
    closeBtn.onclick = closePopover;
    header.appendChild(closeBtn);
    popover.appendChild(header);

    const grid = document.createElement('div');
    grid.className = 'ofra-color-columns';
    PALETTE_COLUMNS.forEach((hex) => {
      const sw = document.createElement('button');
      sw.type = 'button';
      sw.className = 'ofra-color-swatch';
      sw.style.backgroundColor = hex;
      sw.title = hex;
      sw.onclick = () => {
        inputEl.value = normalizeHex(hex);
        inputEl.dispatchEvent(new Event('input', { bubbles: true }));
        inputEl.dispatchEvent(new Event('change', { bubbles: true }));
        closePopover();
      };
      grid.appendChild(sw);
    });
    popover.appendChild(grid);

    const eyeRow = document.createElement('div');
    eyeRow.className = 'ofra-color-eyedropper-row';

    const normalizedCurrent = normalizeHex(inputEl.value);
    const colorInput = document.createElement('input');
    colorInput.type = 'color';
    colorInput.value = /^#[0-9A-Fa-f]{6}$/.test(normalizedCurrent) ? normalizedCurrent : '#D4AF37';

    const eyeBtn = document.createElement('button');
    eyeBtn.type = 'button';
    eyeBtn.textContent = '🎯 دبوس تحديد اللون من الشاشة';
    eyeBtn.style.cssText = 'flex:1;padding:7px;border-radius:6px;background:#c6a15b;color:#000;font-weight:700;border:none;cursor:pointer;';

    eyeBtn.onclick = async () => {
      if (window.EyeDropper) {
        try {
          const dropper = new window.EyeDropper();
          const res = await dropper.open();
          if (res && res.sRGBHex) {
            const cleanHex = normalizeHex(res.sRGBHex);
            inputEl.value = cleanHex;
            colorInput.value = cleanHex;
            inputEl.dispatchEvent(new Event('input', { bubbles: true }));
            inputEl.dispatchEvent(new Event('change', { bubbles: true }));
          }
        } catch (_) { }
      } else {
        colorInput.click();
      }
    };

    colorInput.oninput = () => {
      const cleanHex = normalizeHex(colorInput.value);
      inputEl.value = cleanHex;
      inputEl.dispatchEvent(new Event('input', { bubbles: true }));
      inputEl.dispatchEvent(new Event('change', { bubbles: true }));
    };

    eyeRow.appendChild(colorInput);
    eyeRow.appendChild(eyeBtn);
    popover.appendChild(eyeRow);

    activePopover = popover;
    positionPopover(popover, inputEl);
  }

  function openFontPicker(inputEl) {
    closePopover();
    const popover = document.createElement('div');
    popover.className = 'ofra-picker-popover';

    const header = document.createElement('div');
    header.className = 'ofra-picker-header';
    header.innerHTML = '<span>اختيار الخط واختبار المعاينة</span>';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'ofra-btn-close';
    closeBtn.textContent = '✕';
    closeBtn.onclick = closePopover;
    header.appendChild(closeBtn);
    popover.appendChild(header);

    const select = document.createElement('select');
    select.style.cssText = 'width:100%;padding:7px;border-radius:6px;background:#1b1b20;color:#fff;border:1px solid #c6a15b;margin-bottom:8px;';

    FONT_OPTIONS.forEach((opt) => {
      const option = document.createElement('option');
      option.value = opt.value;
      option.textContent = opt.label;
      if (inputEl.value === opt.value || inputEl.value.includes(opt.value)) option.selected = true;
      select.appendChild(option);
    });

    const previewBox = document.createElement('div');
    previewBox.className = 'ofra-font-test-box';

    const sampleText = document.createElement('div');
    sampleText.textContent = 'أوفرا ستور - عطور وبخور وعناية فاخرة';
    sampleText.style.fontFamily = inputEl.value && inputEl.value !== 'inherit' ? `'${inputEl.value}', sans-serif` : 'inherit';
    sampleText.style.fontSize = '15px';

    const testField = document.createElement('input');
    testField.type = 'text';
    testField.className = 'ofra-font-test-input';
    testField.placeholder = 'اكتب هنا لاختبار الخط مباشرة...';
    testField.oninput = () => {
      sampleText.textContent = testField.value.trim() || 'أوفرا ستور - عطور وبخور وعناية فاخرة';
    };

    const applyBtn = document.createElement('button');
    applyBtn.type = 'button';
    applyBtn.textContent = 'اعتماد الخط المختار';
    applyBtn.style.cssText = 'margin-top:8px;width:100%;padding:7px;border-radius:6px;background:#c6a15b;color:#000;font-weight:700;border:none;cursor:pointer;';

    select.onchange = () => {
      sampleText.style.fontFamily = select.value === 'inherit' ? 'inherit' : `'${select.value}', sans-serif`;
    };

    applyBtn.onclick = () => {
      inputEl.value = select.value;
      inputEl.dispatchEvent(new Event('input', { bubbles: true }));
      inputEl.dispatchEvent(new Event('change', { bubbles: true }));
      closePopover();
    };

    previewBox.appendChild(sampleText);
    previewBox.appendChild(testField);
    popover.appendChild(select);
    popover.appendChild(previewBox);
    popover.appendChild(applyBtn);

    activePopover = popover;
    positionPopover(popover, inputEl);
  }

  function findLabelTextForInput(el) {
    if (el.id) {
      try {
        const explicit = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
        if (explicit) return explicit.textContent || '';
      } catch (_) { }
    }
    const parentLabel = el.closest('label');
    if (parentLabel) return parentLabel.textContent || '';
    const prev = el.previousElementSibling;
    if (prev && (prev.tagName === 'LABEL' || prev.tagName === 'SPAN' || prev.tagName === 'DIV')) {
      return prev.textContent || '';
    }
    if (el.parentElement) return el.parentElement.textContent || '';
    return '';
  }

  function enhanceInputs() {
    document.querySelectorAll('input').forEach((el) => {
      const type = (el.type || 'text').toLowerCase();
      if (type !== 'text' && type !== 'search' && type !== '') return;
      if (el.classList.contains('ofra-font-test-input')) return;
      if (el.name && el.name.endsWith('_image')) return;

      if (isHexLikeString(el.value)) {
        const fixed = normalizeHex(el.value);
        if (fixed && el.value !== fixed) el.value = fixed;
      }

      const labelTxt = findLabelTextForInput(el);
      const keyName = `${el.name || ''} ${el.id || ''} ${el.dataset.field || ''} ${el.placeholder || ''} ${labelTxt}`.toLowerCase();

      const isColorField =
        keyName.includes('color') ||
        keyName.includes('bg)') ||
        keyName.includes('text)') ||
        keyName.includes('لون') ||
        keyName.includes('خلفية') ||
        keyName.includes('نص زر') ||
        keyName.includes('نص التبويب') ||
        keyName.includes('نص كل') ||
        keyName.includes('نص شارات') ||
        isHexLikeString(el.value);

      const isFontField = keyName.includes('font') || keyName.includes('خط');

      if (isColorField && !isFontField && !el.dataset.ofraColorField) {
        el.dataset.ofraColorField = '1';
        el.setAttribute('autocomplete', 'off');
        el.readOnly = true;
        el.style.cursor = 'pointer';
        el.addEventListener('click', (e) => {
          e.preventDefault();
          openColorPicker(el);
        });
        el.addEventListener('focus', () => openColorPicker(el));
        el.addEventListener('change', () => {
          el.value = normalizeHex(el.value);
          persistHeaderState();
          applyTextColorsFromForms();
        });
      } else if (isFontField && !el.dataset.ofraFontField) {
        el.dataset.ofraFontField = '1';
        el.setAttribute('autocomplete', 'off');
        el.readOnly = true;
        el.style.cursor = 'pointer';
        el.addEventListener('click', (e) => {
          e.preventDefault();
          openFontPicker(el);
        });
        el.addEventListener('focus', () => openFontPicker(el));
        el.addEventListener('change', persistHeaderState);
      }
    });
  }

  function getSupabaseConfig() {
    const urlInput = document.querySelector('input[placeholder*="supabase.co"], input[id*="supabase-url"], input[name*="supabase_url"]');
    const keyInput = document.querySelector('input[type="password"], input[id*="supabase-key"], input[name*="supabase_anon_key"]');
    const bucketInput = document.querySelector('input[value="store-media"], input[id*="bucket"], input[name*="bucket"]');
    const url =
      (urlInput && urlInput.value.trim()) ||
      localStorage.getItem('ofra_sb_url') ||
      (typeof SB_URL !== 'undefined' && SB_URL) ||
      (typeof STORE_SB_URL !== 'undefined' && STORE_SB_URL) ||
      window.STORE_SB_URL || '';
    const key =
      (keyInput && keyInput.value.trim()) ||
      localStorage.getItem('ofra_sb_key') ||
      (typeof SB_KEY !== 'undefined' && SB_KEY) ||
      (typeof STORE_SB_KEY !== 'undefined' && STORE_SB_KEY) ||
      window.STORE_SB_KEY || '';
    const bucket =
      (bucketInput && bucketInput.value.trim()) ||
      localStorage.getItem('ofra_sb_bucket') ||
      (typeof SB_BUCKET !== 'undefined' && SB_BUCKET) ||
      (typeof STORE_SB_BUCKET !== 'undefined' && STORE_SB_BUCKET) ||
      window.STORE_SB_BUCKET || 'store-media';
    const token =
      (typeof authSession !== 'undefined' && authSession && authSession.access_token) ||
      key;
    return { url: String(url).replace(/\/+$/, ''), key: String(key), token: String(token), bucket: String(bucket) };
  }

  async function patchStoreSettingsSynced(socialPartial, directCols = {}) {
    const cfg = getSupabaseConfig();
    if (!cfg.url || !cfg.key) return;
    try {
      const getRes = await fetch(`${cfg.url}/rest/v1/store_settings?select=*&limit=1`, {
        headers: { apikey: cfg.key, Authorization: `Bearer ${cfg.token}` }
      });
      if (!getRes.ok) return;
      const rows = await getRes.json();
      const row = Array.isArray(rows) ? rows[0] : null;
      const targetId = row && row.id != null ? row.id : 1;
      const existingSocial = (row && row.social_links && typeof row.social_links === 'object' && !Array.isArray(row.social_links))
        ? row.social_links
        : {};
      const updatedSocial = { ...existingSocial, ...socialPartial };

      const payload = { social_links: updatedSocial };
      Object.entries(directCols).forEach(([col, val]) => {
        if (!row || Object.prototype.hasOwnProperty.call(row, col)) {
          payload[col] = val;
        }
      });

      const patchRes = await fetch(`${cfg.url}/rest/v1/store_settings?id=eq.${encodeURIComponent(String(targetId))}`, {
        method: 'PATCH',
        headers: {
          apikey: cfg.key,
          Authorization: `Bearer ${cfg.token}`,
          'Content-Type': 'application/json',
          Prefer: 'return=minimal'
        },
        body: JSON.stringify(payload)
      });

      if (!patchRes.ok && Object.keys(directCols).length) {
        await fetch(`${cfg.url}/rest/v1/store_settings?id=eq.${encodeURIComponent(String(targetId))}`, {
          method: 'PATCH',
          headers: {
            apikey: cfg.key,
            Authorization: `Bearer ${cfg.token}`,
            'Content-Type': 'application/json',
            Prefer: 'return=minimal'
          },
          body: JSON.stringify({ social_links: updatedSocial })
        });
      }
    } catch (_) { }
  }

  async function uploadFileToSupabaseOrDataUrl(file, folder) {
    const cfg = getSupabaseConfig();
    const safeName = `${folder}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    if (cfg.url && cfg.key) {
      try {
        const uploadEndpoint = `${cfg.url}/storage/v1/object/${cfg.bucket}/${safeName}`;
        const res = await fetch(uploadEndpoint, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${cfg.token}`,
            apikey: cfg.key,
            'Content-Type': file.type || 'application/octet-stream',
            'x-upsert': 'true'
          },
          body: file
        });
        if (res.ok) {
          return `${cfg.url}/storage/v1/object/public/${cfg.bucket}/${safeName}`;
        }
      } catch (_) { }
    }
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  function persistHeaderState() {
    const state = { icons: {}, searchBox: {} };
    HEADER_ITEMS.forEach((item) => {
      const colorEl = document.querySelector(`[name="header_icon_${item.key}_color"]`);
      const imgEl = document.querySelector(`[name="header_icon_${item.key}_image"]`);
      if (colorEl || imgEl) {
        state.icons[item.key] = {
          color: normalizeHex(colorEl ? colorEl.value : '#D4AF37') || '#D4AF37',
          image_url: (imgEl ? imgEl.value.trim() : '') || ''
        };
      }
    });
    const bgEl = document.querySelector('[name="search_box_bg_color"]');
    const txtEl = document.querySelector('[name="search_box_text_color"]');
    const fontEl = document.querySelector('[name="search_box_font_family"]');
    if (bgEl || txtEl || fontEl) {
      state.searchBox = {
        bg_color: normalizeHex(bgEl ? bgEl.value : '#1A1A1A') || '#1A1A1A',
        text_color: normalizeHex(txtEl ? txtEl.value : '#FFFFFF') || '#FFFFFF',
        font_family: (fontEl ? fontEl.value.trim() : 'inherit') || 'inherit'
      };
      try {
        localStorage.setItem(STORAGE_KEY_HEADER, JSON.stringify(state));
      } catch (_) { }
      applyHeaderStateToDom(state);
    }
  }

  function applyHeaderStateToDom(state) {
    if (!state) {
      try {
        const s = (window.storeData && window.storeData.settings) || {};
        const dbIcons = (s.header_icons && Object.keys(s.header_icons).length) ? s.header_icons : null;
        const dbSearch = (s.search_box && Object.keys(s.search_box).length) ? s.search_box : null;
        const dbSocialState = s.social_links && s.social_links.__header_custom;
        if (dbIcons || dbSearch) {
          state = {
            icons: dbIcons || (dbSocialState && dbSocialState.icons) || {},
            searchBox: dbSearch || (dbSocialState && dbSocialState.searchBox) || {}
          };
        } else {
          state = dbSocialState || JSON.parse(localStorage.getItem(STORAGE_KEY_HEADER) || 'null');
        }
      } catch (_) {
        state = null;
      }
    }
    if (!state) return;

    const headerRoot = document.querySelector('#stickyTopHeader, header, .site-header');
    if (!headerRoot) return;

    if (state.searchBox) {
      const searchInputs = headerRoot.querySelectorAll('#storeSearchInput, input[type="search"]');
      searchInputs.forEach((inp) => {
        if (state.searchBox.bg_color) inp.style.backgroundColor = normalizeHex(state.searchBox.bg_color);
        if (state.searchBox.text_color) inp.style.color = normalizeHex(state.searchBox.text_color);
        if (state.searchBox.font_family && state.searchBox.font_family !== 'inherit') {
          inp.style.fontFamily = `'${state.searchBox.font_family}', sans-serif`;
        }
      });
    }

    if (!state.icons) return;
    const candidates = Array.from(headerRoot.querySelectorAll('button, a, .hdr-icon-btn, .search-row-icon'));

    Object.entries(state.icons).forEach(([key, cfg]) => {
      if (!cfg) return;
      const color = normalizeHex(cfg.color);
      const imgUrl = (cfg.image_url || '').trim();
      const isValidUrlOrData = /^(https?:\/\/|data:image\/|\.\/|\/)/i.test(imgUrl);

      const matched = candidates.filter((el) => {
        const hay = `${el.id || ''} ${el.className || ''} ${el.getAttribute('aria-label') || ''} ${el.textContent || ''}`.toLowerCase();
        if (key === 'menu') return hay.includes('القائمة') || el.textContent.trim() === '☰';
        if (key === 'language') return el.id === 'langToggleBtn';
        if (key === 'home') return hay.includes('الرئيسية') || hay.includes('🏠');
        if (key === 'currency') return el.id === 'currencyToggleBtn';
        if (key === 'account') return hay.includes('حساب العميل') || hay.includes('👤');
        if (key === 'cart') return hay.includes('سلة المشتريات') || hay.includes('🛒');
        if (key === 'search') return el.classList.contains('search-row-icon');
        return false;
      });

      matched.forEach((el) => {
        if (color) el.style.color = color;
        if (isValidUrlOrData) {
          let img = el.querySelector('img.ofra-custom-header-img');
          if (!img) {
            img = document.createElement('img');
            img.className = 'ofra-custom-header-img';
            img.alt = key;
            el.prepend(img);
          }
          if (img.getAttribute('src') !== imgUrl) img.src = imgUrl;
        }
      });
    });
  }

  function buildHeaderCustomizerContent(targetContainer) {
    if (!targetContainer || targetContainer.dataset.ofraHeaderBuilt) return;
    targetContainer.dataset.ofraHeaderBuilt = '1';

    let saved = null;
    try {
      saved = JSON.parse(localStorage.getItem(STORAGE_KEY_HEADER) || 'null');
    } catch (_) { }

    const headerTitle = document.createElement('div');
    headerTitle.style.cssText = 'display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:10px;';
    headerTitle.innerHTML = `
      <h3 style="margin:0;font-size:17px;font-weight:800;color:#0d0d0f;">أيقونات رأس المتجر ومربع البحث</h3>
      <span style="font-size:12px;color:#8c6239;font-weight:700;">رفع مباشر من الجهاز + مزامنة فورية مع واجهة المتجر</span>
    `;
    targetContainer.appendChild(headerTitle);

    const grid = document.createElement('div');
    grid.className = 'ofra-customizer-grid';

    HEADER_ITEMS.forEach((item) => {
      const savedIcon = (saved && saved.icons && saved.icons[item.key]) || {};
      const card = document.createElement('div');
      card.className = 'ofra-customizer-card';

      const titleDiv = document.createElement('div');
      titleDiv.style.cssText = 'font-weight:700;margin-bottom:8px;color:#e3c78d;font-size:14px;';
      titleDiv.textContent = item.label;

      const colorLbl = document.createElement('label');
      colorLbl.style.cssText = 'display:block;font-size:12px;';
      colorLbl.textContent = 'لون الأيقونة';

      const colorInp = document.createElement('input');
      colorInp.type = 'text';
      colorInp.name = `header_icon_${item.key}_color`;
      colorInp.value = normalizeHex(savedIcon.color || '#D4AF37') || '#D4AF37';
      colorInp.style.cssText = 'width:100%;margin-bottom:8px;';

      const imgLbl = document.createElement('label');
      imgLbl.style.cssText = 'display:block;font-size:12px;';
      imgLbl.textContent = 'رفع صورة الأيقونة من الجهاز (اختياري)';

      const uploadRow = document.createElement('div');
      uploadRow.className = 'ofra-upload-row';

      const urlHiddenOrText = document.createElement('input');
      urlHiddenOrText.type = 'text';
      urlHiddenOrText.name = `header_icon_${item.key}_image`;
      urlHiddenOrText.value = savedIcon.image_url || '';
      urlHiddenOrText.placeholder = 'اختر ملف صورة من الجهاز...';
      urlHiddenOrText.readOnly = true;
      urlHiddenOrText.style.cssText = 'flex:1;font-size:12px;';

      const fileInput = document.createElement('input');
      fileInput.type = 'file';
      fileInput.accept = 'image/*';
      fileInput.style.display = 'none';

      const uploadBtn = document.createElement('button');
      uploadBtn.type = 'button';
      uploadBtn.className = 'ofra-upload-btn';
      uploadBtn.textContent = 'رفع صورة';

      const statusDiv = document.createElement('div');
      statusDiv.className = 'ofra-upload-status';
      if (savedIcon.image_url) statusDiv.textContent = 'تم تحديد صورة للأيقونة ✓';

      uploadBtn.onclick = () => fileInput.click();
      fileInput.onchange = async () => {
        const f = fileInput.files && fileInput.files[0];
        if (!f) return;
        statusDiv.textContent = 'جاري رفع الصورة...';
        try {
          const finalUrl = await uploadFileToSupabaseOrDataUrl(f, 'header-icons');
          urlHiddenOrText.value = finalUrl;
          urlHiddenOrText.dispatchEvent(new Event('change', { bubbles: true }));
          statusDiv.textContent = `تم الرفع: ${f.name}`;
          persistHeaderState();
        } catch (_) {
          statusDiv.textContent = 'تعذر رفع الصورة، حاول مرة أخرى.';
        }
      };

      uploadRow.appendChild(urlHiddenOrText);
      uploadRow.appendChild(uploadBtn);
      uploadRow.appendChild(fileInput);

      card.appendChild(titleDiv);
      card.appendChild(colorLbl);
      card.appendChild(colorInp);
      card.appendChild(imgLbl);
      card.appendChild(uploadRow);
      card.appendChild(statusDiv);
      grid.appendChild(card);
    });

    const sb = (saved && saved.searchBox) || {};
    const searchBoxCard = document.createElement('div');
    searchBoxCard.className = 'ofra-customizer-card';
    searchBoxCard.innerHTML = `
      <div style="font-weight:700;margin-bottom:8px;color:#e3c78d;font-size:14px;">إعدادات مربع البحث</div>
      <label style="display:block;font-size:12px;">لون خلفية مربع البحث</label>
      <input type="text" name="search_box_bg_color" value="${normalizeHex(sb.bg_color || '#1A1A1A')}" style="width:100%;margin-bottom:8px;" />
      <label style="display:block;font-size:12px;">لون نص مربع البحث</label>
      <input type="text" name="search_box_text_color" value="${normalizeHex(sb.text_color || '#FFFFFF')}" style="width:100%;margin-bottom:8px;" />
      <label style="display:block;font-size:12px;">خط مربع البحث</label>
      <input type="text" name="search_box_font_family" value="${sb.font_family || 'inherit'}" style="width:100%;" />
    `;
    grid.appendChild(searchBoxCard);

    const syncBar = document.createElement('div');
    syncBar.style.cssText = 'margin-top:14px;display:flex;align-items:center;gap:10px;';
    const syncBtn = document.createElement('button');
    syncBtn.type = 'button';
    syncBtn.className = 'ofra-upload-btn';
    syncBtn.style.padding = '9px 18px';
    syncBtn.textContent = 'حفظ ومزامنة أيقونات الرأس مع المتجر';
    const syncStatus = document.createElement('span');
    syncStatus.style.cssText = 'font-size:12.5px;font-weight:700;color:#1e7e5a;';
    syncBtn.onclick = async () => {
      persistHeaderState();
      try {
        const current = JSON.parse(localStorage.getItem(STORAGE_KEY_HEADER) || '{}');
        await patchStoreSettingsSynced(
          { __header_custom: current },
          { header_icons: current.icons || {}, search_box: current.searchBox || {} }
        );
        syncStatus.textContent = 'تم الحفظ والمزامنة مع قاعدة البيانات ✓';
      } catch (_) {
        syncStatus.textContent = 'تم الحفظ محلياً';
      }
    };
    syncBar.appendChild(syncBtn);
    syncBar.appendChild(syncStatus);

    targetContainer.appendChild(grid);
    targetContainer.appendChild(syncBar);
    enhanceInputs();
    persistHeaderState();
  }

  function getSavedExchangeRates() {
    try {
      const s = (window.storeData && window.storeData.settings) || {};
      const dbRates = s.social_links && s.social_links.__exchange_rates;
      const sar = Number(s.sar_to_yer || (dbRates && dbRates.sar_to_yer) || 0);
      const usd = Number(s.usd_to_yer || (dbRates && dbRates.usd_to_yer) || 0);
      if (sar > 0 || usd > 0) {
        return { base_currency: s.base_currency || 'YER', sar_to_yer: sar || 140, usd_to_yer: usd || 530 };
      }
      return JSON.parse(localStorage.getItem(STORAGE_KEY_EXCHANGE_RATES) || 'null') || {
        base_currency: 'YER',
        sar_to_yer: 140,
        usd_to_yer: 530
      };
    } catch (_) {
      return { base_currency: 'YER', sar_to_yer: 140, usd_to_yer: 530 };
    }
  }

  function buildExchangeRatesContent(targetContainer) {
    if (!targetContainer || targetContainer.dataset.ofraExchangeBuilt) return;
    targetContainer.dataset.ofraExchangeBuilt = '1';

    const saved = getSavedExchangeRates();
    targetContainer.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
        <h3 style="margin:0;font-size:17px;font-weight:800;color:#0d0d0f;">سعر الصرف (العملة الرئيسية: الريال اليمني YER)</h3>
        <span style="font-size:12px;color:#8c6239;font-weight:700;">مزامنة فورية مع واجهة المتجر</span>
      </div>
      <div class="ofra-exchange-grid">
        <div>
          <label style="display:block;font-size:13px;font-weight:700;margin-bottom:4px;color:#111;">الريال السعودي (SAR) = كم ريال يمني</label>
          <input type="number" step="0.01" min="0" id="ofra-rate-sar-yer" value="${saved.sar_to_yer}" style="width:100%;padding:9px 10px;border-radius:8px;border:1px solid #c6a15b;" />
        </div>
        <div>
          <label style="display:block;font-size:13px;font-weight:700;margin-bottom:4px;color:#111;">الدولار الأمريكي (USD) = كم ريال يمني</label>
          <input type="number" step="0.01" min="0" id="ofra-rate-usd-yer" value="${saved.usd_to_yer}" style="width:100%;padding:9px 10px;border-radius:8px;border:1px solid #c6a15b;" />
        </div>
      </div>
      <div style="margin-top:14px;display:flex;align-items:center;gap:10px;">
        <button type="button" id="ofra-save-exchange-rates-btn" style="padding:9px 18px;border-radius:8px;background:#c6a15b;color:#000;font-weight:800;border:none;cursor:pointer;">حفظ أسعار الصرف</button>
        <span id="ofra-exchange-save-msg" style="font-size:12.5px;font-weight:700;color:#1e7e5a;"></span>
      </div>
    `;

    const saveBtn = document.getElementById('ofra-save-exchange-rates-btn');
    if (saveBtn) {
      saveBtn.onclick = async () => {
        const sarVal = parseFloat(document.getElementById('ofra-rate-sar-yer').value) || 140;
        const usdVal = parseFloat(document.getElementById('ofra-rate-usd-yer').value) || 530;
        const payload = {
          base_currency: 'YER',
          sar_to_yer: sarVal,
          usd_to_yer: usdVal,
          updated_at: new Date().toISOString()
        };
        try {
          localStorage.setItem(STORAGE_KEY_EXCHANGE_RATES, JSON.stringify(payload));
        } catch (_) { }
        window.OfraExchangeRates = payload;
        await patchStoreSettingsSynced(
          { __exchange_rates: payload },
          { base_currency: 'YER', sar_to_yer: sarVal, usd_to_yer: usdVal }
        );
        const msg = document.getElementById('ofra-exchange-save-msg');
        if (msg) msg.textContent = `تم الحفظ والمزامنة: 1 ريال سعودي = ${sarVal} ر.ي | 1 دولار = ${usdVal} ر.ي`;
      };
    }
  }

  function findMainContentContainer() {
    const knownPanels = Array.from(document.querySelectorAll('.tab-panel, [id^="tab-"]'));
    if (knownPanels.length && knownPanels[0].parentElement) {
      return knownPanels[0].parentElement;
    }
    const knownSections = Array.from(document.querySelectorAll('[id^="sec-"], section, .admin-section, .tab-content, .page-content'));
    const bestMatch = knownSections.find((el) => {
      if (el.id === 'sec-exchange-rates' || el.id === 'sec-header-icons') return false;
      const parent = el.parentElement;
      if (!parent || parent === document.body) return false;
      return parent.children.length >= 2;
    });
    if (bestMatch && bestMatch.parentElement) return bestMatch.parentElement;

    const mainEl = document.querySelector('main, .main-content, .content-area, .admin-main');
    return mainEl || null;
  }

  function ensureCustomAdminSectionElements() {
    const mainContentParent = findMainContentContainer();
    if (!mainContentParent) return { secExchange: null, secHeaderIcons: null };

    let secExchange = document.getElementById('sec-exchange-rates');
    if (!secExchange) {
      secExchange = document.createElement('section');
      secExchange.id = 'sec-exchange-rates';
      secExchange.className = 'ofra-native-admin-section';
      secExchange.style.display = 'none';
      buildExchangeRatesContent(secExchange);
    }
    if (secExchange.parentElement !== mainContentParent) {
      mainContentParent.prepend(secExchange);
    }

    let secHeaderIcons = document.getElementById('sec-header-icons');
    if (!secHeaderIcons) {
      secHeaderIcons = document.createElement('section');
      secHeaderIcons.id = 'sec-header-icons';
      secHeaderIcons.className = 'ofra-native-admin-section';
      secHeaderIcons.style.display = 'none';
      buildHeaderCustomizerContent(secHeaderIcons);
    }
    if (secHeaderIcons.parentElement !== mainContentParent) {
      mainContentParent.prepend(secHeaderIcons);
    }

    return { secExchange, secHeaderIcons };
  }

  function resolveTabNameFromEl(el) {
    if (!el) return null;
    const direct = el.dataset?.tab || el.getAttribute('data-tab') || el.dataset?.target || el.getAttribute('data-target') || '';
    if (direct) return String(direct).replace(/^tab-/, '');
    const href = el.getAttribute('href') || '';
    const mHref = href.match(/#(?:tab-)?([a-zA-Z0-9_-]+)/);
    if (mHref) return mHref[1];
    const onclickAttr = el.getAttribute('onclick') || '';
    const mClick = onclickAttr.match(/switchTab\(\s*['"]([^'"]+)['"]/);
    if (mClick) return mClick[1];
    const innerLink = el.querySelector('a, button');
    if (innerLink && innerLink !== el) return resolveTabNameFromEl(innerLink);
    return null;
  }

  function hideStandardTabPanelsWhenCustomActive(hide, activeTabName = null) {
    document.querySelectorAll('.tab-panel, [id^="tab-"]').forEach((panel) => {
      if (panel.id === 'sec-exchange-rates' || panel.id === 'sec-header-icons') return;
      if (hide) {
        panel.classList.add('hidden');
        panel.style.display = 'none';
      } else {
        const resolved = activeTabName || window.__OFRA_ACTIVE_STD_TAB__ || null;
        if (resolved) {
          const shouldShow = panel.id === `tab-${resolved}`;
          panel.classList.toggle('hidden', !shouldShow);
          panel.style.display = shouldShow ? 'block' : 'none';
        } else {
          const isVisible = !panel.classList.contains('hidden');
          panel.style.display = isVisible ? 'block' : 'none';
        }
        delete panel.dataset.ofraPrevDisplay;
      }
    });
  }

  function toggleCustomAdminSection(targetId) {
    activeCustomAdminSectionId = targetId;
    const { secExchange, secHeaderIcons } = ensureCustomAdminSectionElements();
    hideStandardTabPanelsWhenCustomActive(true);
    if (secExchange) {
      const showEx = targetId === 'sec-exchange-rates';
      secExchange.classList.toggle('hidden', !showEx);
      secExchange.style.display = showEx ? 'block' : 'none';
    }
    if (secHeaderIcons) {
      const showHd = targetId === 'sec-header-icons';
      secHeaderIcons.classList.toggle('hidden', !showHd);
      secHeaderIcons.style.display = showHd ? 'block' : 'none';
    }

    document.querySelectorAll('[data-ofra-custom-nav="1"]').forEach((navEl) => {
      navEl.classList.toggle('active', navEl.dataset.targetSec === targetId);
    });
  }

  function restoreNormalAdminSectionOnOtherNavClick(activeTabName = null, clickedEl = null) {
    activeCustomAdminSectionId = null;
    const secExchange = document.getElementById('sec-exchange-rates');
    const secHeaderIcons = document.getElementById('sec-header-icons');
    if (secExchange) {
      secExchange.style.display = 'none';
      secExchange.classList.add('hidden');
    }
    if (secHeaderIcons) {
      secHeaderIcons.style.display = 'none';
      secHeaderIcons.classList.add('hidden');
    }

    const resolved = activeTabName || resolveTabNameFromEl(clickedEl) || window.__OFRA_ACTIVE_STD_TAB__ || null;
    if (resolved) {
      window.__OFRA_ACTIVE_STD_TAB__ = resolved;
      if (typeof window.switchTab === 'function' && !window.__OFRA_IN_SWITCH_TAB__) {
        try {
          window.__OFRA_IN_SWITCH_TAB__ = true;
          const navBtn = document.querySelector(`.nav-btn[data-tab="${CSS.escape(resolved)}"], [data-tab="${CSS.escape(resolved)}"]`);
          window.switchTab(resolved, navBtn || clickedEl || null);
        } catch (_) {
          hideStandardTabPanelsWhenCustomActive(false, resolved);
        } finally {
          window.__OFRA_IN_SWITCH_TAB__ = false;
        }
      } else {
        hideStandardTabPanelsWhenCustomActive(false, resolved);
      }
    } else {
      hideStandardTabPanelsWhenCustomActive(false, null);
    }

    document.querySelectorAll('[data-ofra-custom-nav="1"]').forEach((navEl) => {
      navEl.classList.remove('active');
    });
  }

  document.addEventListener('click', (e) => {
    if (!activeCustomAdminSectionId) return;
    const navTrigger = e.target.closest('a, button, li, .nav-item, .sidebar-item, .nav-btn, .menu-item, [data-tab], [data-target]');
    if (!navTrigger) return;
    if (navTrigger.dataset.ofraCustomNav === '1') return;
    const secExchange = document.getElementById('sec-exchange-rates');
    const secHeaderIcons = document.getElementById('sec-header-icons');
    if ((secExchange && secExchange.contains(navTrigger)) || (secHeaderIcons && secHeaderIcons.contains(navTrigger))) return;

    const tabName = resolveTabNameFromEl(navTrigger);
    if (tabName) {
      window.__OFRA_ACTIVE_STD_TAB__ = tabName;
    }
    setTimeout(() => {
      restoreNormalAdminSectionOnOtherNavClick(tabName, navTrigger);
    }, 0);
  }, true);

  function integrateNativeAdminSections() {
    document.querySelectorAll('#ofra-exchange-rates-section').forEach((el) => {
      if (!el.classList.contains('ofra-native-admin-section')) el.remove();
    });

    document.querySelectorAll('div, section, aside').forEach((el) => {
      const txt = (el.textContent || '').trim();
      if (txt.includes('إيصالات الدفع') && txt.includes('يوجد') && txt.includes('إيصال مرفق') && el.offsetHeight < 120) {
        el.dataset.ofraHiddenBar = '1';
        el.style.display = 'none';
      }
    });

    ensureCustomAdminSectionElements();
    if (activeCustomAdminSectionId) {
      toggleCustomAdminSection(activeCustomAdminSectionId);
    }

    const allNavItems = Array.from(document.querySelectorAll('a, button, li, .nav-item, .sidebar-item, .nav-btn, .menu-item, [data-target], [data-section], [href^="#sec-"]'));
    const customersItems = allNavItems.filter((el) => {
      if (el.dataset.ofraCustomNav === '1') return false;
      const t = (el.textContent || '').trim();
      return t === 'العملاء والعناوين' || (t.includes('العملاء والعناوين') && t.length < 35);
    });

    customersItems.forEach((custEl) => {
      const parentList = custEl.parentElement;
      if (!parentList || parentList.dataset.ofraNavInjected) return;
      parentList.dataset.ofraNavInjected = '1';

      Array.from(parentList.children).forEach((child) => {
        if (!child.dataset.ofraCustomNav) {
          child.addEventListener('click', () => {
            const tabName = resolveTabNameFromEl(child);
            if (tabName) window.__OFRA_ACTIVE_STD_TAB__ = tabName;
            restoreNormalAdminSectionOnOtherNavClick(tabName, child);
          });
        }
      });

      function makeNavButton(labelText, targetSecId) {
        const btn = custEl.cloneNode(false);
        btn.dataset.ofraCustomNav = '1';
        btn.dataset.targetSec = targetSecId;
        if (btn.tagName === 'A') btn.setAttribute('href', `#${targetSecId}`);
        btn.classList.remove('active');
        btn.removeAttribute('data-active');
        btn.textContent = labelText;

        btn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();

          Array.from(parentList.children).forEach((sib) => {
            sib.classList.remove('active');
            sib.removeAttribute('data-active');
            const inner = sib.querySelector('a, button');
            if (inner) inner.classList.remove('active');
          });
          btn.classList.add('active');

          toggleCustomAdminSection(targetSecId);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        });
        return btn;
      }

      const navEx = makeNavButton('سعر الصرف', 'sec-exchange-rates');
      const navHd = makeNavButton('أيقونات الرأس والبحث', 'sec-header-icons');

      safeInsertBefore(parentList, navEx, custEl.nextSibling);
      safeInsertBefore(parentList, navHd, navEx.nextSibling);
    });
  }

  function getSavedSectionsMeta() {
    try {
      const dbMeta = window.storeData && window.storeData.settings && window.storeData.settings.social_links && window.storeData.settings.social_links.__sections_meta;
      if (Array.isArray(dbMeta) && dbMeta.length) return dbMeta;
      return JSON.parse(localStorage.getItem(STORAGE_KEY_SECTIONS_META) || '[]');
    } catch (_) {
      return [];
    }
  }

  function saveSectionsMeta(list) {
    try {
      localStorage.setItem(STORAGE_KEY_SECTIONS_META, JSON.stringify(list));
    } catch (_) { }
    patchStoreSettingsSynced({ __sections_meta: list });
  }

  function enhanceHomeSectionsFormInAdmin() {
    const targetHeader = Array.from(document.querySelectorAll('h1, h2, h3, h4, div')).find((el) =>
      (el.textContent || '').trim().includes('إضافة / تعديل قسم في الصفحة الرئيسية')
    );
    if (!targetHeader) return;

    const formContainer = targetHeader.closest('form, .card, .panel, section') || targetHeader.parentElement;
    if (!formContainer) return;

    formContainer.querySelectorAll('select').forEach((sel) => {
      Array.from(sel.options).forEach((opt) => {
        const val = String(opt.value || '').toLowerCase();
        const txt = String(opt.textContent || '');
        if (val.includes('marquee') || txt.includes('متحرك') || txt.includes('تمرير')) {
          opt.textContent = txt.includes('اليسار') ? txt : 'متحرك أفقي من اليسار إلى اليمين (Marquee)';
        }
      });
    });

    if (!formContainer.dataset.ofraHierarchyTagAdded) {
      formContainer.dataset.ofraHierarchyTagAdded = '1';

      const extraGrid = document.createElement('div');
      extraGrid.className = 'ofra-admin-extra-fields';

      const parentBox = document.createElement('div');
      const parentLabel = document.createElement('label');
      parentLabel.textContent = 'ربط بفرع رئيسي (نوع التفرع)';
      const parentSelect = document.createElement('select');
      parentSelect.name = 'ofra_parent_section_id';

      function populateParentOptions() {
        const currentVal = parentSelect.value;
        parentSelect.innerHTML = '';
        const rootOpt = document.createElement('option');
        rootOpt.value = '';
        rootOpt.textContent = '-- قسم رئيسي (مستقل في الواجهة) --';
        parentSelect.appendChild(rootOpt);

        const savedMeta = getSavedSectionsMeta().filter((item) => !item.parent_title);
        const tableTitles = Array.from(document.querySelectorAll('#sectionsTable td:first-child, #homeSectionsTable td:first-child, .section-list-item'))
          .map((td) => (td.textContent || '').trim())
          .filter((t) => t.length > 1 && t.length < 60 && !t.includes('حذف') && !t.includes('تعديل'));

        const combinedParents = Array.from(new Set([
          ...savedMeta.map((m) => m.title),
          ...tableTitles
        ])).filter(Boolean);

        combinedParents.forEach((title) => {
          const opt = document.createElement('option');
          opt.value = title;
          opt.textContent = `فرعي تابع لـ: ${title}`;
          parentSelect.appendChild(opt);
        });
        if (currentVal) parentSelect.value = currentVal;
      }

      parentSelect.addEventListener('click', populateParentOptions);
      parentSelect.addEventListener('focus', populateParentOptions);
      populateParentOptions();

      parentBox.appendChild(parentLabel);
      parentBox.appendChild(parentSelect);

      const tagBox = document.createElement('div');
      const tagLabel = document.createElement('label');
      tagLabel.textContent = 'ربط الوسم بالقسم (Tag - لعرض كل منتجات الوسم)';
      const tagInput = document.createElement('input');
      tagInput.type = 'text';
      tagInput.name = 'ofra_section_tag_slug';
      tagInput.placeholder = 'مثال: عروض_الصيف أو الأكثر_مبيعاً';

      tagBox.appendChild(tagLabel);
      tagBox.appendChild(tagInput);

      extraGrid.appendChild(parentBox);
      extraGrid.appendChild(tagBox);

      const saveBtn = Array.from(formContainer.querySelectorAll('button')).find((b) =>
        (b.textContent || '').includes('حفظ القسم')
      );
      if (saveBtn && saveBtn.parentElement && saveBtn.parentElement === formContainer) {
        safeInsertBefore(formContainer, extraGrid, saveBtn);
      } else if (saveBtn && saveBtn.parentElement) {
        safeInsertBefore(saveBtn.parentElement, extraGrid, saveBtn);
      } else {
        formContainer.appendChild(extraGrid);
      }

      if (saveBtn) {
        saveBtn.addEventListener('click', () => {
          const titleInp = document.getElementById('hs_title_ar') || formContainer.querySelector('input[type="text"]');
          const titleVal = (titleInp && titleInp.value.trim()) || '';
          if (!titleVal) return;
          const list = getSavedSectionsMeta().filter((x) => x.title !== titleVal);
          list.push({
            title: titleVal,
            parent_title: parentSelect.value.trim(),
            tag_slug: tagInput.value.trim()
          });
          saveSectionsMeta(list);
        });
      }
    }
  }

  function normalizeInverseMarqueeDuration(rawSpeed, fallback = 25) {
    const num = Number(rawSpeed);
    if (!Number.isFinite(num) || num <= 0) return fallback;
    const clamped = Math.max(1, Math.min(200, num));
    const durationSec = 1800 / (clamped + 19);
    return Number(Math.max(4, Math.min(140, durationSec)).toFixed(2));
  }

  function ensureStorefrontMarqueeKeyframes() {
    if (document.getElementById('ofra-storefront-marquee-ltr-css')) return;
    const style = document.createElement('style');
    style.id = 'ofra-storefront-marquee-ltr-css';
    style.textContent = `
      @keyframes ofraStorefrontMarqueeLtr {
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
        animation-name: ofraStorefrontMarqueeLtr !important;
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

  function ensureSeamlessTrackItems(track) {
    if (!track || track.dataset.ofraSeamlessDone === '1') return;
    const origChildren = Array.from(track.children);
    if (!origChildren.length) return;
    const wrapW = (track.parentElement && track.parentElement.clientWidth) || window.innerWidth || 1200;
    const avgChildW = Math.max(80, ...origChildren.map((el) => el.getBoundingClientRect().width || 160));
    const minHalfCount = Math.max(4, Math.ceil((wrapW * 1.15) / avgChildW));

    const firstHalf = [];
    while (firstHalf.length < minHalfCount) {
      origChildren.forEach((el) => {
        if (firstHalf.length < minHalfCount) {
          firstHalf.push(el.cloneNode(true));
        }
      });
    }
    const secondHalf = firstHalf.map((el) => el.cloneNode(true));
    track.innerHTML = '';
    firstHalf.forEach((el) => track.appendChild(el));
    secondHalf.forEach((el) => track.appendChild(el));
    track.dataset.ofraSeamlessDone = '1';
  }

  function applyStorefrontMarqueeDirectionAndSpeed() {
    if (!isStorefrontPage()) return;
    ensureStorefrontMarqueeKeyframes();

    let displayPrefs = {};
    try {
      const raw = localStorage.getItem(STORAGE_KEY_SECTION_DISPLAY_PREFS);
      displayPrefs = raw ? JSON.parse(raw) : {};
    } catch (_) { }

    const sectionsById = new Map();
    if (window.storeData && Array.isArray(window.storeData.sections)) {
      window.storeData.sections.forEach((s) => {
        if (s && s.id != null) sectionsById.set(String(s.id), s);
      });
    }

    document.querySelectorAll('section.section-block').forEach((secEl) => {
      const secId = secEl.dataset.sectionId || '';
      const secObj = sectionsById.get(String(secId)) || null;
      const pref = secId ? displayPrefs[String(secId)] : null;

      const rawMode =
        (secObj && (secObj.display_mode || secObj.layout_mode || secObj.view_mode)) ||
        secEl.dataset.displayMode ||
        (pref && pref.display_mode) ||
        '';

      const modeLower = String(rawMode).trim().toLowerCase();
      const isMarqueeMode =
        modeLower.includes('marquee') ||
        modeLower.includes('auto') ||
        modeLower.includes('scroll') ||
        modeLower.includes('متحرك') ||
        modeLower.includes('تمرير');

      const rawSpeed =
        (secObj && (secObj.marquee_speed ?? secObj.scroll_speed ?? secObj.speed_sec ?? secObj.speed)) ??
        (pref && (pref.marquee_speed ?? pref.scroll_speed ?? pref.speed)) ??
        secEl.dataset.marqueeSpeed ??
        25;

      const durationSec = normalizeInverseMarqueeDuration(rawSpeed, 25);

      const tracks = secEl.querySelectorAll('.section-marquee-track');
      if (isMarqueeMode || tracks.length) {
        secEl.dataset.marqueeSpeed = String(rawSpeed);
        tracks.forEach((track) => {
          ensureSeamlessTrackItems(track);
          const wrap = track.parentElement;
          if (wrap && wrap.classList.contains('section-marquee-wrap')) {
            wrap.style.direction = 'ltr';
            wrap.style.overflow = 'hidden';
          }
          track.style.setProperty('--sec-marquee-duration', `${durationSec}s`);
          track.style.direction = 'ltr';
          track.style.animationName = 'ofraStorefrontMarqueeLtr';
          track.style.animationDuration = `${durationSec}s`;
          track.style.animationTimingFunction = 'linear';
          track.style.animationIterationCount = 'infinite';
          track.style.animationDirection = 'normal';
        });
      }
    });
  }

  function renderSubSectionsAndTagFilterInStorefront() {
    if (!isStorefrontPage()) return;
    const metaList = getSavedSectionsMeta();
    if (!metaList.length) return;

    const sections = Array.from(document.querySelectorAll('section.section-block'));
    sections.forEach((sec) => {
      const titleEl = sec.querySelector('.section-title');
      if (!titleEl) return;
      const parentTitle = titleEl.textContent.trim();

      const mainMeta = metaList.find((m) => m.title === parentTitle && !m.parent_title);
      if (mainMeta && mainMeta.tag_slug) {
        filterSectionCardsByTag(sec, mainMeta.tag_slug);
      }

      const children = metaList.filter((m) => m.parent_title === parentTitle);
      if (!children.length || sec.querySelector('.ofra-sub-sections-bar')) return;

      const strip = document.createElement('div');
      strip.className = 'ofra-sub-sections-bar';

      const allChip = document.createElement('button');
      allChip.type = 'button';
      allChip.className = 'ofra-sub-section-chip active';
      allChip.textContent = 'الكل';
      allChip.onclick = () => {
        strip.querySelectorAll('.ofra-sub-section-chip').forEach((c) => c.classList.remove('active'));
        allChip.classList.add('active');
        filterSectionCardsByTag(sec, (mainMeta && mainMeta.tag_slug) || '');
      };
      strip.appendChild(allChip);

      children.forEach((sub) => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'ofra-sub-section-chip';
        chip.textContent = sub.title;
        chip.onclick = () => {
          strip.querySelectorAll('.ofra-sub-section-chip').forEach((c) => c.classList.remove('active'));
          chip.classList.add('active');
          filterSectionCardsByTag(sec, sub.tag_slug || sub.title);
        };
        strip.appendChild(chip);
      });

      const headerBlock = titleEl.closest('.section-head') || titleEl;
      headerBlock.insertAdjacentElement('afterend', strip);
    });
  }

  function filterSectionCardsByTag(sec, tagQuery) {
    const q = (tagQuery || '').trim().toLowerCase();
    const cards = sec.querySelectorAll('.prod-card, .product-card, .cat-square-card, [data-product-id]');
    cards.forEach((card) => {
      if (!q) {
        card.style.display = '';
        return;
      }
      const tagsAttr = (card.dataset.tags || card.dataset.tag || '').toLowerCase();
      const textContent = (card.textContent || '').toLowerCase();
      card.style.display = (tagsAttr.includes(q) || textContent.includes(q)) ? '' : 'none';
    });
  }

  function applyTextColorsFromForms() {
    const map = {};
    document.querySelectorAll('input[name^="ofra_"][name$="_text_color"]').forEach((inp) => {
      const k = inp.name.replace(/^ofra_/, '').replace(/_text_color$/, '');
      map[k] = normalizeHex(inp.value) || '#0D0D0F';
    });
    if (Object.keys(map).length > 0) {
      try { localStorage.setItem(STORAGE_KEY_TEXT_COLORS, JSON.stringify(map)); } catch (_) { }
    }
  }

  function convertYerAmount(amountYer, targetCurrency) {
    const rates = getSavedExchangeRates();
    const cur = (targetCurrency || 'YER').toUpperCase();
    const val = Number(amountYer) || 0;
    if (cur === 'SAR' && rates.sar_to_yer > 0) return Number((val / rates.sar_to_yer).toFixed(2));
    if (cur === 'USD' && rates.usd_to_yer > 0) return Number((val / rates.usd_to_yer).toFixed(2));
    return val;
  }

  function runAllEnhancements() {
    if (isRunning) return;
    isRunning = true;
    if (observer) observer.disconnect();
    try {
      sanitizeAllHexInputsInDom();
      enhanceInputs();
      enhanceHomeSectionsFormInAdmin();
      integrateNativeAdminSections();
      renderSubSectionsAndTagFilterInStorefront();
      applyStorefrontMarqueeDirectionAndSpeed();
      applyHeaderStateToDom(null);
    } finally {
      isRunning = false;
      if (observer && document.body) {
        observer.observe(document.body, { childList: true, subtree: true });
      }
    }
  }

  window.OfraExchangeRates = getSavedExchangeRates();
  window.OfraCustomizationPatch = {
    enhanceInputs,
    openColorPicker,
    openFontPicker,
    applyHeaderStateToDom,
    convertYerAmount,
    getSavedExchangeRates,
    restoreNormalAdminSectionOnOtherNavClick,
    applyStorefrontMarqueeDirectionAndSpeed
  };
  window.restoreNormalAdminSectionOnOtherNavClick = restoreNormalAdminSectionOnOtherNavClick;

  let observerTimer = null;
  observer = new MutationObserver(() => {
    if (observerTimer) clearTimeout(observerTimer);
    observerTimer = setTimeout(runAllEnhancements, 200);
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', runAllEnhancements);
  } else {
    runAllEnhancements();
  }
})();
