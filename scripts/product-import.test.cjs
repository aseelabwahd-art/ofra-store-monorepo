const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function importer() {
    const requests = [];
    const messages = [];
    const context = {
        window: {},
        document: {
            getElementById: () => null,
            querySelectorAll: () => [{ checked: true, dataset: { field: 'stock_quantity' } }],
        },
        sbReq: async (url, method, rows) => requests.push(rows),
        showToast: message => messages.push(message),
        requests, messages,
    };
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../admin/js/products.js'), 'utf8'), context);
    context.loadProducts = async () => {};
    context.submit = rows => {
        context.rows = rows;
        return vm.runInContext('pendingImportProducts = rows; confirmMappedImport()', context);
    };
    return context;
}

test('Shopify keeps multiline descriptions, groups variants and warns about free products', () => {
    const app = importer();
    delete app.document;
    const products = app.parseShopifyProductsCsv(
        'Handle,Title,Body (HTML),Variant Price,Option1 Value,Variant Inventory Qty,Published\n' +
        'a,First,"first line\nsecond line",10,Red,2,true\na,,,10,Blue,3,\n' +
        'b,Second,,0,Default Title,,true\nc,Third,,0,Default Title,,false');
    assert.equal(products.length, 3);
    assert.equal(products[0].variants.length, 2);
    assert.equal(products[0].stock_quantity, 5);
    assert.match(products[0].description_ar, /second line/);
    assert.match(app.importWarnings(products), /2 منتج.*\n.*1 منتج/);
});

test('mixed batches preserve missing inventory, explicit zero and unchecked SKU', async () => {
    const app = importer();
    const rows = app.normalizeImportedRows([
        {name_ar:'A', sku:'a', stock_quantity:0},
        {name_ar:'B', sku:'b', stock_quantity:'0'},
        {name_ar:'C', sku:'c', is_active:'false'},
    ]);
    assert.equal(rows[2].is_active, false);
    await app.submit(rows);
    assert.equal(app.requests.length, 2);
    assert.equal(app.requests[0].length, 2);
    for (const row of app.requests[0]) assert.equal(row.stock_quantity, 0);
    assert.ok(!('stock_quantity' in app.requests[1][0]));
    for (const row of app.requests.flat()) assert.ok(!('sku' in row));
});

test('duplicate slugs stop before any write', async () => {
    const app = importer();
    await app.submit([{name_ar:'A',slug:'same'}, {name_ar:'B',slug:'same'}]);
    assert.equal(app.requests.length, 0);
    assert.match(app.messages[0], /مكررة/);
});

test('long identifiers retain distinct stable suffixes and SKU has a fallback', () => {
    const app = importer();
    const prefix = 'a'.repeat(105);
    const products = ['1', '2'].map(end => ({
        name_ar: end, slug: prefix + end, sku: ' ', variants: [{sku: prefix + 'v' + end}],
        badge_text: prefix, name_en: 'a'.repeat(99) + '🌷b',
    }));
    const fields = ['sku', 'badge_text', 'name_en'];
    const rows = app.sanitizeProductsForDb(products, fields);
    for (const key of ['slug', 'sku', 'badge_text', 'name_en']) {
        assert.equal(Array.from(rows[0][key]).length, 100);
    }
    assert.ok(rows[0].name_en.endsWith('🌷'));
    for (const key of ['slug', 'sku']) assert.notEqual(rows[0][key], rows[1][key]);
    assert.deepEqual(rows, app.sanitizeProductsForDb(products, fields));
    assert.notEqual(rows[0].sku, rows[0].slug);
    const [fallback] = app.sanitizeProductsForDb([{name_ar:'A', sku:' '}], fields);
    assert.ok(fallback.slug);
    assert.equal(fallback.sku, fallback.slug);
});

