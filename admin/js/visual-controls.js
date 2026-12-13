const VISUAL_BUTTON_CONTROL_KEYS = [
    "nav_act",
    "add_cart",
    "buy_now",
    "shop_now",
    "discount",
    "subscribe",
    "all_btns",
];

function getVisualButtonControlIds(key) {
    return {
        bg: `s_ctrl_${key}_bg`,
        text: `s_ctrl_${key}_text`,
        font: `s_ctrl_${key}_font`,
    };
}

function hydrateVisualButtonControls(settings = {}) {
    const nested = (settings && typeof settings.social_links === "object" && settings.social_links && settings.social_links.__button_controls)
        ? settings.social_links.__button_controls
        : {};

    VISUAL_BUTTON_CONTROL_KEYS.forEach((key) => {
        const ids = getVisualButtonControlIds(key);
        const bgEl = document.getElementById(ids.bg);
        const textEl = document.getElementById(ids.text);
        const fontEl = document.getElementById(ids.font);

        const bgProp = `ctrl_${key}_bg`;
        const textProp = `ctrl_${key}_text`;
        const fontProp = `ctrl_${key}_font`;

        if (bgEl) bgEl.value = settings[bgProp] ?? nested[bgProp] ?? "";
        if (textEl) textEl.value = settings[textProp] ?? nested[textProp] ?? "";
        if (fontEl) fontEl.value = settings[fontProp] ?? nested[fontProp] ?? "";
    });
}

function collectVisualButtonControlsPayload(existingSocialLinks = null) {
    const payload = {};
    const nested = {};

    VISUAL_BUTTON_CONTROL_KEYS.forEach((key) => {
        const ids = getVisualButtonControlIds(key);
        const bgVal = document.getElementById(ids.bg)?.value.trim() || "";
        const textVal = document.getElementById(ids.text)?.value.trim() || "";
        const fontVal = document.getElementById(ids.font)?.value.trim() || "";

        const bgProp = `ctrl_${key}_bg`;
        const textProp = `ctrl_${key}_text`;
        const fontProp = `ctrl_${key}_font`;

        payload[bgProp] = bgVal || null;
        payload[textProp] = textVal || null;
        payload[fontProp] = fontVal || null;

        nested[bgProp] = bgVal;
        nested[textProp] = textVal;
        nested[fontProp] = fontVal;
    });

    let baseSocial = {};
    if (Array.isArray(existingSocialLinks)) {
        baseSocial = { items: existingSocialLinks };
    } else if (existingSocialLinks && typeof existingSocialLinks === "object") {
        baseSocial = { ...existingSocialLinks };
    }
    baseSocial.__button_controls = nested;

    return { fields: payload, socialLinksWithControls: baseSocial };
}
