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

  let activePopover = null;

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
    const top = Math.min(window.innerHeight - 300, rect.bottom + 6);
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

    const colorInput = document.createElement('input');
    colorInput.type = 'color';
    colorInput.value = /^#[0-9A-Fa-f]{6}$/.test(inputEl.value.trim())
      ? inputEl.value.trim()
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
      } else if (isFontField && !el.dataset.ofraFontField) {
        el.dataset.ofraFontField = '1';
        el.readOnly = true;
        el.style.cursor = 'pointer';
        el.addEventListener('click', () => openFontPicker(el));
      }
    });
  }

  function buildHeaderCustomizerPanel(targetContainer) {
    if (!targetContainer || targetContainer.dataset.ofraHeaderBuilt) return;
    targetContainer.dataset.ofraHeaderBuilt = '1';

    const wrapper = document.createElement('div');
    wrapper.className = 'ofra-customizer-card';
    wrapper.innerHTML =
      '<h4 style="margin:0 0 8px;color:#e3c78d;">أيقونات رأس المتجر ومربع البحث</h4>';

    const grid = document.createElement('div');
    grid.className = 'ofra-customizer-grid';

    HEADER_ITEMS.forEach((item) => {
      const card = document.createElement('div');
      card.className = 'ofra-customizer-card';
      card.innerHTML = `
        <div style="font-weight:700;margin-bottom:6px;">${item.label}</div>
        <label style="display:block;font-size:12px;">لون الأيقونة</label>
        <input type="text" name="header_icon_${item.key}_color" value="#D4AF37" style="width:100%;margin-bottom:6px;" />
        <label style="display:block;font-size:12px;">رابط/صورة الأيقونة (اختياري)</label>
        <input type="text" name="header_icon_${item.key}_image" placeholder="https://..." style="width:100%;" />
      `;
      grid.appendChild(card);
    });

    const searchBoxCard = document.createElement('div');
    searchBoxCard.className = 'ofra-customizer-card';
    searchBoxCard.innerHTML = `
      <div style="font-weight:700;margin-bottom:6px;">إعدادات مربع البحث</div>
      <label style="display:block;font-size:12px;">لون خلفية مربع البحث</label>
      <input type="text" name="search_box_bg_color" value="#FFFFFF" style="width:100%;margin-bottom:6px;" />
      <label style="display:block;font-size:12px;">لون نص مربع البحث</label>
      <input type="text" name="search_box_text_color" value="#0D0D0F" style="width:100%;margin-bottom:6px;" />
      <label style="display:block;font-size:12px;">خط مربع البحث</label>
      <input type="text" name="search_box_font_family" value="inherit" style="width:100%;" />
    `;
    grid.appendChild(searchBoxCard);

    wrapper.appendChild(grid);
    targetContainer.appendChild(wrapper);
    enhanceInputs();
  }

  window.OfraCustomizationPatch = {
    enhanceInputs,
    buildHeaderCustomizerPanel,
    openColorPicker,
    openFontPicker
  };

  const observer = new MutationObserver(() => {
    enhanceInputs();
    const settingsPanel = document.querySelector(
      '#header-icons-customizer, [data-ofra-header-customizer]'
    );
    if (settingsPanel) buildHeaderCustomizerPanel(settingsPanel);
  });

  document.addEventListener('DOMContentLoaded', () => {
    enhanceInputs();
    const settingsPanel = document.querySelector(
      '#header-icons-customizer, [data-ofra-header-customizer]'
    );
    if (settingsPanel) buildHeaderCustomizerPanel(settingsPanel);
    observer.observe(document.body, { childList: true, subtree: true });
  });
})();