test('JSON links resolve by ID, name or slug and unknown links do not overwrite existing data', async () => {
    const app = importer();
    app.window.state = {
        categories: [{id:'c', name_ar:'عطور'}],
        brands: [{id:'b', slug:'brand'}],
        sections: [{id:'s', title_ar:'جديد'}, {id:'t', slug:'top'}],
    };
    const fields = ['category_id', 'brand_id', 'home_section_ids'];
    const products = app.normalizeImportedRows([
        {name_ar:'A', category_id:'c', brand_name:'Brand', home_section_ids:['جديد','t','s']},
        {name_ar:'B', category_name:'عطور', brand_id:'b', home_section_ids:'["top"]'},
        {name_ar:'C', category_id:'bad', brand_id:'bad', home_section_ids:'s,bad'},
    ]);
    app.document.querySelectorAll = () => fields.map(field => ({checked:true, dataset:{field}}));
    await app.submit(products);
    assert.equal(app.requests.length, 2);
    const [a,b,c] = app.requests.flat();
    for (const row of [a,b]) {
        assert.equal(row.category_id, 'c');
        assert.equal(row.brand_id, 'b');
    }
    assert.deepEqual([...a.home_section_ids], ['s','t']);
    assert.deepEqual([...b.home_section_ids], ['t']);
    for (const key of fields) assert.ok(!(key in c));
    const [withDefaults] = app.sanitizeProductsForDb([products[2]], fields, 'c', 'b');
    assert.equal(withDefaults.category_id, 'c');
    assert.equal(withDefaults.brand_id, 'b');
});

test('Shopify custom relationship columns survive parsing and unchecked fields are omitted', () => {
    const app = importer();
    delete app.document;
    app.window.state = {categories:[{id:'c'}], brands:[{id:'b'}], sections:[{id:'s'}]};
    const products = app.parseShopifyProductsCsv('Handle,Title,category_id,brand_id,home_section_ids\na,A,c,b,s');
    const fields = ['category_id','brand_id','home_section_ids'];
    const [row] = app.sanitizeProductsForDb(products, fields);
    assert.equal(row.category_id, 'c');
    assert.equal(row.brand_id, 'b');
    assert.deepEqual([...row.home_section_ids], ['s']);
    const [minimal] = app.sanitizeProductsForDb(products, []);
    for (const key of fields) assert.ok(!(key in minimal));
    app.window.state.categories[0].name_ar = 'عطور';
    const byType = app.parseShopifyProductsCsv('Handle,Title,Product Category,Type\nb,B,Uncategorized,عطور');
    assert.equal(app.sanitizeProductsForDb(byType, fields)[0].category_id, 'c');
    assert.match(app.importWarnings(byType), /الفئة 1، البراند 0، أقسام الرئيسية 0/);
});

test('duplicate SKU across distinct slugs stops before any batch', async () => {
    const app = importer();
    app.document.querySelectorAll = () => [{checked:true, dataset:{field:'sku'}}];
    const products = app.normalizeImportedRows([
        {name_ar:'A',slug:'one',sku:'same'}, {name_ar:'B',slug:'two',sku:'same'},
    ]);
    await app.submit(products);
    assert.equal(app.requests.length, 0);
    assert.match(app.messages[0], /SKU/);
});

test('product links, media and variants match the local products table and listing projection', async () => {
    const schema = fs.readFileSync(path.join(__dirname, '../supabase/01_to_05_unified_ofra_schema.sql'), 'utf8');
    const table = schema.match(/create table if not exists public\.products\s*\(([\s\S]+?)\n\);/i)[1];
    const {sectionProductFields} = await import('./storefront-routes.mjs');
    const app = importer();
    app.window.state = {categories:[{id:'c'}], brands:[{id:'b'}], sections:[{id:'s'}]};
    const product = {
        name_ar:'A', slug:'item', sku:'a', category_id:'c', brand_id:'b',
        home_section_ids:['s'], variants:[{sku:'red',option_name:'red',price:1}],
        gallery_images:['https://example.test/gallery.jpg'],
        description_images:['https://example.test/details.jpg'],
    };
    const [row] = app.sanitizeProductsForDb(app.normalizeImportedRows([product]), Object.keys(product));
    for (const [name,value] of Object.entries(product)) {
        const type = Array.isArray(value) ? 'jsonb' : name.endsWith('_id') ? 'uuid' : 'text';
        assert.match(table, new RegExp('\\b'+name+'\\s+'+type+'\\b','i'));
        assert.equal(JSON.stringify(row[name]),JSON.stringify(value),name);
        if (type !== 'text') assert.ok(sectionProductFields.split(',').includes(name), name);
    }
});
