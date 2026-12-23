const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function bannerForm(values, window = {}) {
    const document = {
        readyState: 'loading',
        addEventListener() {},
        getElementById(id) { return id in values ? { value: values[id], options: [{},{}] } : null; }
    };
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../admin/js/banners-brands.js'), 'utf8'), {window, document, URL, console});
    return window;
}

const form = {
    b_target_type: 'section', b_target_value: 'destination',
    b_desktop_image_url: 'https://example.org/banner.png',
    b_slide_interval_sec: '3', b_slide_mode: 'swipe',
    b_title_color: '#ccaa33', b_section_id: 'location'
};

test('Banner location and click target are independent', () => {
    const p = bannerForm(form, {bannerGalleryImages: ['image1', 'image2']}).buildBannerPayload();
    assert.equal(p.slide_mode, 'swipe');
    assert.equal(p.title_color, '#CCAA33');
    assert.equal(p.slide_interval_ms, 3000);
    assert.equal(p.section_id, 'location');
    assert.equal(p.target_type, 'section');
    assert.equal(p.target_value, 'destination');
    assert.equal(Array.from(p.gallery_images).length, 2);
    assert.equal(p.position, 'hero');
    assert.ok(!('placement' in p));
    assert.ok(!('images' in p));
    assert.ok(!('extra_images' in p));
    assert.ok(!('show_cta' in p));
});

test('A video banner requires a video URL before saving', async () => {
    const values = {...form, b_media_type: 'video', b_video_url: ''};
    const ui = bannerForm(values, {showToast() {}, toast() {}});
    await assert.rejects(ui.saveBanner(), /أدخل رابط الفيديو/);
});

test('Video banners reject non-web URLs', async () => {
    const values = {...form, b_media_type: 'video', b_video_url: 'javascript:alert(1)'};
    const ui = bannerForm(values, {showToast() {}, toast() {}});
    await assert.rejects(ui.saveBanner(), /رابط الفيديو غير صالح/);
});

test('A write returning zero rows must not report success', async () => {
    const values = {...form, b_section_id: ''};
    const ui = bannerForm(values, {sbReq: async () => ({data: []}), showToast() {}});
    await assert.rejects(ui.saveBanner(), /لم يتم حفظ البانر/);
});

test('Unsafe external link is rejected before saving', async () => {
    const ui = bannerForm({...form, b_section_id: '', b_target_type: 'url', b_target_value: 'javascript:void(0)'}, {showToast() {}});
    await assert.rejects(ui.saveBanner(), /رابط غير صالح/);
});

test('Mobile back icon saves independently of the existing header settings', () => {
    const src = fs.readFileSync(path.join(__dirname, '../admin/js/ofra-customization-patch.js'), 'utf8');
    const fields = {
        header_icon_back_color: '#112233',
        header_icon_back_bg_color: '#ffeecc',
        header_icon_back_image: 'https://example.org/back.png'
    };
    const existing = { menu: { color: '#556677', image_url: 'menu.png' }, back: { extra: true } };
    const ctx = {
        window: { ofraHeaderSettings: { header_icons: existing } },
        document: {querySelector(selector) {
            const key = selector.split('"')[1];
            return key in fields ? {value: fields[key]} : null;
        }},
        localStorage: {setItem() {}}, STORAGE_KEY_HEADER: 'header',
        applyHeaderStateToDom() {}, console
    };
    const segment = (start, end) => src.slice(src.indexOf(start), src.indexOf(end, src.indexOf(start)));
    const state = vm.runInNewContext([
        segment('const HEADER_ITEMS =', 'const SOCIAL_BRAND_STYLES'),
        segment('function normalizeHex(', 'function isHexLikeString('),
        segment('function persistHeaderState()', 'function matchHeaderCandidateForKey('),
        'persistHeaderState()'
    ].join('\n'), ctx);
    assert.equal(state.icons.back.color, fields.header_icon_back_color);
    assert.equal(state.icons.back.bg_color, fields.header_icon_back_bg_color);
    assert.equal(state.icons.back.image_url, fields.header_icon_back_image);
    assert.equal(state.icons.back.extra, true);
    assert.equal(state.icons.menu, existing.menu);
});
