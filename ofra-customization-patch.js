(function () {
  const PALETTE_COLUMNS = [
    '#000000', '#0D0D0F', '#1A1A1E', '#3A3A42', '#6E6D73', '#FFFFFF',
    '#D4AF37', '#C6A15B', '#E3C78D', '#8C6239', '#5A3E1B', '#F8F7F4',
    '#1E7E5A', '#14533B', '#B83232', '#7F1D1D', '#1D4ED8', '#6D28D9'
  ];

  const FONT_OPTIONS = [
    { label: 'افتراضي المتجر (Inherit)', value: 'inherit' },
    { label: 'Cairo (كايرو)', value: "'Cairo', sans-serif" },
    { label: 'Tajawal (تجوال)', value: "'Tajawal', sans-serif" },
    { label: 'IBM Plex Sans Arabic', value: "'IBM Plex Sans Arabic', sans-serif" },
    { label: 'Almarai (المراعي)', value: "'Almarai', sans-serif" },
    { label: 'Playfair Display (كلاسيكي)', value: "'Playfair Display', serif" }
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

  let activePopover = null;

  function normalizeHex(val) {
    if (!val) return '';
    let s = String(val).trim();
    if (s.endsWith('#') && !s.startsWith('#')) {
      s = '#' + s.slice(0, -1);
    }
    if (/^[0-9A-Fa-f]{6}$/.test(s)) {
      s = '#' + s;
    }
    return s;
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
    const top = Math.min(window.innerHeight - 310, rect.bottom + 6);
    const left = Math.max(12, Math.min(window.innerWidth - 332, rect.left));
    popover.style.top = `${Math.max(12, top)}px`;
    popover.style.left = `${left}px`;
  }

  function openColorPicker(inputEl) {
    closePopover();
    const popover = document.createElement('div');
    popover.className = 'ofra-picker-popover';

    const header = document.createElement('div');
    header.className = 'ofra-picker-header';
    header.innerHTML = '<span>منتقي الألوان ودبوس التحديد</span>';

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
        inputEl.value = hex;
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
    colorInput.value = /^#[0-9A-Fa-f]{6}$/.test(normalizedCurrent)
      ? normalizedCurrent
      : '#D4AF37';

    const eyeBtn = document.createElement('button');
    eyeBtn.type = 'button';
    eyeBtn.textContent = '🎯 دبوس تحديد اللون';
    eyeBtn.style.cssText =
      'flex:1;padding:7px;border-radius:6px;background:#c6a15b;color:#000;font-weight:700;border:none;cursor:pointer;';

    eyeBtn.onclick = async () => {
      if (window.EyeDropper) {
        try {
          const dropper = new window.EyeDropper();
          const res = await dropper.open();
          if (res && res.sRGBHex) {
            inputEl.value = res.sRGBHex;
            colorInput.value = res.sRGBHex;
            inputEl.dispatchEvent(new Event('input', { bubbles: true }));
            inputEl.dispatchEvent(new Event('change', { bubbles: true }));
          }
        } catch (_) {}
      } else {
        colorInput.click();
      }
    };

    colorInput.oninput = () => {
      inputEl.value = colorInput.value;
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
    select.style.cssText =
      'width:100%;padding:7px;border-radius:6px;background:#1b1b20;color:#fff;border:1px solid #c6a15b;margin-bottom:8px;';

    FONT_OPTIONS.forEach((opt) => {
      const option = document.createElement('option');
      option.value = opt.value;
      option.textContent = opt.label;
      if (inputEl.value === opt.value) option.selected = true;
      select.appendChild(option);
    });

    const previewBox = document.createElement('div');
    previewBox.className = 'ofra-font-test-box';

    const sampleText = document.createElement('div');
    sampleText.textContent = 'أوفرا ستور - عطور وبخور وعناية فاخرة';
    sampleText.style.fontFamily = inputEl.value || 'inherit';
    sampleText.style.fontSize = '15px';

    const testField = document.createElement('input');
    testField.type = 'text';
    testField.className = 'ofra-font-test-input';
    testField.placeholder = 'اكتب هنا لاختبار الخط مباشرة...';
    testField.oninput = () => {
      sampleText.textContent =
        testField.value.trim() || 'أوفرا ستور - عطور وبخور وعناية فاخرة';
    };

    const applyBtn = document.createElement('button');
    applyBtn.type = 'button';
    applyBtn.textContent = 'اعتماد الخط المختار';
    applyBtn.style.cssText =
      'margin-top:8px;width:100%;padding:7px;border-radius:6px;background:#c6a15b;color:#000;font-weight:700;border:none;cursor:pointer;';

    select.onchange = () => {
      sampleText.style.fontFamily = select.value;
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

  function getSupabaseConfig() {
    const urlInput = document.querySelector('input[placeholder*="supabase.co"], input[id*="supabase-url"], input[name*="supabase_url"]');
    const keyInput = document.querySelector('input[type="password"], input[id*="supabase-key"], input[name*="supabase_anon_key"]');
    const bucketInput = document.querySelector('input[value="store-media"], input[id*="bucket"], input[name*="bucket"]');
    const url = (urlInput && urlInput.value.trim()) || localStorage.getItem('ofra_supabase_url') || localStorage.getItem('supabase_url') || '';
    const key = (keyInput && keyInput.value.trim()) || localStorage.getItem('ofra_supabase_anon_key') || localStorage.getItem('supabase_anon_key') || '';
    const bucket = (bucketInput && bucketInput.value.trim()) || 'store-media';
    return { url: url.replace(/\/+$/, ''), key, bucket };
  }

  async function uploadFileToSupabaseOrDataUrl(file, folder) {
    const cfg = getSupabaseConfig();
    const safeName = `${folder}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    if (cfg.url && cfg.key) {
      const uploadEndpoint = `${cfg.url}/storage/v1/object/${cfg.bucket}/${safeName}`;
      const res = await fetch(uploadEndpoint, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${cfg.key}`,
          'apikey': cfg.key,
          'Content-Type': file.type || 'application/octet-stream',
          'x-upsert': 'true'
        },
        body: file
      });
      if (res.ok) {
        return `${cfg.url}/storage/v1/object/public/${cfg.bucket}/${safeName}`;
      }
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
      state.icons[item.key] = {
        color: normalizeHex(colorEl ? colorEl.value : '#D4AF37') || '#D4AF37',
        image_url: (imgEl ? imgEl.value.trim() : '') || ''
      };
    });
    const bgEl = document.querySelector('[name="search_box_bg_color"]');
    const txtEl = document.querySelector('[name="search_box_text_color"]');
    const fontEl = document.querySelector('[name="search_box_font_family"]');
    state.searchBox = {
      bg_color: normalizeHex(bgEl ? bgEl.value : '#FFFFFF') || '#FFFFFF',
      text_color: normalizeHex(txtEl ? txtEl.value : '#0D0D0F') || '#0D0D0F',
      font_family: (fontEl ? fontEl.value.trim() : 'inherit') || 'inherit'
    };
    try {
      localStorage.setItem(STORAGE_KEY_HEADER, JSON.stringify(state));
    } catch (_) {}
    applyHeaderStateToDom(state);
  }

  function applyHeaderStateToDom(state) {
    if (!state) {
      try {
        state = JSON.parse(localStorage.getItem(STORAGE_KEY_HEADER) || 'null');
      } catch (_) {
        state = null;
      }
    }
    if (!state) return;

    const headerRoot = document.querySelector('header, .header, .top-header, .store-header, nav');
    if (!headerRoot) return;

    if (state.searchBox) {
      const searchInputs = headerRoot.querySelectorAll('input[type="search"], input[placeholder*="بحث"], input[placeholder*="Search"], .search-input');
      searchInputs.forEach((inp) => {
        if (state.searchBox.bg_color) inp.style.backgroundColor = state.searchBox.bg_color;
        if (state.searchBox.text_color) inp.style.color = state.searchBox.text_color;
        if (state.searchBox.font_family && state.searchBox.font_family !== 'inherit') {
          inp.style.fontFamily = state.searchBox.font_family;
        }
      });
    }

    if (!state.icons) return;
    const candidates = Array.from(headerRoot.querySelectorAll('button, a, .icon-btn, .header-icon, [data-icon]'));

    Object.entries(state.icons).forEach(([key, cfg]) => {
      if (!cfg) return;
      const color = normalizeHex(cfg.color);
      const imgUrl = (cfg.image_url || '').trim();
      const isValidUrlOrData = imgUrl.startsWith('http://') || imgUrl.startsWith('https://') || imgUrl.startsWith('data:image/') || imgUrl.startsWith('./') || imgUrl.startsWith('/');

      const matched = candidates.filter((el) => {
        const hay = `${el.id || ''} ${el.className || ''} ${el.getAttribute('aria-label') || ''} ${el.getAttribute('data-icon') || ''} ${el.textContent || ''}`.toLowerCase();
        if (key === 'menu') return hay.includes('menu') || hay.includes('قائمة') || el.textContent.trim() === '☰';
        if (key === 'language') return hay.includes('lang') || hay.includes('لغة') || /(ar|en)/i.test(el.textContent.trim());
        if (key === 'home') return hay.includes('home') || hay.includes('رئيسي') || hay.includes('🏠');
        if (key === 'currency') return hay.includes('curr') || hay.includes('عملة') || hay.includes('yer') || hay.includes('sar') || hay.includes('usd');
        if (key === 'account') return hay.includes('account') || hay.includes('user') || hay.includes('حساب') || hay.includes('👤');
        if (key === 'cart') return hay.includes('cart') || hay.includes('سلة') || hay.includes('🛒');
        if (key === 'search') return hay.includes('search') || hay.includes('بحث') || hay.includes('🔍');
        return false;
      });

      matched.forEach((el) => {
        if (color) {
          el.style.color = color;
          el.querySelectorAll('svg, i, span').forEach((child) => {
            if (!child.classList || !child.classList.contains('ofra-custom-header-img')) {
              child.style.color = color;
              if (child.tagName === 'SVG') child.style.stroke = color;
            }
          });
        }
        if (isValidUrlOrData) {
          let img = el.querySelector('img.ofra-custom-header-img');
          if (!img) {
            img = document.createElement('img');
            img.className = 'ofra-custom-header-img';
            img.alt = key;
            el.prepend(img);
          }
          img.src = imgUrl;
          el.querySelectorAll('svg').forEach((svg) => { svg.style.display = 'none'; });
        }
      });
    });
  }

  function enhanceInputs() {
    document.querySelectorAll('input, select').forEach((el) => {
      const keyName = `${el.name || ''} ${el.id || ''} ${el.dataset.field || ''}`.toLowerCase();
      const isColorField =
        keyName.includes('color') || keyName.includes('لون');
      const isFontField =
        keyName.includes('font') || keyName.includes('خط');

      if (isColorField && !el.dataset.ofraColorField) {
        el.dataset.ofraColorField = '1';
        el.readOnly = true;
        el.style.cursor = 'pointer';
        el.addEventListener('click', () => openColorPicker(el));
        el.addEventListener('change', () => {
          el.value = normalizeHex(el.value);
          persistHeaderState();
          applyTextColorsFromForms();
        });
      } else if (isFontField && !el.dataset.ofraFontField) {
        el.dataset.ofraFontField = '1';
        el.readOnly = true;
        el.style.cursor = 'pointer';
        el.addEventListener('click', () => openFontPicker(el));
        el.addEventListener('change', persistHeaderState);
      }
    });
  }

  function buildHeaderCustomizerPanel(targetContainer) {
    if (!targetContainer || targetContainer.dataset.ofraHeaderBuilt) return;
    targetContainer.dataset.ofraHeaderBuilt = '1';

    let saved = null;
    try {
      saved = JSON.parse(localStorage.getItem(STORAGE_KEY_HEADER) || 'null');
    } catch (_) {}

    const wrapper = document.createElement('div');
    wrapper.className = 'ofra-customizer-card';
    wrapper.innerHTML =
      '<h4 style="margin:0 0 8px;color:#e3c78d;">أيقونات رأس المتجر ومربع البحث (رفع مباشر من الجهاز)</h4>';

    const grid = document.createElement('div');
    grid.className = 'ofra-customizer-grid';

    HEADER_ITEMS.forEach((item) => {
      const savedIcon = (saved && saved.icons && saved.icons[item.key]) || {};
      const card = document.createElement('div');
      card.className = 'ofra-customizer-card';

      const titleDiv = document.createElement('div');
      titleDiv.style.cssText = 'font-weight:700;margin-bottom:6px;';
      titleDiv.textContent = item.label;

      const colorLbl = document.createElement('label');
      colorLbl.style.cssText = 'display:block;font-size:12px;';
      colorLbl.textContent = 'لون الأيقونة';

      const colorInp = document.createElement('input');
      colorInp.type = 'text';
      colorInp.name = `header_icon_${item.key}_color`;
      colorInp.value = savedIcon.color || '#D4AF37';
      colorInp.style.cssText = 'width:100%;margin-bottom:6px;';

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
      if (savedIcon.image_url) statusDiv.textContent = 'تم تحديد صورة للأيقونة';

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
        } catch (err) {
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
      <div style="font-weight:700;margin-bottom:6px;">إعدادات مربع البحث</div>
      <label style="display:block;font-size:12px;">لون خلفية مربع البحث</label>
      <input type="text" name="search_box_bg_color" value="${sb.bg_color || '#FFFFFF'}" style="width:100%;margin-bottom:6px;" />
      <label style="display:block;font-size:12px;">لون نص مربع البحث</label>
      <input type="text" name="search_box_text_color" value="${sb.text_color || '#0D0D0F'}" style="width:100%;margin-bottom:6px;" />
      <label style="display:block;font-size:12px;">خط مربع البحث</label>
      <input type="text" name="search_box_font_family" value="${sb.font_family || 'inherit'}" style="width:100%;" />
    `;
    grid.appendChild(searchBoxCard);

    wrapper.appendChild(grid);
    targetContainer.appendChild(wrapper);
    enhanceInputs();
    persistHeaderState();
  }

  function ensureTextColorFieldsInAdmin() {
    const forms = Array.from(document.querySelectorAll('form, .card, .panel, [class*="editor"], [class*="form"]'));
    forms.forEach((container) => {
      if (container.dataset.ofraTextColorAdded) return;
      const txt = (container.textContent || '');
      const isSection = txt.includes('عنوان القسم') || txt.includes('أقسام الواجهة');
      const isCategory = txt.includes('اسم الفئة') || txt.includes('الفئات والترتيب');
      const isBrand = txt.includes('اسم البرند') || txt.includes('البرندات');
      const isBanner = txt.includes('عنوان البانر') || txt.includes('البانرات');

      if (!isSection && !isCategory && !isBrand && !isBanner) return;
      if (container.querySelector('input[name*="text_color"], input[name*="لون_النص"]')) return;

      container.dataset.ofraTextColorAdded = '1';
      let scopeKey = 'section';
      let labelText = 'لون نص عنوان القسم';
      if (isCategory) { scopeKey = 'category'; labelText = 'لون نص عنوان الفئة'; }
      else if (isBrand) { scopeKey = 'brand'; labelText = 'لون نص عنوان البرند'; }
      else if (isBanner) { scopeKey = 'banner'; labelText = 'لون عنوان البانر'; }

      const box = document.createElement('div');
      box.style.cssText = 'margin:8px 0;display:flex;flex-direction:column;gap:4px;';
      const lbl = document.createElement('label');
      lbl.style.cssText = 'font-size:12px;font-weight:700;';
      lbl.textContent = labelText;

      const inp = document.createElement('input');
      inp.type = 'text';
      inp.name = `ofra_${scopeKey}_text_color`;
      inp.dataset.field = 'text_color';
      inp.value = '#0D0D0F';
      inp.style.cssText = 'padding:7px;border-radius:6px;border:1px solid #c6a15b;';

      box.appendChild(lbl);
      box.appendChild(inp);

      const submitBtn = container.querySelector('button[type="submit"], button');
      if (submitBtn && submitBtn.parentElement) {
        submitBtn.parentElement.insertBefore(box, submitBtn);
      } else {
        container.appendChild(box);
      }
      enhanceInputs();
    });
  }

  function applyTextColorsFromForms() {
    const map = {};
    document.querySelectorAll('input[name^="ofra_"][name$="_text_color"]').forEach((inp) => {
      const k = inp.name.replace(/^ofra_/, '').replace(/_text_color$/, '');
      map[k] = normalizeHex(inp.value) || '#0D0D0F';
    });
    if (Object.keys(map).length > 0) {
      try { localStorage.setItem(STORAGE_KEY_TEXT_COLORS, JSON.stringify(map)); } catch (_) {}
    }
  }

  function applySectionDisplayModesUniversal() {
    let savedMap = {};
    try {
      savedMap = JSON.parse(localStorage.getItem('ofra_section_layouts_v1') || '{}');
    } catch (_) {}

    document.querySelectorAll('select').forEach((sel) => {
      const combined = `${sel.name || ''} ${sel.id || ''} ${sel.parentElement ? sel.parentElement.textContent : ''}`.toLowerCase();
      if (combined.includes('طريقة عرض') || combined.includes('layout') || combined.includes('display')) {
        if (!sel.dataset.ofraLayoutHooked) {
          sel.dataset.ofraLayoutHooked = '1';
          sel.addEventListener('change', () => {
            const secTitleEl = sel.closest('form, .section-item, tr, .card')?.querySelector('input[name*="title"], .section-title');
            const secKey = (secTitleEl && (secTitleEl.value || secTitleEl.textContent)) || 'default';
            savedMap[secKey.trim()] = sel.value;
            try { localStorage.setItem('ofra_section_layouts_v1', JSON.stringify(savedMap)); } catch (_) {}
            applySectionDisplayModesUniversal();
          });
        }
      }
    });

    const sections = document.querySelectorAll('section, .home-section, .store-section, [data-section-type]');
    sections.forEach((sec, idx) => {
      const titleEl = sec.querySelector('h1, h2, h3, .section-title, .title');
      const secKey = (titleEl && titleEl.textContent.trim()) || sec.dataset.sectionTitle || `section_${idx}`;
      const rawMode = (sec.dataset.layoutMode || sec.dataset.displayMode || savedMap[secKey] || '').toLowerCase();
      if (!rawMode) return;

      const containers = sec.querySelectorAll('.products-grid, .categories-grid, .brands-grid, .banners-grid, .grid, .items-list, .carousel, .slider, .row, ul');
      const targets = containers.length ? Array.from(containers) : [sec.lastElementChild].filter(Boolean);

      targets.forEach((cont) => {
        cont.classList.remove('ofra-layout-grid', 'ofra-layout-scroll', 'ofra-layout-marquee');
        if (rawMode.includes('grid') || rawMode.includes('صفوف') || rawMode.includes('أعمدة') || rawMode.includes('شبكة')) {
          cont.classList.add('ofra-layout-grid');
        } else if (rawMode.includes('scroll') || rawMode.includes('سحب') || rawMode.includes('أفقي')) {
          cont.classList.add('ofra-layout-scroll');
        } else if (rawMode.includes('marquee') || rawMode.includes('متحرك') || rawMode.includes('شريط')) {
          cont.classList.add('ofra-layout-marquee');
        }
      });
    });
  }

  function runAllEnhancements() {
    enhanceInputs();
    ensureTextColorFieldsInAdmin();
    applyHeaderStateToDom(null);
    applySectionDisplayModesUniversal();
    const settingsPanel = document.querySelector(
      '#header-icons-customizer, [data-ofra-header-customizer]'
    );
    if (settingsPanel) buildHeaderCustomizerPanel(settingsPanel);
  }

  window.OfraCustomizationPatch = {
    enhanceInputs,
    buildHeaderCustomizerPanel,
    openColorPicker,
    openFontPicker,
    applyHeaderStateToDom,
    applySectionDisplayModesUniversal
  };

  const observer = new MutationObserver(() => {
    runAllEnhancements();
  });

  document.addEventListener('DOMContentLoaded', () => {
    runAllEnhancements();
    if (document.body) {
      observer.observe(document.body, { childList: true, subtree: true });
    }
  });
})();
