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
  const STORAGE_KEY_SECTIONS_META = 'ofra_sections_hierarchy_tags_v1';
  const STORAGE_KEY_EXCHANGE_RATES = 'ofra_exchange_rates_yer_v1';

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

  function isHexLikeString(val) {
    if (!val) return false;
    const s = String(val).trim();
    return /^#?[0-9A-Fa-f]{6}#?$/.test(s) || /^#?[0-9A-Fa-f]{3}#?$/.test(s);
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
    eyeBtn.textContent = '🎯 دبوس تحديد اللون من الشاشة';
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

  function findLabelTextForInput(el) {
    if (el.id) {
      const explicit = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      if (explicit) return explicit.textContent || '';
    }
    const parentLabel = el.closest('label');
    if (parentLabel) return parentLabel.textContent || '';
    let prev = el.previousElementSibling;
    if (prev && (prev.tagName === 'LABEL' || prev.tagName === 'SPAN' || prev.tagName === 'DIV')) {
      return prev.textContent || '';
    }
    if (el.parentElement && el.parentElement.previousElementSibling) {
      return el.parentElement.previousElementSibling.textContent || '';
    }
    if (el.parentElement) {
      return el.parentElement.textContent || '';
    }
    return '';
  }

  function enhanceInputs() {
    document.querySelectorAll('input').forEach((el) => {
      const type = (el.type || 'text').toLowerCase();
      if (type !== 'text' && type !== 'search' && type !== '') return;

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

      const isFontField =
        keyName.includes('font') || keyName.includes('خط');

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
        bg_color: normalizeHex(bgEl ? bgEl.value : '#FFFFFF') || '#FFFFFF',
        text_color: normalizeHex(txtEl ? txtEl.value : '#0D0D0F') || '#0D0D0F',
        font_family: (fontEl ? fontEl.value.trim() : 'inherit') || 'inherit'
      };
      try {
        localStorage.setItem(STORAGE_KEY_HEADER, JSON.stringify(state));
      } catch (_) {}
      applyHeaderStateToDom(state);
    }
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
        if (key === 'language') return hay.includes('lang') || hay.includes('لغة') || / (ar|en) /i.test(el.textContent.trim());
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

  /* 2 & 3. Home Sections Hierarchy (Parent / Sub-section) + Tag Filter Field in Admin */
  function getSavedSectionsMeta() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY_SECTIONS_META) || '[]');
    } catch (_) {
      return [];
    }
  }

  function saveSectionsMeta(list) {
    try {
      localStorage.setItem(STORAGE_KEY_SECTIONS_META, JSON.stringify(list));
    } catch (_) {}
  }

  function enhanceHomeSectionsFormInAdmin() {
    const headings = Array.from(document.querySelectorAll('h1, h2, h3, h4, div'));
    const targetHeader = headings.find((el) =>
      (el.textContent || '').trim().includes('إضافة / تعديل قسم في الصفحة الرئيسية')
    );
    if (!targetHeader) return;

    const formContainer = targetHeader.closest('form, .card, .panel, section') || targetHeader.parentElement;
    if (!formContainer || formContainer.dataset.ofraHierarchyTagAdded) return;
    formContainer.dataset.ofraHierarchyTagAdded = '1';

    const extraGrid = document.createElement('div');
    extraGrid.className = 'ofra-admin-extra-fields';

    // Field 1: Parent Section Selector (رئيسي أو قسم فرعي تابع لقسم رئيسي)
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
      const tableTitles = Array.from(document.querySelectorAll('table td, .section-list-item, .list-group-item'))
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

    // Field 2: Product Tag Filter Field (ربط الوسم بالقسم)
    const tagBox = document.createElement('div');
    const tagLabel = document.createElement('label');
    tagLabel.textContent = 'ربط الوسم بالقسم (Tag - لعرض كل منتجات الوسم)';
    const tagInput = document.createElement('input');
    tagInput.type = 'text';
    tagInput.name = 'ofra_section_tag_slug';
    tagInput.placeholder = 'مثال: عروض_الصيف أو الأكثر_مبيعاً أو new_arrival';

    tagBox.appendChild(tagLabel);
    tagBox.appendChild(tagInput);

    extraGrid.appendChild(parentBox);
    extraGrid.appendChild(tagBox);

    const saveBtn = Array.from(formContainer.querySelectorAll('button')).find((b) =>
      (b.textContent || '').includes('حفظ القسم')
    );
    if (saveBtn && saveBtn.parentElement) {
      formContainer.insertBefore(extraGrid, saveBtn.parentElement);
      saveBtn.addEventListener('click', () => {
        const titleInp = formContainer.querySelector('input[type="text"]');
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
    } else {
      formContainer.appendChild(extraGrid);
    }
  }

  /* Storefront: Render horizontal swipeable sub-sections strip under parent section & filter by tag */
  function renderSubSectionsAndTagFilterInStorefront() {
    const metaList = getSavedSectionsMeta();
    if (!metaList.length) return;

    const sections = Array.from(document.querySelectorAll('section, .home-section, .store-section, [data-section-type]'));
    sections.forEach((sec) => {
      const titleEl = sec.querySelector('h1, h2, h3, .section-title, .title');
      if (!titleEl) return;
      const parentTitle = titleEl.textContent.trim();

      // Apply tag filter on main section if configured
      const mainMeta = metaList.find((m) => m.title === parentTitle && !m.parent_title);
      if (mainMeta && mainMeta.tag_slug) {
        filterSectionCardsByTag(sec, mainMeta.tag_slug);
      }

      // Check if this parent section has sub-sections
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

      const headerBlock = titleEl.closest('.section-header, .header-row') || titleEl;
      headerBlock.insertAdjacentElement('afterend', strip);
    });
  }

  function filterSectionCardsByTag(sec, tagQuery) {
    const q = (tagQuery || '').trim().toLowerCase();
    const cards = sec.querySelectorAll('.product-card, .card, .item, li, [data-product-id]');
    cards.forEach((card) => {
      if (!q) {
        card.style.display = '';
        return;
      }
      const tagsAttr = (card.dataset.tags || card.dataset.tag || '').toLowerCase();
      const textContent = (card.textContent || '').toLowerCase();
      if (tagsAttr.includes(q) || textContent.includes(q)) {
        card.style.display = '';
      } else {
        card.style.display = 'none';
      }
    });
  }

  /* 4. Exchange Rate Section in Admin (SAR -> YER, USD -> YER) */
  function getSavedExchangeRates() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY_EXCHANGE_RATES) || 'null') || {
        base_currency: 'YER',
        sar_to_yer: 140,
        usd_to_yer: 530
      };
    } catch (_) {
      return { base_currency: 'YER', sar_to_yer: 140, usd_to_yer: 530 };
    }
  }

  function ensureExchangeRateSectionInAdmin() {
    const identityHeading = Array.from(document.querySelectorAll('h1, h2, h3, h4, div')).find((el) =>
      (el.textContent || '').includes('التحكم في الأزرار والأيقونات والخطوط') ||
      (el.textContent || '').includes('الهوية والتذييل والسياسات')
    );
    if (!identityHeading) return;

    const host = identityHeading.closest('.card, .panel, section, main') || identityHeading.parentElement;
    if (!host || document.getElementById('ofra-exchange-rates-section')) return;

    const saved = getSavedExchangeRates();
    const box = document.createElement('div');
    box.id = 'ofra-exchange-rates-section';
    box.className = 'ofra-exchange-card';
    box.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
        <h3 style="margin:0;font-size:16px;font-weight:800;color:#0d0d0f;">سعر الصرف (العملة الرئيسية: الريال اليمني YER)</h3>
        <span style="font-size:12px;color:#8c6239;font-weight:700;">تحديث فوري لأسعار الصرف المتغيرة مقابل الريال اليمني</span>
      </div>
      <div class="ofra-exchange-grid">
        <div>
          <label style="display:block;font-size:13px;font-weight:700;margin-bottom:4px;">الريال السعودي (SAR) = كم ريال يمني</label>
          <input type="number" step="0.01" min="0" id="ofra-rate-sar-yer" value="${saved.sar_to_yer}" placeholder="مثال: 140" style="width:100%;padding:8px 10px;border-radius:8px;border:1px solid #c6a15b;" />
        </div>
        <div>
          <label style="display:block;font-size:13px;font-weight:700;margin-bottom:4px;">الدولار الأمريكي (USD) = كم ريال يمني</label>
          <input type="number" step="0.01" min="0" id="ofra-rate-usd-yer" value="${saved.usd_to_yer}" placeholder="مثال: 530" style="width:100%;padding:8px 10px;border-radius:8px;border:1px solid #c6a15b;" />
        </div>
      </div>
      <div style="margin-top:12px;display:flex;align-items:center;gap:10px;">
        <button type="button" id="ofra-save-exchange-rates-btn" style="padding:8px 18px;border-radius:8px;background:#c6a15b;color:#000;font-weight:800;border:none;cursor:pointer;">حفظ أسعار الصرف</button>
        <span id="ofra-exchange-save-msg" style="font-size:12px;font-weight:700;color:#1e7e5a;"></span>
      </div>
    `;

    host.prepend(box);

    const saveBtn = document.getElementById('ofra-save-exchange-rates-btn');
    saveBtn.onclick = () => {
      const sarVal = parseFloat(document.getElementById('ofra-rate-sar-yer').value) || 0;
      const usdVal = parseFloat(document.getElementById('ofra-rate-usd-yer').value) || 0;
      const payload = {
        base_currency: 'YER',
        sar_to_yer: sarVal,
        usd_to_yer: usdVal,
        updated_at: new Date().toISOString()
      };
      try {
        localStorage.setItem(STORAGE_KEY_EXCHANGE_RATES, JSON.stringify(payload));
      } catch (_) {}
      window.OfraExchangeRates = payload;
      const msg = document.getElementById('ofra-exchange-save-msg');
      if (msg) msg.textContent = `تم الحفظ: 1 ريال سعودي = ${sarVal} ر.ي | 1 دولار = ${usdVal} ر.ي`;
    };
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

  function convertYerAmount(amountYer, targetCurrency) {
    const rates = getSavedExchangeRates();
    const cur = (targetCurrency || 'YER').toUpperCase();
    const val = Number(amountYer) || 0;
    if (cur === 'SAR' && rates.sar_to_yer > 0) {
      return Number((val / rates.sar_to_yer).toFixed(2));
    }
    if (cur === 'USD' && rates.usd_to_yer > 0) {
      return Number((val / rates.usd_to_yer).toFixed(2));
    }
    return val;
  }

  function runAllEnhancements() {
    enhanceInputs();
    enhanceHomeSectionsFormInAdmin();
    ensureExchangeRateSectionInAdmin();
    renderSubSectionsAndTagFilterInStorefront();
    applyHeaderStateToDom(null);
    applySectionDisplayModesUniversal();
    const settingsPanel = document.querySelector(
      '#header-icons-customizer, [data-ofra-header-customizer]'
    );
    if (settingsPanel) buildHeaderCustomizerPanel(settingsPanel);
  }

  window.OfraExchangeRates = getSavedExchangeRates();
  window.OfraCustomizationPatch = {
    enhanceInputs,
    buildHeaderCustomizerPanel,
    openColorPicker,
    openFontPicker,
    applyHeaderStateToDom,
    applySectionDisplayModesUniversal,
    convertYerAmount,
    getSavedExchangeRates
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


(function attachOfraAdminV4Customizers() {
  const HEADER_ITEMS = [
    { key: 'menu', label: 'أيقونة القائمة' },
    { key: 'lang', label: 'أيقونة تحويل اللغة' },
    { key: 'home', label: 'أيقونة الرئيسية' },
    { key: 'currency', label: 'أيقونة تحويل العملة' },
    { key: 'account', label: 'أيقونة حساب العميل' },
    { key: 'cart', label: 'أيقونة السلة' },
    { key: 'search_icon', label: 'أيقونة البحث' },
  ];

  const FONT_OPTIONS = [
    'Cairo',
    'Tajawal',
    'Almarai',
    'IBM Plex Sans Arabic',
    'Noto Kufi Arabic',
    'Amiri',
    'Playfair Display',
    'Montserrat',
  ];

  function ensureHeaderSearchCustomizerPanel() {
    if (document.getElementById('ofraHeaderSearchCustomizerPanel')) return;
    const anchor =
      document.getElementById('header-icons-customizer') ||
      document.getElementById('s_logo_url')?.closest('section, .card, .panel, form, div') ||
      document.getElementById('tab-settings');
    if (!anchor) return;

    const panel = document.createElement('div');
    panel.id = 'ofraHeaderSearchCustomizerPanel';
    panel.style.cssText =
      'margin:14px 0;padding:14px;border:1px solid #e3d6b8;border-radius:12px;background:#fffdf8';
    panel.innerHTML = `
      <div style="font-weight:800;font-size:14px;margin-bottom:10px;color:#111">
        تخصيص أيقونات رأس المتجر ومربع البحث
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:10px">
        ${HEADER_ITEMS.map(
          (item) => `
          <div style="border:1px solid #eee;border-radius:10px;padding:8px;background:#fff">
            <div style="font-size:12.5px;font-weight:700;margin-bottom:6px">${item.label}</div>
            <input type="text" name="header_icon_${item.key}_url" placeholder="رابط أو صورة الأيقونة" style="width:100%;margin-bottom:6px;padding:6px 8px;border:1px solid #ddd;border-radius:7px" />
            <input type="text" name="header_icon_${item.key}_color" placeholder="لون الأيقونة (#111111)" style="width:100%;padding:6px 8px;border:1px solid #ddd;border-radius:7px" />
          </div>
        `
        ).join('')}
        <div style="border:1px solid #eee;border-radius:10px;padding:8px;background:#fff">
          <div style="font-size:12.5px;font-weight:700;margin-bottom:6px">مربع البحث</div>
          <input type="text" name="search_box_bg" placeholder="لون خلفية مربع البحث" style="width:100%;margin-bottom:6px;padding:6px 8px;border:1px solid #ddd;border-radius:7px" />
          <input type="text" name="search_box_text" placeholder="لون نص مربع البحث" style="width:100%;margin-bottom:6px;padding:6px 8px;border:1px solid #ddd;border-radius:7px" />
          <input type="text" name="search_box_font" placeholder="خط مربع البحث (Cairo)" style="width:100%;padding:6px 8px;border:1px solid #ddd;border-radius:7px" />
        </div>
      </div>
    `;
    anchor.appendChild(panel);
  }

  function ensureProductTypoFields() {
    if (document.getElementById('p_text_color') && document.getElementById('p_font_family')) return;
    const nameEl = document.getElementById('p_name_ar') || document.getElementById('p_title_ar');
    const anchor = nameEl ? nameEl.closest('div') || nameEl.parentElement : null;
    if (!anchor || !anchor.parentElement) return;

    const cWrap = document.createElement('div');
    cWrap.innerHTML = `<label for="p_text_color">لون نص المنتج</label><input id="p_text_color" type="text" placeholder="#111111" />`;
    const fWrap = document.createElement('div');
    fWrap.innerHTML = `<label for="p_font_family">خط المنتج</label><input id="p_font_family" type="text" placeholder="Cairo" />`;

    anchor.insertAdjacentElement('afterend', cWrap);
    cWrap.insertAdjacentElement('afterend', fWrap);
  }

  function enhanceFontInputsWithTester() {
    const fontSelectors = [
      'input[id*="font"]',
      'input[name*="font"]',
      '#hs_font_family',
      '#b_font_family',
      '#p_font_family',
    ];
    document.querySelectorAll(fontSelectors.join(',')).forEach((inp) => {
      if (inp.dataset.ofraFontEnhanced === '1') return;
      inp.dataset.ofraFontEnhanced = '1';

      const wrap = document.createElement('div');
      wrap.className = 'ofra-typo-preview-box';

      const sel = document.createElement('select');
      sel.style.cssText = 'width:100%;padding:5px 8px;margin-bottom:6px;border:1px solid #ddd;border-radius:6px;font-family:inherit';
      sel.innerHTML =
        '<option value="">-- اختر خطاً جاهزاً --</option>' +
        FONT_OPTIONS.map((f) => `<option value="${f}">${f}</option>`).join('');

      const testInput = document.createElement('input');
      testInput.type = 'text';
      testInput.placeholder = 'اكتب نصاً هنا لاختبار شكل الخط مباشرة...';
      testInput.value = 'أوفرا ستور - تجربة الخط والعرض OFRA Store';
      testInput.style.cssText = 'width:100%;padding:5px 8px;margin-bottom:6px;border:1px solid #ddd;border-radius:6px';

      const sample = document.createElement('div');
      sample.textContent = testInput.value;

      const syncFont = () => {
        const chosenFont = (inp.value || sel.value || 'Cairo').trim();
        sample.style.fontFamily = `'${chosenFont}', sans-serif`;
        sample.textContent = testInput.value || 'أوفرا ستور - تجربة الخط';
      };

      sel.addEventListener('change', () => {
        if (sel.value) {
          inp.value = sel.value;
          inp.dispatchEvent(new Event('input', { bubbles: true }));
          inp.dispatchEvent(new Event('change', { bubbles: true }));
        }
        syncFont();
      });
      testInput.addEventListener('input', syncFont);
      inp.addEventListener('input', syncFont);

      wrap.appendChild(sel);
      wrap.appendChild(testInput);
      wrap.appendChild(sample);
      inp.insertAdjacentElement('afterend', wrap);
      syncFont();
    });
  }

  function enhanceColorInputsWithEyedropper() {
    const colorSelectors = [
      'input[id*="color"]',
      'input[name*="color"]',
      'input[name*="bg"]',
      '#hs_text_color',
      '#b_text_color',
      '#p_text_color',
    ];
    document.querySelectorAll(colorSelectors.join(',')).forEach((inp) => {
      if (inp.type === 'color' || inp.dataset.ofraColorEnhanced === '1') return;
      inp.dataset.ofraColorEnhanced = '1';

      const row = document.createElement('div');
      row.className = 'ofra-color-picker-row';

      const nativePicker = document.createElement('input');
      nativePicker.type = 'color';
      nativePicker.value = /^#[0-9a-fA-F]{6}$/.test(inp.value.trim()) ? inp.value.trim() : '#111111';
      nativePicker.addEventListener('input', () => {
        inp.value = nativePicker.value;
        inp.dispatchEvent(new Event('input', { bubbles: true }));
        inp.dispatchEvent(new Event('change', { bubbles: true }));
      });

      row.appendChild(nativePicker);

      if (window.EyeDropper) {
        const dropperBtn = document.createElement('button');
        dropperBtn.type = 'button';
        dropperBtn.textContent = 'قطّارة لون';
        dropperBtn.style.cssText =
          'padding:4px 9px;border:1px solid #d4af37;background:#fff;color:#111;border-radius:6px;font-size:11.5px;font-weight:700;cursor:pointer';
        dropperBtn.addEventListener('click', async () => {
          try {
            const eyeDropper = new window.EyeDropper();
            const res = await eyeDropper.open();
            if (res && res.sRGBHex) {
              inp.value = res.sRGBHex;
              nativePicker.value = res.sRGBHex;
              inp.dispatchEvent(new Event('input', { bubbles: true }));
              inp.dispatchEvent(new Event('change', { bubbles: true }));
            }
          } catch (_) {}
        });
        row.appendChild(dropperBtn);
      }

      inp.insertAdjacentElement('afterend', row);
    });
  }

  function runAll() {
    ensureHeaderSearchCustomizerPanel();
    ensureProductTypoFields();
    enhanceFontInputsWithTester();
    enhanceColorInputsWithEyedropper();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', runAll);
  } else {
    runAll();
  }
  setInterval(runAll, 1500);
})();
