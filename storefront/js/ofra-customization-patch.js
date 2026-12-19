/* OFRA customization patch - Unified v17.1 (Clean Source of Truth for shared/ofra-customization-patch.js) */
(function () {
  // The retired storefront has no DOM customization or remote polling.
  if (/\/storefront(?:\/|$)/.test(location.pathname)) return;
  if (window.__OFRA_PATCH_V17_LOADED__) return;
  window.__OFRA_PATCH_V17_LOADED__ = true;
  window.__OFRA_PATCH_V16_LOADED__ = true;
  window.__OFRA_PATCH_V15_LOADED__ = true;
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
    { key: 'back', label: 'زر الرجوع (الجوال فقط)' },
    { key: 'menu', label: 'أيقونة القائمة' },
    { key: 'language', label: 'أيقونة تحويل اللغة' },
    { key: 'home', label: 'أيقونة الرئيسية' },
    { key: 'currency', label: 'أيقونة تحويل العملة' },
    { key: 'account', label: 'أيقونة حساب العميل' },
    { key: 'cart', label: 'أيقونة السلة' },
    { key: 'search', label: 'أيقونة البحث' }
  ];

  const SOCIAL_BRAND_STYLES = {
    facebook: {
      name: 'Facebook',
      color: '#1877F2',
      bg: '#1877F2',
      iconColor: '#FFFFFF',
      svg: '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M22 12a10 10 0 1 0-11.56 9.88v-6.99H7.9V12h2.54V9.8c0-2.5 1.49-3.89 3.77-3.89 1.09 0 2.24.2 2.24.2v2.46h-1.26c-1.24 0-1.63.77-1.63 1.56V12h2.78l-.44 2.89h-2.34v6.99A10 10 0 0 0 22 12z"/></svg>'
    },
    instagram: {
      name: 'Instagram',
      color: '#E1306C',
      bg: 'linear-gradient(45deg, #F58529 0%, #DD2A7B 50%, #8134AF 100%)',
      iconColor: '#FFFFFF',
      svg: '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M7.75 2h8.5A5.75 5.75 0 0 1 22 7.75v8.5A5.75 5.75 0 0 1 16.25 22h-8.5A5.75 5.75 0 0 1 2 16.25v-8.5A5.75 5.75 0 0 1 7.75 2zm0 1.8A3.95 3.95 0 0 0 3.8 7.75v8.5a3.95 3.95 0 0 0 3.95 3.95h8.5a3.95 3.95 0 0 0 3.95-3.95v-8.5a3.95 3.95 0 0 0-3.95-3.95h-8.5zm8.95 1.35a1.15 1.15 0 1 1 0 2.3 1.15 1.15 0 0 1 0-2.3zM12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10zm0 1.8a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4z"/></svg>'
    },
    tiktok: {
      name: 'TikTok',
      color: '#FE2C55',
      bg: '#010101',
      iconColor: '#FFFFFF',
      svg: '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1.04-.1z"/></svg>'
    },
    snapchat: {
      name: 'Snapchat',
      color: '#FFFC00',
      bg: '#FFFC00',
      iconColor: '#000000',
      svg: '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M12.2 2.5c2.5 0 4.3 1.6 4.6 4.2.1.7 0 1.5-.1 2.1.3.1.6.2.9.2.5 0 1-.2 1.3-.4.2-.1.5-.2.7-.2.5 0 .9.4.9.9 0 .6-.5 1.1-1.3 1.5-.6.3-.9.5-.9.8 0 .4.6 1.3 1.5 2.2 1 1 2.1 1.6 2.8 1.9.4.2.6.5.5.9-.1.4-.6.8-1.6 1-.5.1-.8.3-.9.6-.1.2-.1.5-.1.8 0 .4-.3.7-.7.7-.4 0-.9-.2-1.6-.4-.7-.2-1.4-.3-2.1-.1-.8.2-1.6.9-2.8.9s-2-.7-2.8-.9c-.7-.2-1.4-.1-2.1.1-.7.2-1.2.4-1.6.4-.4 0-.7-.3-.7-.7 0-.3 0-.6-.1-.8-.1-.3-.4-.5-.9-.6-1-.2-1.5-.6-1.6-1-.1-.4.1-.7.5-.9.7-.3 1.8-.9 2.8-1.9.9-.9 1.5-1.8 1.5-2.2 0-.3-.3-.5-.9-.8-.8-.4-1.3-.9-1.3-1.5 0-.5.4-.9.9-.9.2 0 .5.1.7.2.3.2.8.4 1.3.4.3 0 .6-.1.9-.2-.1-.6-.2-1.4-.1-2.1.3-2.6 2.1-4.2 4.6-4.2z"/></svg>'
    },
    youtube: {
      name: 'YouTube',
      color: '#FF0000',
      bg: '#FF0000',
      iconColor: '#FFFFFF',
      svg: '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.5 12 3.5 12 3.5s-7.5 0-9.4.6A3 3 0 0 0 .5 6.2 31.4 31.4 0 0 0 0 12a31.4 31.4 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.6 9.4.6 9.4.6s7.5 0 9.4-.6a3 3 0 0 0 2.1-2.1A31.4 31.4 0 0 0 24 12a31.4 31.4 0 0 0-.5-5.8zM9.6 15.6V8.4l6.3 3.6-6.3 3.6z"/></svg>'
    },
    x: {
      name: 'X',
      color: '#FFFFFF',
      bg: '#0F0F12',
      iconColor: '#FFFFFF',
      svg: '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>'
    },
    whatsapp: {
      name: 'WhatsApp',
      color: '#25D366',
      bg: '#25D366',
      iconColor: '#FFFFFF',
      svg: '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M20.52 3.48A11.82 11.82 0 0 0 12.06 0C5.5 0 .16 5.34.16 11.9c0 2.1.55 4.15 1.6 5.96L0 24l6.31-1.66a11.86 11.86 0 0 0 5.75 1.47h.01c6.56 0 11.9-5.34 11.9-11.9 0-3.18-1.24-6.17-3.45-8.43zM12.07 21.8h-.01a9.86 9.86 0 0 1-5.03-1.38l-.36-.21-3.75.99 1-3.66-.23-.38a9.84 9.84 0 0 1-1.51-5.25c0-5.44 4.43-9.87 9.88-9.87 2.64 0 5.12 1.03 6.98 2.9a9.81 9.81 0 0 1 2.89 6.98c0 5.45-4.43 9.88-9.87 9.88zm5.42-7.39c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.07-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.8.37-.27.3-1.05 1.02-1.05 2.5s1.07 2.9 1.22 3.1c.15.2 2.11 3.22 5.11 4.52.71.31 1.27.49 1.71.63.72.23 1.37.2 1.89.12.58-.09 1.76-.72 2.01-1.41.25-.69.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35z"/></svg>'
    }
  };

  const STORAGE_KEY_HEADER = 'ofra_header_custom_v1';
  const STORAGE_KEY_QUICK_CART_CARD = 'ofra_quick_cart_card_custom_v1';
  const STORAGE_KEY_TEXT_COLORS = 'ofra_text_colors_v1';
  const STORAGE_KEY_SECTIONS_META = 'ofra_sections_hierarchy_tags_v1';
  const STORAGE_KEY_EXCHANGE_RATES = 'ofra_exchange_rates_yer_v1';
  const STORAGE_KEY_SECTION_DISPLAY_PREFS = 'ofra_section_display_prefs_v1';

  const textNodeOrigMap = new WeakMap();

  let activePopover = null;
  let observer = null;
  let isRunning = false;
  let activeCustomAdminSectionId = null;
  let remoteTitleDataCache = { sections: [], categories: [], brands: [], banners: [], fetchedAt: 0 };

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
      !e.target.closest('[data-ofra-color-field], [data-ofra-font-field], .ofra-picker-popover')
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
    if (activeCustomAdminSectionId) {
      const currentSec = document.getElementById(activeCustomAdminSectionId);
      if (currentSec) {
        currentSec.classList.remove('hidden');
        currentSec.style.display = 'block';
      }
      hideStandardTabPanelsWhenCustomActive(true);
    }

    closePopover();
    const popover = document.createElement('div');
    popover.className = 'ofra-picker-popover';
    popover.addEventListener('click', (ev) => ev.stopPropagation());

    const header = document.createElement('div');
    header.className = 'ofra-picker-header';
    header.innerHTML = '<span>جدول الألوان ودبوس تحديد اللون</span>';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'ofra-btn-close';
    closeBtn.textContent = '✕';
    closeBtn.onclick = (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      closePopover();
    };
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
      sw.onclick = (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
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

    eyeBtn.onclick = async (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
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
    popover.addEventListener('click', (ev) => ev.stopPropagation());

    const header = document.createElement('div');
    header.className = 'ofra-picker-header';
    header.innerHTML = '<span>اختيار الخط واختبار المعاينة</span>';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'ofra-btn-close';
    closeBtn.textContent = '✕';
    closeBtn.onclick = (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      closePopover();
    };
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

    applyBtn.onclick = (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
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
      if (
        el.name &&
        (el.name.endsWith('_image') ||
          el.name.includes('phone') ||
          el.name.includes('whatsapp') ||
          el.name.includes('email') ||
          el.name.includes('url'))
      ) {
        return;
      }

      const labelTxt = findLabelTextForInput(el);
      const keyName = `${el.name || ''} ${el.id || ''} ${el.dataset.field || ''} ${el.placeholder || ''} ${labelTxt}`.toLowerCase();

      const isNonColorTextField =
        keyName.includes('اسم المتغير') ||
        keyName.includes('وصف المتغير') ||
        keyName.includes('وسم المتغير') ||
        keyName.includes('مخزون المتغير') ||
        keyName.includes('سعر المتغير') ||
        keyName.includes('أيقونة المتغير') ||
        keyName.includes('الرقم') ||
        keyName.includes('رقم') ||
        keyName.includes('هاتف') ||
        keyName.includes('واتساب') ||
        keyName.includes('بريد') ||
        keyName.includes('البريد') ||
        keyName.includes('خريطة') ||
        keyName.includes('رابط') ||
        keyName.includes('تسمية') ||
        keyName.includes('الشكاوى') ||
        keyName.includes('تتبع الطلب') ||
        keyName.includes('نبذة') ||
        keyName.includes('معلومات') ||
        keyName.includes('google maps') ||
        keyName.includes('email') ||
        keyName.includes('phone') ||
        keyName.includes('whatsapp');

      if (isNonColorTextField) {
        delete el.dataset.ofraColorField;
        delete el.dataset.ofraFontField;
        el.readOnly = false;
        el.style.cursor = 'text';
        return;
      }

      if (isHexLikeString(el.value)) {
        const fixed = normalizeHex(el.value);
        if (fixed && el.value !== fixed) el.value = fixed;
      }

      const isColorField =
        keyName.includes('color') ||
        keyName.includes('لون المتغير') ||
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
          e.stopPropagation();
          openColorPicker(el);
        });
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
          e.stopPropagation();
          openFontPicker(el);
        });
        el.addEventListener('change', () => {
          persistHeaderState();
          applyStorefrontTypographyToTitles();
        });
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
    if (!cfg.url || !cfg.key) throw new Error('إعدادات الاتصال مفقودة');
    const getRes = await window.ofraRequest(`${cfg.url}/rest/v1/store_settings?select=*&order=updated_at.desc.nullslast&limit=1`, {
      headers: { apikey: cfg.key, Authorization: `Bearer ${cfg.token}` }
    });
    if (!getRes.ok) throw new Error(await getRes.text());
    const rows = await getRes.json();
    const row = Array.isArray(rows) ? rows[0] : null;
    if (!row) throw new Error('لم يتم العثور على إعدادات المتجر');
    if (Array.isArray(row.social_links)) row.social_links = { items: row.social_links };
    const targetId = row.id;
    if (targetId == null || (window.ofraHeaderSettings?.id != null &&
        String(window.ofraHeaderSettings.id) !== String(targetId))) {
      throw new Error('تغيّرت إعدادات المتجر، أعد تحميل الصفحة');
    }
    const existingSocial = (row && row.social_links && typeof row.social_links === 'object' && !Array.isArray(row.social_links))
      ? row.social_links
      : {};
    const updatedSocial = { ...existingSocial, ...socialPartial };

    if (socialPartial.__button_controls) {
      updatedSocial.__button_controls = { ...existingSocial.__button_controls, ...socialPartial.__button_controls };
    }
    const payload = { social_links: updatedSocial };
    Object.entries(directCols).forEach(([col, val]) => {
      if (!row || Object.prototype.hasOwnProperty.call(row, col)) {
        payload[col] = val;
      }
    });

    const patchRes = await window.ofraRequest(`${cfg.url}/rest/v1/store_settings?id=eq.${encodeURIComponent(String(targetId))}`, {
      method: 'PATCH',
      headers: {
        apikey: cfg.key,
        Authorization: `Bearer ${cfg.token}`,
        'Content-Type': 'application/json',
        Prefer: 'return=representation'
      },
      body: JSON.stringify(payload)
    });

    if (!patchRes.ok) throw new Error(await patchRes.text());
    if (!(await patchRes.json()).length) throw new Error('لم يتم تحديث أي صف');
    if (window.ofraHeaderSettings) Object.assign(window.ofraHeaderSettings, payload);
  }

  async function uploadFileToSupabaseOrDataUrl(file, folder) {
    const cfg = getSupabaseConfig();
    const safeName = `${folder}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    if (cfg.url && cfg.key) {
      try {
        const uploadEndpoint = `${cfg.url}/storage/v1/object/${cfg.bucket}/${safeName}`;
        const res = await window.ofraRequest(uploadEndpoint, {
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
        throw new Error(await res.text());
      } catch (error) {
        console.error(error);
        if (folder === 'header-icons') throw error;
      }
    }
    if (folder === 'header-icons') throw new Error('إعدادات رفع الأيقونات غير متوفرة');
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  function getSavedQuickCartCardConfig() {
    const settings = window.ofraHeaderSettings ||
      (typeof storeData !== 'undefined' && storeData?.settings) || window.storeData?.settings || {};
    const saved = settings.social_links?.__quick_cart_card_custom;
    const legacy = settings.quick_cart_icon || settings.cart_quick_icon || settings.quick_cart_emoji;
    let local;
    if (!saved && !legacy) {
      try { local = JSON.parse(localStorage.getItem(STORAGE_KEY_QUICK_CART_CARD)); } catch (_) { }
    }
    return {
      bg_color: '#C6A15B', icon_color: '#0D0D0D',
      ...local, ...saved, image_url: saved?.image_url ?? legacy ?? local?.image_url ?? ''
    };
  }

  function cacheQuickCartCard(config) {
    try { localStorage.setItem(STORAGE_KEY_QUICK_CART_CARD, JSON.stringify(config)); } catch (_) { }
  }

  function applyQuickCartCardCustomToDom(cfg) {
    const data = cfg || getSavedQuickCartCardConfig();
    const bg = normalizeHex(data.bg_color || '#C6A15B') || '#C6A15B';
    const fg = normalizeHex(data.icon_color || '#0D0D0D') || '#0D0D0D';
    const rawVal = String(data.image_url || '').trim();
    const isImg = /^(https?:\/\/|data:image\/|\.\/|\/)/i.test(rawVal);

    document.documentElement.style.setProperty('--ctrl-quick_cart-bg', bg);
    document.documentElement.style.setProperty('--ctrl-quick_cart-text', fg);
    if (isImg) {
      window.OFRA_QUICK_CART_ICON = rawVal;
      if (document.body) document.body.dataset.quickCartIcon = rawVal;
    } else {
      delete window.OFRA_QUICK_CART_ICON;
      if (document.body && document.body.dataset) delete document.body.dataset.quickCartIcon;
    }

    document.querySelectorAll('.ofra-card-quick-cart-btn').forEach((btn) => {
      btn.style.setProperty('background-color', bg, 'important');
      btn.style.setProperty('color', fg, 'important');
      if (isImg) {
        if (!btn.dataset.ofraOrigQuickHtml) {
          btn.dataset.ofraOrigQuickHtml = btn.innerHTML;
        }
        let img = btn.querySelector('img.ofra-quick-cart-custom-img');
        if (!img) {
          btn.innerHTML = '';
          img = document.createElement('img');
          img.className = 'ofra-quick-cart-custom-img';
          img.alt = 'إضافة سريعة إلى السلة';
          img.style.cssText = 'width:18px;height:18px;object-fit:contain;display:block;pointer-events:none;';
          btn.appendChild(img);
        }
        setPreview(img, rawVal);
      } else if (rawVal) {
        if (!btn.dataset.ofraOrigQuickHtml) {
          btn.dataset.ofraOrigQuickHtml = btn.innerHTML;
        }
        btn.textContent = rawVal;
      } else if (btn.dataset.ofraOrigQuickHtml) {
        btn.innerHTML = btn.dataset.ofraOrigQuickHtml;
        delete btn.dataset.ofraOrigQuickHtml;
      }
    });
  }

  function persistHeaderState() {
    const state = { icons: { ...window.ofraHeaderSettings?.header_icons }, searchBox: {} };
    HEADER_ITEMS.forEach((item) => {
      const colorEl = document.querySelector(`[name="header_icon_${item.key}_color"]`);
      const imgEl = document.querySelector(`[name="header_icon_${item.key}_image"]`);
      if (colorEl || imgEl) {
        state.icons[item.key] = {
          ...window.ofraHeaderSettings?.header_icons?.[item.key],
          bg_color: document.querySelector('[name="header_icon_' + item.key + '_bg_color"]')?.value.trim() || '',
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
        ...window.ofraHeaderSettings?.search_box,
        bg_color: normalizeHex(bgEl ? bgEl.value : '#1A1A1A') || '#1A1A1A',
        text_color: normalizeHex(txtEl ? txtEl.value : '#FFFFFF') || '#FFFFFF',
        font_family: (fontEl ? fontEl.value.trim() : 'inherit') || 'inherit'
      };
    }
    try {
      localStorage.setItem(STORAGE_KEY_HEADER, JSON.stringify(state));
    } catch (error) { console.error(error); }
    applyHeaderStateToDom(state);
    return state;
  }

  function matchHeaderCandidateForKey(el, key) {
    if (!el || el.dataset.ofraCustomNav === '1') return false;
    const id = String(el.id || '').toLowerCase();
    const cls = String(el.className || '').toLowerCase();
    const aria = String(el.getAttribute('aria-label') || '').toLowerCase();
    const title = String(el.getAttribute('title') || '').toLowerCase();
    const onclickAttr = String(el.getAttribute('onclick') || '').toLowerCase();
    const rawTxt = String(el.dataset.ofraOrigLabel || el.textContent || '').trim().toLowerCase();

    if (key === 'menu') {
      return onclickAttr.includes('openmenudrawer') || aria.includes('القائمة') || title.includes('القائمة') || rawTxt === '☰' || rawTxt.includes('menu');
    }
    if (key === 'language') {
      return id === 'langtogglebtn' || onclickAttr.includes('togglestorelang') || rawTxt === 'en' || rawTxt === 'ar';
    }
    if (key === 'home') {
      return onclickAttr.includes('gohomestorefront') || aria.includes('الرئيسية') || title.includes('الرئيسية') || rawTxt.includes('🏠');
    }
    if (key === 'currency') {
      return id === 'currencytogglebtn' || onclickAttr.includes('cyclecurrency') || ['yer', 'sar', 'usd'].includes(rawTxt);
    }
    if (key === 'account') {
      return onclickAttr.includes('opencustomeraccountflow') || aria.includes('حساب العميل') || title.includes('حساب العميل') || rawTxt.includes('👤');
    }
    if (key === 'cart') {
      return onclickAttr.includes('opencartmodal') || aria.includes('سلة المشتريات') || title.includes('سلة المشتريات') || Boolean(el.querySelector('#cartBadgeCount')) || rawTxt.includes('🛒');
    }
    if (key === 'search') {
      return cls.includes('search-row-icon') || onclickAttr.includes('runstoresearch') || rawTxt.includes('🔍');
    }
    return false;
  }

  function applyHeaderStateToDom(state) {
    applyQuickCartCardCustomToDom(null);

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
        if (state.searchBox.bg_color) {
          inp.style.setProperty('background-color', normalizeHex(state.searchBox.bg_color), 'important');
        }
        if (state.searchBox.text_color) {
          inp.style.setProperty('color', normalizeHex(state.searchBox.text_color), 'important');
        }
        if (state.searchBox.font_family && state.searchBox.font_family !== 'inherit') {
          inp.style.setProperty('font-family', `'${state.searchBox.font_family}', sans-serif`, 'important');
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

      const matched = candidates.filter((el) => matchHeaderCandidateForKey(el, key));

      matched.forEach((el) => {
        if (!el.dataset.ofraOrigLabel) {
          const textOnly = Array.from(el.childNodes)
            .filter((n) => n.nodeType === Node.TEXT_NODE)
            .map((n) => n.textContent)
            .join('')
            .trim();
          if (textOnly) el.dataset.ofraOrigLabel = textOnly;
        }

        if (color) {
          el.style.setProperty('color', color, 'important');
        }

        let img = el.querySelector('img.ofra-custom-header-img');
        if (isValidUrlOrData) {
          if (!img) {
            img = document.createElement('img');
            img.className = 'ofra-custom-header-img';
            img.alt = key;
            img.style.cssText = 'width:26px;height:26px;object-fit:contain;display:inline-block;pointer-events:none;flex:0 0 auto;border-radius:4px;';
            el.prepend(img);
          } else {
            img.style.width = '26px';
            img.style.height = '26px';
          }
          setPreview(img, imgUrl);

          Array.from(el.childNodes).forEach((node) => {
            if (node === img) return;
            if (node.nodeType === Node.TEXT_NODE) {
              if (node.textContent && node.textContent.trim() !== '' && !textNodeOrigMap.has(node)) {
                textNodeOrigMap.set(node, node.textContent);
              }
              node.textContent = '';
            } else if (node.nodeType === Node.ELEMENT_NODE) {
              const isBadge = node.id === 'cartBadgeCount' || node.classList?.contains('cart-badge');
              if (!node.classList.contains('ofra-custom-header-img') && !isBadge) {
                if (node.dataset.ofraOrigDisplay === undefined) {
                  node.dataset.ofraOrigDisplay = node.style.display || '';
                }
                node.style.setProperty('display', 'none', 'important');
              }
            }
          });
        } else {
          if (img) img.remove();
          Array.from(el.childNodes).forEach((node) => {
            if (node.nodeType === Node.TEXT_NODE && textNodeOrigMap.has(node)) {
              node.textContent = textNodeOrigMap.get(node);
            } else if (node.nodeType === Node.ELEMENT_NODE && node.dataset.ofraOrigDisplay !== undefined) {
              if (node.dataset.ofraOrigDisplay) {
                node.style.display = node.dataset.ofraOrigDisplay;
              } else {
                node.style.removeProperty('display');
              }
            }
          });
        }
      });
    });
  }

  function placeVariantsBeforeDescriptionInProductView() {
    if (!isStorefrontPage()) return;

    const containers = document.querySelectorAll(
      '.product-modal, .product-details, .product-detail-modal, .modal-body, [id*="productModal"], [class*="product-view"]'
    );

    containers.forEach((root) => {
      const variantsBlock = Array.from(root.querySelectorAll('div, section')).find((el) => {
        const txt = (el.textContent || '').trim();
        return txt.startsWith('الخيارات') && el.querySelectorAll('button').length > 0 && el.offsetHeight < 260;
      });
      if (!variantsBlock || variantsBlock.dataset.ofraVariantsPlaced === '1') return;

      const priceEl = Array.from(root.querySelectorAll('div, span, p, h2, h3')).find((el) => {
        const t = (el.textContent || '').trim();
        return (t.includes('ر.ي') || t.includes('SAR') || t.includes('USD') || t.includes('$')) && t.length < 40;
      });

      const descEl = Array.from(root.querySelectorAll('div, p, section')).find((el) => {
        if (el === variantsBlock || el.contains(variantsBlock) || variantsBlock.contains(el)) return false;
        const t = (el.textContent || '').trim();
        return t.length > 80 && !t.startsWith('الخيارات');
      });

      if (priceEl && descEl && priceEl.parentElement) {
        const parent = priceEl.parentElement;
        variantsBlock.dataset.ofraVariantsPlaced = '1';
        variantsBlock.style.cssText =
          'margin:10px 0 12px;padding:10px;border-radius:10px;background:rgba(212,175,55,0.06);border:1px solid rgba(212,175,55,0.25);display:flex;flex-wrap:wrap;align-items:center;gap:8px;';

        if (descEl.parentElement === parent) {
          safeInsertBefore(parent, variantsBlock, descEl);
        } else if (priceEl.nextSibling) {
          safeInsertBefore(parent, variantsBlock, priceEl.nextSibling);
        } else {
          parent.appendChild(variantsBlock);
        }
      }
    });
  }

  function applyOfficialSocialIconsInFooter() {
    const footer = document.querySelector('#storeFooter, footer, .site-footer');
    if (!footer) return;

    const cleanDigits = (val) => String(val || '').replace(/[^\d]/g, '');

    const links = Array.from(footer.querySelectorAll('a'));
    links.forEach((a) => {
      if (a.dataset.ofraFooterNormalized === '1') return;

      const rawHref = String(a.getAttribute('href') || '').trim();
      const lowerHref = rawHref.toLowerCase();
      const origText = String(a.textContent || '').replace(/\s+/g, ' ').trim();
      const hay = `${lowerHref} ${a.getAttribute('aria-label') || ''} ${a.getAttribute('title') || ''} ${a.className || ''} ${origText}`.toLowerCase();

      let platformKey = null;
      if (hay.includes('facebook') || hay.includes('fb.com') || hay.includes('فيسبوك')) platformKey = 'facebook';
      else if (hay.includes('instagram') || hay.includes('instagr.am') || hay.includes('انستغرام') || hay.includes('إنستغرام')) platformKey = 'instagram';
      else if (hay.includes('tiktok') || hay.includes('تيك توك') || hay.includes('تكتوك')) platformKey = 'tiktok';
      else if (hay.includes('snapchat') || hay.includes('سناب شات') || hay.includes('سناب')) platformKey = 'snapchat';
      else if (hay.includes('youtube') || hay.includes('youtu.be') || hay.includes('يوتيوب')) platformKey = 'youtube';
      else if (hay.includes('twitter') || /\bx\.com\b/.test(hay) || hay.includes('إكس') || hay.includes('تويتر')) platformKey = 'x';

      const isFollowSection =
        Boolean(platformKey) &&
        !lowerHref.startsWith('tel:') &&
        !lowerHref.startsWith('mailto:') &&
        !lowerHref.includes('wa.me') &&
        !lowerHref.includes('whatsapp.com');

      if (isFollowSection && platformKey && SOCIAL_BRAND_STYLES[platformKey]) {
        const spec = SOCIAL_BRAND_STYLES[platformKey];
        a.dataset.ofraFooterNormalized = '1';
        a.classList.add('ofra-official-social-icon-only');
        if (rawHref) {
          a.setAttribute('target', '_blank');
          a.setAttribute('rel', 'noopener noreferrer');
        }
        a.setAttribute('aria-label', spec.name);
        a.setAttribute('title', spec.name);

        const parent = a.parentElement;
        if (parent) {
          parent.style.setProperty('display', 'flex', 'important');
          parent.style.setProperty('flex-direction', 'row', 'important');
          parent.style.setProperty('flex-wrap', 'wrap', 'important');
          parent.style.setProperty('align-items', 'center', 'important');
          parent.style.setProperty('gap', '10px', 'important');
        }

        const bgStyle = spec.bg || spec.color;
        const fgStyle = spec.iconColor || (platformKey === 'snapchat' ? '#000000' : '#FFFFFF');

        a.style.setProperty('display', 'inline-flex', 'important');
        a.style.setProperty('align-items', 'center', 'important');
        a.style.setProperty('justify-content', 'center', 'important');
        a.style.setProperty('width', '42px', 'important');
        a.style.setProperty('height', '42px', 'important');
        a.style.setProperty('padding', '0', 'important');
        a.style.setProperty('border-radius', '12px', 'important');
        a.style.setProperty('background', bgStyle, 'important');
        a.style.setProperty('color', fgStyle, 'important');
        a.style.setProperty('border', '1px solid rgba(255,255,255,0.18)', 'important');
        a.style.setProperty('box-shadow', '0 2px 8px rgba(0,0,0,0.28)', 'important');
        a.style.setProperty('text-decoration', 'none', 'important');

        a.innerHTML = `<span class="ofra-social-official-svg" style="display:inline-flex;align-items:center;justify-content:center;width:100%;height:100%;line-height:1;color:${fgStyle};pointer-events:none;">${spec.svg}</span>`;
        return;
      }

      const isWhatsapp =
        lowerHref.includes('wa.me') ||
        lowerHref.includes('whatsapp') ||
        hay.includes('واتساب') ||
        hay.includes('whatsapp');

      const isPhone =
        !isWhatsapp &&
        (lowerHref.startsWith('tel:') ||
          hay.includes('هاتف') ||
          hay.includes('اتصال') ||
          hay.includes('phone') ||
          /^\+?\d[\d\s#-]{6,}$/.test(origText));

      const isEmail =
        lowerHref.startsWith('mailto:') ||
        hay.includes('بريد') ||
        hay.includes('مراسلة') ||
        hay.includes('email') ||
        /@/.test(origText);

      const isLocation =
        lowerHref.includes('maps.google') ||
        lowerHref.includes('goo.gl/maps') ||
        lowerHref.includes('maps.app.goo.gl') ||
        hay.includes('موقع') ||
        hay.includes('خريطة') ||
        hay.includes('location') ||
        hay.includes('map');

      if (!isWhatsapp && !isPhone && !isEmail && !isLocation) return;

      a.dataset.ofraFooterNormalized = '1';

      const tokens = origText
        .split(/\s+/)
        .map((t) => t.replace(/^[#]+|[#]+$/g, '').trim())
        .filter(Boolean);

      const dedupedTokens = [];
      tokens.forEach((tok) => {
        if (!dedupedTokens.includes(tok)) dedupedTokens.push(tok);
      });

      let valuePart = '';
      let labelPart = '';

      if (isWhatsapp) {
        const digits = cleanDigits(rawHref) || cleanDigits(dedupedTokens.join(''));
        valuePart = digits ? `+${digits}` : dedupedTokens[0] || '';
        const nonNumeric = dedupedTokens.filter((t) => cleanDigits(t).length < 6);
        labelPart = nonNumeric.join(' ').trim() || 'واتساب';
        if (digits) a.setAttribute('href', `https://wa.me/${digits}`);
        a.setAttribute('target', '_blank');
        a.setAttribute('rel', 'noopener noreferrer');
      } else if (isPhone) {
        const digits = cleanDigits(rawHref) || cleanDigits(dedupedTokens.join(''));
        valuePart = digits || dedupedTokens[0] || '';
        const nonNumeric = dedupedTokens.filter((t) => cleanDigits(t).length < 6);
        labelPart = nonNumeric.join(' ').trim() || 'الهاتف';
        if (digits) a.setAttribute('href', `tel:${digits}`);
      } else if (isEmail) {
        const emailMatch = (rawHref.replace(/^mailto:/i, '') + ' ' + dedupedTokens.join(' ')).match(/[^\s@]+@[^\s@]+\.[^\s@]+/);
        valuePart = emailMatch ? emailMatch[0] : dedupedTokens[0] || '';
        const nonEmail = dedupedTokens.filter((t) => !t.includes('@'));
        labelPart = nonEmail.join(' ').trim() || 'مراسلة المتجر';
        if (valuePart) a.setAttribute('href', `mailto:${valuePart}`);
      } else if (isLocation) {
        valuePart = dedupedTokens.find((t) => /^https?:\/\//i.test(t)) || '';
        const nonUrl = dedupedTokens.filter((t) => !/^https?:\/\//i.test(t));
        labelPart = nonUrl.join(' ').trim() || 'الموقع / الخريطة';
        if (rawHref) {
          a.setAttribute('target', '_blank');
          a.setAttribute('rel', 'noopener noreferrer');
        }
      }

      let singleIconSvg = '';
      let accentColor = '#D4AF37';
      if (isWhatsapp) {
        accentColor = '#25D366';
        singleIconSvg = SOCIAL_BRAND_STYLES.whatsapp.svg;
      } else if (isPhone) {
        accentColor = '#E05252';
        singleIconSvg = '<svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor" aria-hidden="true"><path d="M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.01-.24c1.12.37 2.33.57 3.58.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1C10.61 21 3 13.39 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.46.57 3.58a1 1 0 0 1-.25 1.01l-2.2 2.2z"/></svg>';
      } else if (isEmail) {
        accentColor = '#E3C78D';
        singleIconSvg = '<svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor" aria-hidden="true"><path d="M20 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm0 4-8 5-8-5V6l8 5 8-5v2z"/></svg>';
      } else if (isLocation) {
        accentColor = '#38BDF8';
        singleIconSvg = '<svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor" aria-hidden="true"><path d="M12 2a7 7 0 0 0-7 7c0 5.25 7 13 7 13s7-7.75 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 14.5 9 2.5 2.5 0 0 1 12 11.5z"/></svg>';
      }

      a.style.setProperty('display', 'flex', 'important');
      a.style.setProperty('align-items', 'center', 'important');
      a.style.setProperty('justify-content', 'space-between', 'important');
      a.style.setProperty('flex-wrap', 'wrap', 'important');
      a.style.setProperty('gap', '10px', 'important');
      a.style.setProperty('width', '100%', 'important');
      a.style.setProperty('padding', '10px 14px', 'important');
      a.style.setProperty('border-radius', '12px', 'important');
      a.style.setProperty('text-decoration', 'none', 'important');

      const displayValue = isLocation ? 'فتح الخريطة' : valuePart;

      a.innerHTML = `
        <span style="display:inline-flex;align-items:center;gap:8px;font-weight:700;font-size:13px;color:#FFFFFF;">
          <span style="display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:50%;color:${accentColor};background:rgba(255,255,255,0.06);flex:0 0 auto;">${singleIconSvg}</span>
          <span>${labelPart}</span>
        </span>
        <span style="font-size:12.5px;font-weight:700;color:#E3C78D;direction:ltr;unicode-bidi:embed;">${displayValue}</span>
      `;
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
      <span style="font-size:12px;color:#8c6239;font-weight:700;">رفع مباشر من الجهاز + استبدال فوري للأيقونات الافتراضية</span>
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
      colorLbl.textContent = item.key === 'back' ? 'لون أيقونة الرجوع' : 'لون الأيقونة';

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
      urlHiddenOrText.placeholder = 'https:// أو اترك الحقل فارغاً للأيقونة الافتراضية';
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

      uploadBtn.onclick = (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        fileInput.click();
      };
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
        } catch (error) {
          statusDiv.textContent = 'تعذر رفع الصورة: ' + error.message;
        }
      };

      uploadRow.appendChild(urlHiddenOrText);
      uploadRow.appendChild(uploadBtn);
      uploadRow.appendChild(fileInput);

      card.appendChild(titleDiv);
      card.appendChild(colorLbl);
      card.appendChild(colorInp);
      const background = colorInp.cloneNode();
      background.name = 'header_icon_' + item.key + '_bg_color';
      background.value = savedIcon.bg_color || '';
      background.placeholder = 'تلقائي';
      const bgLabel = document.createElement('label');
      bgLabel.textContent = item.key === 'back' ? 'لون خلفية زر الرجوع' : 'لون خلفية الأيقونة';
      card.append(bgLabel, background);
      card.appendChild(imgLbl);
      card.appendChild(uploadRow);
      card.appendChild(statusDiv);
      grid.appendChild(card);
    });

    const savedQuickCart = getSavedQuickCartCardConfig();
    const quickCartCard = document.createElement('div');
    quickCartCard.className = 'ofra-customizer-card';
    quickCartCard.innerHTML = `
      <div style="font-weight:700;margin-bottom:8px;color:#e3c78d;font-size:14px;">إعدادات زر السلة للإضافة السريعة</div>
      <label style="display:block;font-size:12px;">لون خلفية زر الإضافة السريعة</label>
      <input type="text" name="quick_cart_card_bg_color" value="${normalizeHex(savedQuickCart.bg_color || '#C6A15B')}" style="width:100%;margin-bottom:8px;" />
      <label style="display:block;font-size:12px;">لون أيقونة زر الإضافة السريعة</label>
      <input type="text" name="quick_cart_card_icon_color" value="${normalizeHex(savedQuickCart.icon_color || '#0D0D0D')}" style="width:100%;margin-bottom:8px;" />
      <label style="display:block;font-size:12px;">أيقونة / صورة الإضافة السريعة (صورة من الجهاز أو رمز)</label>
      <div class="ofra-upload-row">
        <input type="text" name="quick_cart_card_image" placeholder="اختر صورة أو اكتب رمز مثل 🛒" style="flex:1;font-size:12px;" />
        <button type="button" class="ofra-upload-btn" data-qc-upload-btn="1">رفع صورة</button>
        <input type="file" accept="image/*" style="display:none" data-qc-file-input="1" />
      </div>
      <div class="ofra-upload-status" data-qc-status="1">${savedQuickCart.image_url ? 'تم تحديد أيقونة الإضافة السريعة ✓' : ''}</div>
    `;

    function persistQuickCartCardState() {
      const bgEl = quickCartCard.querySelector('[name="quick_cart_card_bg_color"]');
      const fgEl = quickCartCard.querySelector('[name="quick_cart_card_icon_color"]');
      const imEl = quickCartCard.querySelector('[name="quick_cart_card_image"]');
      const payload = {
        bg_color: normalizeHex(bgEl ? bgEl.value : '#C6A15B') || '#C6A15B',
        icon_color: normalizeHex(fgEl ? fgEl.value : '#0D0D0D') || '#0D0D0D',
        image_url: (imEl ? imEl.value.trim() : '') || ''
      };
      applyQuickCartCardCustomToDom(payload);
      return payload;
    }

    const qcUploadBtn = quickCartCard.querySelector('[data-qc-upload-btn="1"]');
    const qcFileInput = quickCartCard.querySelector('[data-qc-file-input="1"]');
    const qcStatus = quickCartCard.querySelector('[data-qc-status="1"]');
    const qcImgInput = quickCartCard.querySelector('[name="quick_cart_card_image"]');
    qcImgInput.value = savedQuickCart.image_url;
    if (qcUploadBtn && qcFileInput) {
      qcUploadBtn.onclick = (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        qcFileInput.click();
      };
      qcFileInput.onchange = async () => {
        const f = qcFileInput.files && qcFileInput.files[0];
        if (!f) return;
        if (qcStatus) qcStatus.textContent = 'جاري رفع الصورة...';
        try {
          const finalUrl = await uploadFileToSupabaseOrDataUrl(f, 'header-icons');
          if (qcImgInput) {
            qcImgInput.value = finalUrl;
            qcImgInput.dispatchEvent(new Event('change', { bubbles: true }));
          }
          if (qcStatus) qcStatus.textContent = `تم الرفع: ${f.name}`;
          persistQuickCartCardState();
        } catch (_) {
          if (qcStatus) qcStatus.textContent = 'تعذر رفع الصورة، حاول مرة أخرى.';
        }
      };
    }
    quickCartCard.querySelectorAll('input').forEach((inp) => {
      inp.addEventListener('change', persistQuickCartCardState);
      inp.addEventListener('input', persistQuickCartCardState);
    });

    grid.appendChild(quickCartCard);
    applyQuickCartCardCustomToDom(savedQuickCart);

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
    syncBtn.textContent = 'حفظ أيقونات الرأس والبحث والأزرار والإضافة السريعة';
    const syncStatus = document.createElement('span');
    syncStatus.style.cssText = 'font-size:12.5px;font-weight:700;color:#1e7e5a;';
    const modified = new Set();
    const markModified = event => {
      if (event.target.name) modified.add(event.target.name);
    };
    grid.addEventListener('input', markModified);
    grid.addEventListener('change', markModified);
    syncBtn.onclick = async () => {
      try {
        if (!window.ofraHeaderSettings) throw new Error('انتظر تحميل إعدادات المتجر قبل المزامنة');
        const current = persistHeaderState();
        const qcCurrent = persistQuickCartCardState();
        for (const icon of Object.values(current.icons)) {
          if (icon.bg_color && !/^#[0-9a-f]{6}$/i.test(icon.bg_color)) throw new Error('استخدم #RRGGBB لخلفية الأيقونة');
        }
        const backColor = current.icons && current.icons.back && current.icons.back.color; if (backColor && !/^#[0-9a-f]{6}$/i.test(backColor)) throw new Error('استخدم #RRGGBB للون أيقونة الرجوع');
        const controls = controlsCard ? collectVisualButtonControlsPayload().fields : {};
        await patchStoreSettingsSynced(
          {
            ...(controlsCard ? { __button_controls: controls } : {}),
            __header_custom: current,
            __quick_cart_card_custom: qcCurrent
          },
          { ...controls, header_icons: current.icons || {}, search_box: current.searchBox || {} }
        );
        modified.clear();
        cacheQuickCartCard(qcCurrent);
        syncStatus.style.color = '#1e7e5a';
        syncStatus.textContent = 'تم الحفظ والمزامنة مع قاعدة البيانات ✓';
      } catch (error) {
        console.error(error);
        syncStatus.style.color = '#b42318';
        syncStatus.textContent = 'فشلت المزامنة: ' + error.message;
      }
    };
    syncBar.appendChild(syncBtn);
    syncBar.appendChild(syncStatus);

    targetContainer.appendChild(grid);
    const controlsCard = document.getElementById('ofra-controls-customizer');
    if (controlsCard) targetContainer.appendChild(controlsCard);
    targetContainer.appendChild(syncBar);
    enhanceInputs();
    function hydrateHeader() {
      const row = window.ofraHeaderSettings;
      if (!row) return;
      const fallback = row.social_links?.__header_custom;
      const icons = { ...fallback?.icons, ...row.header_icons };
      const box = { ...fallback?.searchBox, ...row.search_box };
      const input = (name, value) => {
        const el = grid.querySelector('[name="' + name + '"]');
        if (el && value != null && !modified.has(name)) el.value = value;
      };
      for (const { key } of HEADER_ITEMS) {
        if (!icons[key]) continue;
        const prefix = 'header_icon_' + key + '_';
        input(prefix + 'image', icons[key].image_url || '');
        input(prefix + 'color', icons[key].color);
        input(prefix + 'bg_color', icons[key].bg_color || '');
      }
      const quick = getSavedQuickCartCardConfig();
      if (row.social_links?.__quick_cart_card_custom) cacheQuickCartCard(quick);
      if (quick) {
        input('quick_cart_card_bg_color', quick.bg_color);
        input('quick_cart_card_icon_color', quick.icon_color);
        input('quick_cart_card_image', quick.image_url);
      }
      for (const key of ['bg_color', 'text_color', 'font_family']) input('search_box_' + key, box[key]);
    }
    window.addEventListener('ofra-header-loaded', hydrateHeader);
    hydrateHeader();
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
    const secExchange = document.getElementById('sec-exchange-rates');
    const secHeaderIcons = document.getElementById('sec-header-icons');
    if (
      (secExchange && secExchange.contains(e.target)) ||
      (secHeaderIcons && secHeaderIcons.contains(e.target)) ||
      e.target.closest('.ofra-picker-popover')
    ) {
      return;
    }

    const navTrigger = e.target.closest('a, button, li, .nav-item, .sidebar-item, .nav-btn, .menu-item, [data-tab], [data-target]');
    if (!navTrigger || navTrigger.dataset.ofraCustomNav === '1') return;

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
    patchStoreSettingsSynced({ __sections_meta: list }).catch(error => { console.error(error); if (typeof showToast === 'function') showToast(error.message || 'تعذر مزامنة بيانات الأقسام'); });
  }

  function enhanceHomeSectionsFormInAdmin() {
    if (document.getElementById('hs_display_mode')) return;
    const targetHeader = Array.from(document.querySelectorAll('h1, h2, h3, h4, div')).find((el) =>
      (el.textContent || '').trim().includes('إضافة / تعديل قسم في واجهة المتجر')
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

  function applyExplicitStorefrontSectionsOrderIfConfigured() {
    if (!isStorefrontPage()) return;
    const s = (window.storeData && window.storeData.settings) || {};
    const explicitOrder =
      (s.social_links && Array.isArray(s.social_links.__sections_order) && s.social_links.__sections_order) ||
      (Array.isArray(window.OFRA_SECTIONS_ORDER) && window.OFRA_SECTIONS_ORDER) ||
      null;
    if (!explicitOrder || !explicitOrder.length) return;

    const container = document.getElementById('homeSectionsContainer') || document.getElementById('dynamicSectionsContainer');
    if (!container) return;

    const blocks = Array.from(container.querySelectorAll('section.section-block'));
    if (blocks.length < 2) return;

    const rankMap = new Map(explicitOrder.map((idOrTitle, idx) => [String(idOrTitle).trim(), idx]));
    const sorted = [...blocks].sort((a, b) => {
      const idA = String(a.dataset.sectionId || '').trim();
      const idB = String(b.dataset.sectionId || '').trim();
      const titleA = String(((a.querySelector('.section-title') && a.querySelector('.section-title').textContent) || '')).trim();
      const titleB = String(((b.querySelector('.section-title') && b.querySelector('.section-title').textContent) || '')).trim();

      const rA = rankMap.has(idA) ? rankMap.get(idA) : (rankMap.has(titleA) ? rankMap.get(titleA) : 9999);
      const rB = rankMap.has(idB) ? rankMap.get(idB) : (rankMap.has(titleB) ? rankMap.get(titleB) : 9999);
      return rA - rB;
    });

    sorted.forEach((sec) => {
      if (sec.parentElement === container) container.appendChild(sec);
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

  function applyTitleStyleToElement(el, colorVal, fontVal) {
    if (!el) return;
    const cleanColor = normalizeHex(colorVal);
    if (cleanColor) {
      el.style.setProperty('color', cleanColor, 'important');
    }
    const cleanFont = fontVal ? String(fontVal).trim() : '';
    if (cleanFont && cleanFont !== 'inherit') {
      el.style.setProperty('font-family', `'${cleanFont}', sans-serif`, 'important');
    }
  }

  function applyStorefrontTypographyToTitles() {
    if (!isStorefrontPage()) return;

    const sd = window.storeData || window.state || {};
    const sections = (Array.isArray(sd.sections) && sd.sections.length) ? sd.sections : remoteTitleDataCache.sections;
    const categories = (Array.isArray(sd.categories) && sd.categories.length) ? sd.categories : remoteTitleDataCache.categories;
    const brands = (Array.isArray(sd.brands) && sd.brands.length) ? sd.brands : remoteTitleDataCache.brands;
    const banners = (Array.isArray(sd.banners) && sd.banners.length) ? sd.banners : remoteTitleDataCache.banners;

    const secById = new Map(sections.map((s) => [String(s.id), s]));
    const secByTitle = new Map(sections.map((s) => [String(s.title_ar || s.title || '').trim(), s]));
    document.querySelectorAll('section.section-block, [data-section-id]').forEach((secEl) => {
      const titleEl = secEl.querySelector('.section-title, h2, h3');
      const secObj =
        secById.get(String(secEl.dataset.sectionId || '')) ||
        secByTitle.get(((titleEl && titleEl.textContent) || '').trim());
      if (secObj && titleEl) {
        applyTitleStyleToElement(titleEl, secObj.title_color || secObj.text_color, secObj.font_family);
      }
    });

    const catById = new Map(categories.map((c) => [String(c.id), c]));
    const catByName = new Map(categories.map((c) => [String(c.name_ar || c.name || '').trim(), c]));
    document.querySelectorAll('.cat-square-card, [data-category-id], .category-card').forEach((card) => {
      const lblEl = card.querySelector('.cat-title, .cat-name, span, p, h3, h4');
      const catObj =
        catById.get(String(card.dataset.categoryId || '')) ||
        catByName.get(((lblEl && lblEl.textContent) || '').trim());
      if (catObj && lblEl) {
        applyTitleStyleToElement(lblEl, catObj.title_color || catObj.text_color, catObj.font_family);
      }
    });

    const brById = new Map(brands.map((b) => [String(b.id), b]));
    const brByName = new Map(brands.map((b) => [String(b.name_ar || b.name || '').trim(), b]));
    document.querySelectorAll('.brand-circle, [data-brand-id], .brand-card').forEach((brEl) => {
      const lblEl = brEl.querySelector('.brand-name, .brand-title, span, p, h3, h4');
      const brObj =
        brById.get(String(brEl.dataset.brandId || '')) ||
        brByName.get(((lblEl && lblEl.textContent) || '').trim());
      if (brObj && lblEl) {
        applyTitleStyleToElement(lblEl, brObj.title_color || brObj.text_color, brObj.font_family);
      }
    });

    const banById = new Map(banners.map((b) => [String(b.id), b]));
    const banByTitle = new Map(banners.map((b) => [String(b.title_ar || b.title || '').trim(), b]));
    document.querySelectorAll('.banner-slide, .hero-banner, [data-banner-id], .promo-banner').forEach((banEl) => {
      const titleEl = banEl.querySelector('.banner-title, h1, h2, h3, .title');
      const banObj =
        banById.get(String(banEl.dataset.bannerId || '')) ||
        banByTitle.get(((titleEl && titleEl.textContent) || '').trim());
      if (banObj && titleEl) {
        applyTitleStyleToElement(titleEl, banObj.title_color || banObj.text_color, banObj.title_font_family || banObj.font_family);
      }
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
    applyStorefrontTypographyToTitles();
  }

  function convertYerAmount(amountYer, targetCurrency) {
    const rates = getSavedExchangeRates();
    const cur = (targetCurrency || 'YER').toUpperCase();
    const val = Number(amountYer) || 0;
    if (cur === 'SAR' && rates.sar_to_yer > 0) return Number((val / rates.sar_to_yer).toFixed(2));
    if (cur === 'USD' && rates.usd_to_yer > 0) return Number((val / rates.usd_to_yer).toFixed(2));
    return val;
  }

  function applyMobileHeaderAntiOverlapLayout() {
    if (!isStorefrontPage()) return;

    const legacyStyle = document.getElementById('ofra-mobile-header-fit-css');
    if (legacyStyle) legacyStyle.remove();

    const linkId = 'ofra-mobile-header-css';
    if (document.getElementById(linkId)) return;

    const existingHrefMatch = Array.from(document.querySelectorAll('link[rel="stylesheet"]')).find((lnk) => {
      const href = String(lnk.getAttribute('href') || '').toLowerCase();
      return href.includes('shared/ofra-mobile-header.css') || href.endsWith('/ofra-mobile-header.css') || href === 'ofra-mobile-header.css';
    });
    if (existingHrefMatch) {
      if (!existingHrefMatch.id) existingHrefMatch.id = linkId;
      return;
    }

    const link = document.createElement('link');
    link.id = linkId;
    link.rel = 'stylesheet';
    link.href = 'shared/ofra-mobile-header.css';
    document.head.appendChild(link);
  }

  // A rebuilt preview must not request a broken URL on every DOM mutation.
  const imageFailures = new Map();
  function setPreview(img, url) {
    if (img.getAttribute('src') === url) return;
    const failed = imageFailures.get(url);
    if (failed && failed.until > Date.now()) {
      img.removeAttribute('src');
      img.title = 'تعذر تحميل الصورة، ستتاح إعادة المحاولة لاحقاً';
      return;
    }
    img.onload = () => imageFailures.delete(url);
    img.onerror = () => {
      const count = Math.min(6, (failed?.count || 0) + 1);
      imageFailures.set(url, { count, until: Date.now() + 2000 * 2 ** count });
      console.error('OFRA image failed', img.currentSrc || url);
    };
    img.src = url;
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
      applyExplicitStorefrontSectionsOrderIfConfigured();
      renderSubSectionsAndTagFilterInStorefront();
      applyStorefrontMarqueeDirectionAndSpeed();
      applyStorefrontTypographyToTitles();
      applyHeaderStateToDom(null);
      applyQuickCartCardCustomToDom(null);
      placeVariantsBeforeDescriptionInProductView();
      applyMobileHeaderAntiOverlapLayout();
      applyOfficialSocialIconsInFooter();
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
    applyQuickCartCardCustomToDom,
    placeVariantsBeforeDescriptionInProductView,
    applyMobileHeaderAntiOverlapLayout,
    applyOfficialSocialIconsInFooter,
    applyStorefrontTypographyToTitles,
    convertYerAmount,
    getSavedExchangeRates,
    restoreNormalAdminSectionOnOtherNavClick,
    applyStorefrontMarqueeDirectionAndSpeed,
    applyExplicitStorefrontSectionsOrderIfConfigured
  };
  window.restoreNormalAdminSectionOnOtherNavClick = restoreNormalAdminSectionOnOtherNavClick;

  let observerTimer = null;
  let lastRun = 0, bursts = 0;
  observer = new MutationObserver(() => {
    if (observerTimer) clearTimeout(observerTimer);
    if (Date.now() - lastRun > 5000) bursts = 0;
    observerTimer = setTimeout(() => {
      lastRun = Date.now();
      runAllEnhancements();
    }, Math.min(4000, 200 * 2 ** Math.min(5, Math.floor(bursts++ / 8))));
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', runAllEnhancements);
  } else {
    runAllEnhancements();
  }
})();