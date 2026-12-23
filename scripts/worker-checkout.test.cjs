const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const payload = {
    customer_name:'Test',customer_phone:'777000000',phone:'777000000',
    payment_method:'cod',governorate:'صنعاء',address_details:'Street',
    shipping_address:{governorate:'صنعاء',full_address:'Street'},
    currency_code:'YER',currency:'YER',
    items:[{product_id:'00000000-0000-4000-8000-000000000001',
        quantity:1,unit_price_yer:100,total_price_yer:100}],
    subtotal_yer:100,shipping_yer:1500,total_yer:1600,
};
const bound = {...payload,customer_email:'buyer@example.test',email:'buyer@example.test',
    shipping_address:{...payload.shipping_address,account_ticket:'ticket'}};
async function submit(db,body,token) {
    const {storefrontRoute} = await import('./storefront-routes.mjs');
    return storefrontRoute(new Request('https://worker.test/api/orders',{
        method:'POST',headers:{'Content-Type':'application/json',...(token && {Authorization:'Bearer '+token})},
        body:JSON.stringify(body),
    }),{db,supabaseUrl:'https://db.test'});
}

test('Worker verifies the token and forwards the nested ticket once',async () => {
    let calls = 0;
    const db = {
        auth:{getUser:async token => {
            assert.equal(token,'session');
            return {data:{user:{id:'verified'}}};
        }},
        rpc:async (fn,args) => {
            assert.equal(fn,'ofra_submit_order');
            assert.deepEqual(args,{payload:bound,verified_buyer:'verified'});
            calls++;
            return {data:{order_number:'OFRA-test'}};
        },
    };
    const response = await submit(db,bound,'session');
    assert.equal(response.status,201);
    assert.deepEqual(await response.json(),{
        ok:true,persisted:true,order_number:'OFRA-test',order:{order_number:'OFRA-test'}
    });
    assert.equal(calls,1);
});

test('preflight passes through for the Worker CORS handler before route dispatch', async () => {
    const {storefrontRoute} = await import('./storefront-routes.mjs');
    const response = await storefrontRoute(new Request('https://worker.test/api/orders',{
        method:'OPTIONS',
        headers:{Origin:'https://store.test','Access-Control-Request-Headers':'authorization,content-type'},
    }),{});
    assert.equal(response,null);
});

test('local checkout preflight and API failures have readable CORS responses', async () => {
    const {withStoreCors} = await import('./storefront-routes.mjs');
    const local = 'http://127.0.0.1:8080';
    let sent = 0;
    const run = (method,origin) => withStoreCors(new Request('https://worker.test/api/orders',{
        method, headers:{origin,'Access-Control-Request-Method':'POST',
            'Access-Control-Request-Headers':'authorization,content-type'},
    }),[local],async () => { sent++; throw Error('private'); });
    const pre = await run('OPTIONS',local);
    assert.equal(pre.status,204);
    assert.match(pre.headers.get('Access-Control-Allow-Headers'),/Authorization, Content-Type/);
    assert.equal(pre.headers.get('Access-Control-Allow-Origin'),local);
    assert.equal((await run('POST',local+'1')).status,403);
    assert.equal(sent,0);
    const error = await run('POST',local);
    assert.equal(sent,1);
    assert.equal(error.status,503);
    assert.equal(error.headers.get('Access-Control-Allow-Origin'),local);
    assert.doesNotMatch(await error.text(),/private/);
});

test('invalid identity, client overrides and external receipts never reach storage', async () => {
    const db = {auth:{getUser:async () => ({error:'expired'})}};
    for (const [body,token,status] of [
        [payload,'session',401],[bound,null,401],[bound,'invalid',401],
        [{...payload,buyer_id:'other'},null,422],
        [{...payload,total_amount:1},null,422],
        [{...payload,payment_method:'transfer_wallet',payment_receipt_url:'https://other.test/x'},null,422],
    ]) assert.equal((await submit(db,body,token)).status,status);
});

test('COD is rejected outside Sanaa and the capital with a specific reason', async () => {
    let calls = 0;
    const invalidGovernorate = {...payload,governorate:'محافظة غير معتمدة',
        shipping_address:{...payload.shipping_address,governorate:'محافظة غير معتمدة'}};
    const invalidResponse = await submit({rpc:async () => { calls++; return {data:{order_number:'bad'}}; }},invalidGovernorate);
    assert.equal(invalidResponse.status,422);
    assert.deepEqual(await invalidResponse.json(),{ok:false,error:'invalid_order'});
    assert.equal(calls,0);

    const body = {...payload,governorate:'عدن',
        shipping_address:{...payload.shipping_address,governorate:'عدن'}};
    const response = await submit({rpc:async () => { calls++; return {data:{order_number:'bad'}}; }},body);
    assert.equal(response.status,422);
    assert.deepEqual(await response.json(),{ok:false,error:'cod_unavailable'});
    assert.equal(calls,0);
});

test('shipping prices use an active area price or the governorate base when it has no active areas', async () => {
    const {resolveShipping, normalizeShipping} = await import('../workers/ofra-store-api/shipping.mjs');
    const settings = {
        shipping_sanaa_yer: 1500,
        shipping_other_yer: 3500,
        shipping_zones: [
            {
                governorate:'عدن', fee_yer:3200, is_active:true,
                areas:[{id:'aden-mansoura',name:'المنصورة',fee_yer:2100,is_active:true}],
            },
            {governorate:'تعز',fee_yer:4100,is_active:true,areas:[]},
        ],
    };
    assert.equal(resolveShipping(settings,'عدن','aden-mansoura').feeYer,2100);
    assert.equal(resolveShipping(settings,'تعز').feeYer,4100);
    assert.equal(resolveShipping(settings,'حجة').feeYer,3500);
    assert.deepEqual(resolveShipping(settings,'عدن',null,'الميدان'),{
        feeYer:3200,
        governorate:normalizeShipping(settings).find(row=>row.governorate==='عدن'),
        area:null,
        customAreaName:'الميدان',
    });
    assert.throws(()=>resolveShipping(settings,'عدن',null,''),/shipping_zone_required/);
    assert.throws(()=>resolveShipping(settings,'عدن',null,'x'.repeat(121)),/invalid_shipping_area/);
    assert.throws(()=>resolveShipping(settings,'عدن','aden-mansoura','الميدان'),/invalid_shipping_area/);
    assert.ok(normalizeShipping(settings).some(row=>row.governorate==='البيضاء'));
    assert.ok(normalizeShipping(settings).some(row=>row.governorate==='سقطرى'));
    const legacy = normalizeShipping({
        shipping_sanaa_yer:1800,
        shipping_other_yer:3900,
        social_links:{__shipping_zones:[{governorate:'تعز',fee_yer:4500}]},
    });
    assert.equal(legacy.find(row=>row.governorate==='صنعاء').fee_yer,1800);
    assert.equal(legacy.find(row=>row.governorate==='تعز').fee_yer,4500);
    assert.throws(()=>resolveShipping(settings,'عدن'),/shipping_zone_required/);
    assert.throws(()=>resolveShipping(settings,'عدن','disabled-zone'),/invalid_shipping_zone/);
});

test('admin shipping areas add, edit, toggle, survive governorate changes and reload',async () => {
    const saved = {
        id:1,
        updated_at:'2026-01-01T00:00:00Z',
        shipping_zones:[{governorate:'عدن',fee_yer:3200,is_active:true,areas:[]}],
    };
    const elements = new Map();
    for (const id of [
        'shippingGovernorate','shippingGovernorateFee','shippingGovernorateActive',
        'shippingAreasTable','shippingAreaName','shippingAreaFee','shippingAreaActive',
        'saveShippingAreaButton','shippingStatus',
    ]) elements.set(id,{value:'',innerHTML:'',textContent:'',style:{},hidden:false});
    let id = 0;
    let failPatch = false;
    const errors = [];
    const sandbox = {
        window:{crypto:{randomUUID:()=>`area-${++id}`}},
        document:{getElementById:name=>elements.get(name)},
        sessionStorage:{value:'عدن',getItem(){return this.value;},setItem(_,value){this.value=value;}},
        escapeHtml:value=>String(value),
        showToast:()=>{},
        console:{info:()=>{},error:(...args)=>errors.push(args)},
        sbReq:async (path,method='GET',body) => {
            if (method==='PATCH') {
                if (failPatch) throw Object.assign(new Error('تعذر الحفظ'),{details:{message:'RLS denied'}});
                saved.shipping_zones=body.shipping_zones;
                saved.updated_at='2026-01-01T00:00:01Z';
            }
            return {data:[saved]};
        },
    };
    vm.runInNewContext(fs.readFileSync(require.resolve('../admin/js/shipping.js'),'utf8'),sandbox);
    await sandbox.window.loadShippingSettings();
    assert.equal(elements.get('shippingGovernorate').value,'عدن');

    elements.get('shippingAreaName').value='المنصورة';
    elements.get('shippingAreaFee').value='2100';
    elements.get('shippingAreaActive').value='true';
    await sandbox.window.saveShippingArea();
    assert.match(elements.get('shippingAreasTable').innerHTML,/المنصورة/);
    const storedArea=saved.shipping_zones.find(row=>row.governorate==='عدن').areas[0];
    assert.equal(storedArea.fee_yer,2100);

    sandbox.window.editShippingArea(storedArea.id);
    elements.get('shippingAreaName').value='المنصورة الجديدة';
    elements.get('shippingAreaFee').value='2300';
    await sandbox.window.saveShippingArea();
    assert.equal(saved.shipping_zones.find(row=>row.governorate==='عدن').areas[0].name,'المنصورة الجديدة');

    await sandbox.window.toggleShippingArea(storedArea.id);
    assert.equal(saved.shipping_zones.find(row=>row.governorate==='عدن').areas[0].is_active,false);
    sandbox.window.selectShippingGovernorate('تعز');
    sandbox.window.selectShippingGovernorate('عدن');
    await sandbox.window.loadShippingSettings();
    assert.equal(elements.get('shippingGovernorate').value,'عدن');
    assert.match(elements.get('shippingAreasTable').innerHTML,/المنصورة الجديدة/);

    failPatch=true;
    elements.get('shippingAreaName').value='لم تحفظ';
    elements.get('shippingAreaFee').value='100';
    await sandbox.window.saveShippingArea();
    assert.match(elements.get('shippingStatus').textContent,/RLS denied/);
    assert.ok(errors.length>0);
});

test('Worker reports missing Supabase configuration as a readable CORS error',async () => {
    const {default:worker}=await import('../workers/ofra-store-api/index.js');
    const response=await worker.fetch(new Request('https://api.test/api/settings'),{});
    assert.equal(response.status,500);
    assert.equal(response.headers.get('Access-Control-Allow-Origin'),'*');
    const body=await response.json();
    assert.equal(body.error,'Missing SUPABASE_URL or SUPABASE_ANON_KEY in Worker variables');
    assert.match(body.message,/SUPABASE_URL وSUPABASE_ANON_KEY/);
});

test('GET settings returns live shipping data and fails rather than caching defaults',async () => {
    const {default:worker}=await import('../workers/ofra-store-api/index.js');
    const originalFetch=global.fetch;
    const originalCaches=global.caches;
    global.caches={default:{match:async()=>null,put:async()=>{}}};
    global.fetch=async (input) => {
        const path=new URL(input).pathname;
        if (path==='/rest/v1/store_settings') {
            return Response.json([{
                shipping_zones:[{
                    governorate:'عدن',fee_yer:3200,is_active:true,
                    areas:[{id:'aden-zone',name:'المنصورة',fee_yer:2100,is_active:true}],
                }],
            }]);
        }
        if (path==='/rest/v1/payment_methods' || path==='/rest/v1/policies') {
            return Response.json([]);
        }
        throw new Error('unexpected upstream request');
    };
    try {
        const response=await worker.fetch(new Request('https://api.test/api/settings?audit=live'),{
            SUPABASE_URL:'https://db.test',
            SUPABASE_ANON_KEY:'test-anon',
        },{waitUntil:()=>{}});
        assert.equal(response.status,200);
        assert.equal(response.headers.get('Cache-Control'),'no-store, no-cache, max-age=0, must-revalidate');
        const body=await response.json();
        assert.equal(body.governorates.find(row=>row.governorate==='عدن').areas[0].id,'aden-zone');

        global.fetch=async () => { throw new TypeError('network unavailable'); };
        const failed=await worker.fetch(new Request('https://api.test/api/settings?audit=offline'),{
            SUPABASE_URL:'https://db.test',
            SUPABASE_ANON_KEY:'test-anon',
        },{waitUntil:()=>{}});
        assert.equal(failed.status,502);
        assert.equal((await failed.json()).error,'upstream_unavailable');
    } finally {
        global.fetch=originalFetch;
        if (originalCaches === undefined) delete global.caches;
        else global.caches=originalCaches;
    }
});

test('storefront sections and linked products are fresh and never read from CDN cache',async () => {
    const {default:worker}=await import('../workers/ofra-store-api/index.js');
    const originalFetch=global.fetch;
    const originalCaches=global.caches;
    let cacheReads=0;
    let cacheWrites=0;
    let sections=[{id:'first',title_ar:'القسم الأول',is_active:true,sort_order:1}];
    let failSections=false;
    let productSelect='';
    global.caches={default:{
        match:async()=>{cacheReads++;throw new Error('cache should not be read');},
        put:async()=>{cacheWrites++;throw new Error('cache should not be written');},
    }};
    global.fetch=async (input) => {
        const url=new URL(input);
        if (url.pathname==='/rest/v1/store_settings') {
            return Response.json([{store_name_ar:'أوفرا'}]);
        }
        if (url.pathname==='/rest/v1/home_sections') {
            if (failSections) return Response.json({message:'database offline'},{status:503});
            return Response.json(sections);
        }
        if (['/rest/v1/banners','/rest/v1/categories','/rest/v1/brands','/rest/v1/policies'].includes(url.pathname)) {
            return Response.json([]);
        }
        if (url.pathname==='/rest/v1/products') {
            productSelect=url.searchParams.get('select') || '';
            return Response.json([{
                id:'product-1',
                home_section_ids:['first'],
                tags:['featured'],
            }],{headers:{'Content-Range':'0-0/1'}});
        }
        throw new Error(`unexpected upstream request ${url.pathname}`);
    };
    const env={
        SUPABASE_URL:'https://db.test',
        SUPABASE_ANON_KEY:'test-anon',
    };
    const noStore = response => {
        assert.equal(response.headers.get('Cache-Control'),'no-store, no-cache, max-age=0, must-revalidate');
        assert.equal(response.headers.get('CDN-Cache-Control'),'no-store');
    };
    try {
        const first=await worker.fetch(new Request('https://api.test/api/storefront'),env);
        assert.equal(first.status,200);
        noStore(first);
        assert.equal((await first.json()).home_sections[0].id,'first');

        sections=[{id:'second',title_ar:'القسم الثاني',is_active:true,sort_order:2}];
        const second=await worker.fetch(new Request('https://api.test/api/storefront'),env);
        assert.equal(second.status,200);
        noStore(second);
        assert.equal((await second.json()).home_sections[0].id,'second');

        const products=await worker.fetch(new Request('https://api.test/api/products'),env);
        assert.equal(products.status,200);
        noStore(products);
        assert.match(productSelect,/home_section_ids/);
        assert.deepEqual((await products.json()).items[0].home_section_ids,['first']);

        failSections=true;
        const failed=await worker.fetch(new Request('https://api.test/api/storefront'),env);
        assert.equal(failed.status,502);
        noStore(failed);
        assert.equal((await failed.json()).error,'upstream_unavailable');
        assert.equal(cacheReads,0);
        assert.equal(cacheWrites,0);
    } finally {
        global.fetch=originalFetch;
        if (originalCaches===undefined) delete global.caches;
        else global.caches=originalCaches;
    }
});

test('Worker exposes only product JSONB variants that checkout can validate',async () => {
    const {default:worker}=await import('../workers/ofra-store-api/index.js');
    const originalFetch=global.fetch;
    const originalCaches=global.caches;
    let productSelect='';
    global.caches={default:{match:async()=>null,put:async()=>{}}};
    global.fetch=async (input) => {
        const url=new URL(input);
        const path=url.pathname;
        if (path==='/rest/v1/products') {
            productSelect=url.searchParams.get('select') || '';
            return Response.json([{
                id:'00000000-0000-4000-8000-000000000001',
                home_section_ids:['section-a'],
                has_variants:true,
                variants:[
                    {id:'',variant_id:'',name:'Red',option_name_ar:'Color',price:100,is_active:'true'},
                    {id:'primary-id',variant_id:'secondary-id',name:'Blue',price:110,is_active:true},
                    {id:'disabled',name:'Disabled',price:90,is_active:'false'},
                ],
            }],{headers:{'Content-Range':'0-0/1'}});
        }
        throw new Error(`unexpected upstream request ${path}`);
    };
    try {
        const response=await worker.fetch(new Request('https://api.test/api/products'),{
            SUPABASE_URL:'https://db.test',
            SUPABASE_ANON_KEY:'test-anon',
        },{waitUntil:()=>{}});
        assert.equal(response.status,200);
        assert.equal(response.headers.get('Cache-Control'),'no-store, no-cache, max-age=0, must-revalidate');
        assert.match(productSelect,/home_section_ids/);
        const product=(await response.json()).items[0];
        assert.deepEqual(product.home_section_ids,['section-a']);
        assert.equal(product.variants.length,2);
        assert.equal(product.variants[0].variant_id,null);
        assert.equal('id' in product.variants[0],false);
        assert.equal(product.variants[0].option_value_ar,'Red');
        assert.equal(product.variants[1].variant_id,'primary-id');
        assert.equal(product.variants[1].id,'primary-id');
    } finally {
        global.fetch=originalFetch;
        if (originalCaches === undefined) delete global.caches;
        else global.caches=originalCaches;
    }
});

test('Worker forwards custom areas at the governorate rate without an empty zone id',async () => {
    const {default:worker}=await import('../workers/ofra-store-api/index.js');
    const originalFetch=global.fetch;
    let rpcPayload;
    global.fetch=async (input,init) => {
        const url=new URL(input);
        if (url.pathname==='/rest/v1/store_settings') {
            return Response.json([{
                shipping_sanaa_yer:1500,
                shipping_other_yer:3500,
                shipping_zones:[{
                    governorate:'عدن',fee_yer:3200,is_active:true,
                    areas:[{id:'aden-mansoura',name:'المنصورة',fee_yer:2100,is_active:true}],
                }],
            }]);
        }
        if (url.pathname==='/rest/v1/rpc/ofra_submit_order') {
            rpcPayload=JSON.parse(init.body).payload;
            return Response.json({order_number:'OFRA-custom'});
        }
        throw new Error('unexpected upstream request');
    };
    try {
        const response=await worker.fetch(new Request('https://api.test/api/orders',{
            method:'POST',
            headers:{'Content-Type':'application/json'},
            body:JSON.stringify({
                customer_name:'Buyer',phone:'777000000',payment_method:'transfer_wallet',
                currency:'YER',
                payment_receipt_url:'https://db.test/storage/v1/object/authenticated/payment-receipts/receipts/abcdefghijklmnopqrstuvwx.gif',
                shipping_yer:9999,total_yer:3300,
                shipping_address:{
                    governorate:'عدن',full_address:'شارع السوق',custom_area_name:'الميدان',
                    shipping_zone_id:'',
                },
                items:[{product_id:'00000000-0000-4000-8000-000000000001',quantity:1,unit_price_yer:100}],
            }),
        }),{
            SUPABASE_URL:'https://db.test',
            SUPABASE_ANON_KEY:'test-anon',
            SUPABASE_SERVICE_ROLE_KEY:'test-service',
        });
        assert.equal(response.status,201);
        assert.equal(rpcPayload.shipping_yer,3200);
        assert.equal(rpcPayload.shipping_address.custom_area_name,'الميدان');
        assert.equal(rpcPayload.payment_receipt_url,'receipts/abcdefghijklmnopqrstuvwx.gif');
        assert.equal('shipping_zone_id' in rpcPayload.shipping_address,false);
        assert.equal(rpcPayload.items[0].product_id,'00000000-0000-4000-8000-000000000001');
        assert.equal(rpcPayload.total_yer,3300);
    } finally {
        global.fetch=originalFetch;
    }
});

test('Worker rejects blob, malformed and cross-project receipt references',async () => {
    const {default:worker}=await import('../workers/ofra-store-api/index.js');
    const originalFetch=global.fetch;
    let upstreamCalls=0;
    global.fetch=async () => { upstreamCalls++; throw new Error('must not fetch'); };
    try {
        for (const receipt of [
            'blob:https://store.test/receipt',
            'https://other.test/storage/v1/object/authenticated/payment-receipts/receipts/abcdefghijklmnopqrstuvwx.png',
            'receipts/bad%ZZ.png',
        ]) {
            const response=await worker.fetch(new Request('https://api.test/api/orders',{
                method:'POST',headers:{'Content-Type':'application/json'},
                body:JSON.stringify({
                    payment_method:'transfer_wallet',
                    payment_receipt_url:receipt,
                }),
            }),{
                SUPABASE_URL:'https://db.test',
                SUPABASE_ANON_KEY:'test-anon',
                SUPABASE_SERVICE_ROLE_KEY:'test-service',
            });
            assert.equal(response.status,400);
            assert.equal((await response.json()).error,'invalid_receipt');
        }
        assert.equal(upstreamCalls,0);
    } finally {
        global.fetch=originalFetch;
    }
});

test('Worker sanitizes invalid variant, invalid receipt and internal RPC errors',async () => {
    const {default:worker}=await import('../workers/ofra-store-api/index.js');
    const originalFetch=global.fetch;
    let rpcResponse={status:400,body:{message:'invalid_variant',details:'private database detail'}};
    global.fetch=async (input) => {
        const path=new URL(input).pathname;
        if (path==='/rest/v1/store_settings') {
            return Response.json([{shipping_zones:[]}]);
        }
        if (path==='/rest/v1/rpc/ofra_submit_order') {
            return Response.json(rpcResponse.body,{status:rpcResponse.status});
        }
        throw new Error(`unexpected upstream request ${path}`);
    };
    const env={
        SUPABASE_URL:'https://db.test',
        SUPABASE_ANON_KEY:'test-anon',
        SUPABASE_SERVICE_ROLE_KEY:'test-service',
    };
    const request=()=>new Request('https://api.test/api/orders',{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify(payload),
    });
    try {
        const variant=await worker.fetch(request(),env);
        assert.equal(variant.status,422);
        const variantBody=await variant.json();
        assert.equal(variantBody.error,'invalid_variant');
        assert.doesNotMatch(JSON.stringify(variantBody),/private database detail/);

        rpcResponse={status:400,body:{message:'invalid_receipt',details:'private database detail'}};
        const receipt=await worker.fetch(request(),env);
        assert.equal(receipt.status,400);
        const receiptBody=await receipt.json();
        assert.equal(receiptBody.error,'invalid_receipt');
        assert.match(receiptBody.message,/ارفع صورة جديدة/);
        assert.doesNotMatch(JSON.stringify(receiptBody),/private database detail/);

        rpcResponse={status:500,body:{message:'secret connection string'}};
        const internal=await worker.fetch(request(),env);
        assert.equal(internal.status,500);
        const internalBody=await internal.json();
        assert.equal(internalBody.error,'order_submission_failed');
        assert.doesNotMatch(JSON.stringify(internalBody),/secret connection string/);
    } finally {
        global.fetch=originalFetch;
    }
});

test('Worker fails checkout when shipping settings cannot be read',async () => {
    const {default:worker}=await import('../workers/ofra-store-api/index.js');
    const originalFetch=global.fetch;
    let rpcCalled=false;
    global.fetch=async (input) => {
        if (new URL(input).pathname==='/rest/v1/rpc/ofra_submit_order') {
            rpcCalled=true;
            return Response.json({order_number:'unexpected'});
        }
        throw new TypeError('network unavailable');
    };
    try {
        const response=await worker.fetch(new Request('https://api.test/api/orders',{
            method:'POST',headers:{'Content-Type':'application/json'},
            body:JSON.stringify({
                customer_name:'Buyer',phone:'777000000',payment_method:'cod',
                currency:'YER',shipping_address:{governorate:'صنعاء',full_address:'Street'},
                items:[{product_id:'00000000-0000-4000-8000-000000000001',quantity:1,unit_price_yer:100}],
            }),
        }),{
            SUPABASE_URL:'https://db.test',
            SUPABASE_ANON_KEY:'test-anon',
            SUPABASE_SERVICE_ROLE_KEY:'test-service',
        });
        assert.equal(response.status,502);
        assert.equal(response.headers.get('Access-Control-Allow-Origin'),'*');
        assert.equal((await response.json()).error,'upstream_unavailable');
        assert.equal(rpcCalled,false);
    } finally {
        global.fetch=originalFetch;
    }
});

test('Worker converts upstream network errors into readable JSON with CORS',async () => {
    const {default:worker}=await import('../workers/ofra-store-api/index.js');
    const originalFetch=global.fetch;
    global.fetch=async (input) => {
        const url=new URL(input);
        if (url.pathname==='/rest/v1/store_settings') {
            return Response.json([{shipping_zones:[]}]);
        }
        throw new TypeError('network unavailable');
    };
    try {
        const response=await worker.fetch(new Request('https://api.test/api/orders',{
            method:'POST',headers:{'Content-Type':'application/json'},
            body:JSON.stringify({
                customer_name:'Buyer',phone:'777000000',payment_method:'cod',
                currency:'YER',shipping_address:{governorate:'صنعاء',full_address:'Street'},
                items:[{product_id:'00000000-0000-4000-8000-000000000001',quantity:1,unit_price_yer:100}],
            }),
        }),{
            SUPABASE_URL:'https://db.test',
            SUPABASE_ANON_KEY:'test-anon',
            SUPABASE_SERVICE_ROLE_KEY:'test-service',
        });
        assert.equal(response.status,502);
        assert.equal(response.headers.get('Access-Control-Allow-Origin'),'*');
        const body=await response.json();
        assert.equal(body.error,'upstream_unavailable');
        assert.match(body.message,/تعذر الاتصال/);
    } finally {
        global.fetch=originalFetch;
    }
});

test('invalid variants reach clients with instructions limited to the affected item', async () => {
    let calls = 0;
    const response = await submit({
        rpc:async () => {
            calls++;
            return {error:{code:'P0001',message:'invalid_variant'}};
        },
    },payload);
    assert.equal(response.status,422);
    assert.deepEqual(await response.json(),{
        ok:false,
        error:'invalid_variant',
        message:'تغيّر أحد خيارات منتج في السلة. أزل هذا العنصر وحده، ثم أعد اختيار الخيار المتاح من صفحة المنتج وأضفه مجدداً؛ اترك بقية السلة كما هي.',
    });
    assert.equal(calls,1);
});

test('receipt URLs and keys normalize same-project private Unicode receipt paths', async () => {
    const path = 'receipts/abcdefghijklmnopqrstuvwx.gif';
    const prefix = 'https://db.test/storage/v1/object/authenticated/payment-receipts/';
    const body = {...payload,payment_method:'transfer_wallet',payment_receipt_url:prefix+path};
    body.receipt_url = body.payment_receipt_url;
    let calls = 0;
    const expected = new Set([path,'receipts/إيصال-١٢٣_2026.photo.png']);
    const db = {rpc:async (_,args) => {
        calls++;
        assert.ok(expected.has(args.payload.payment_receipt_url));
        return {data:{order_number:'OFRA-receipt'}};
    }};
    assert.equal((await submit(db,body)).status,201);
    for (const ref of [
        prefix+'receipts/'+encodeURIComponent('إيصال-١٢٣_2026.photo.png'),
        'receipts/إيصال-١٢٣_2026.photo.png',
    ]) {
        const response = await submit(db,{...body,receipt_url:ref,payment_receipt_url:ref});
        assert.equal(response.status,201);
    }
    for (const ref of [
        'https://other.test/storage/v1/object/authenticated/payment-receipts/'+path,
        'https://db.test/storage/v1/object/public/payment-receipts/'+path,
        'https://db.test/storage/v1/object/authenticated/store-media/'+path,
        prefix+path+'?token=secret',
        prefix+'receipts/../short.png',
        prefix+'receipts/abcdefghijklmnopqrstuvwx.svg',
        prefix+'receipts/abcdefghijklmnopqrstuvwx.exe',
    ]) {
        const response = await submit(db,{...body,receipt_url:ref,payment_receipt_url:ref});
        assert.equal(response.status,422);
        assert.deepEqual(await response.json(),{ok:false,error:'invalid_receipt'});
    }
    assert.equal(calls,3);
});

test('ticket RPC and thrown storage errors have safe responses', async () => {
    const invalidTicket = await submit({
        auth:{getUser:async () => ({data:{user:{id:'verified'}}})},
        rpc:async () => ({error:{message:'invalid_ticket'}}),
    },bound,'session');
    assert.equal(invalidTicket.status,401);
    assert.deepEqual(await invalidTicket.json(),{ok:false,error:'invalid_ticket'});

    const authFailure = await submit({
        auth:{getUser:async () => { throw new Error('secret auth detail'); }},
    },bound,'session');
    assert.equal(authFailure.status,401);
    assert.doesNotMatch(await authFailure.text(),/secret/);

    const rpcFailure = await submit({
        rpc:async () => { throw new Error('secret database detail'); },
    },payload);
    assert.equal(rpcFailure.status,503);
    assert.doesNotMatch(await rpcFailure.text(),/secret/);
});

test('guest transfers use private keys and server errors never trigger a fallback', async () => {
    const path = 'receipts/abcdefghijklmnopqrstuvwx.png';
    const body = {...payload,payment_method:'transfer_wallet',
        payment_receipt_url:'https://db.test/storage/v1/object/authenticated/payment-receipts/'+path};
    body.receipt_url = body.payment_receipt_url;
    for (const [message,status] of [['price_changed',422],['internal detail',503]]) {
        const response = await submit({rpc:async (_,args) => {
            assert.equal(args.verified_buyer,null);
            assert.equal(args.payload.payment_receipt_url,path);
            return {error:{message}};
        }},body);
        assert.equal(response.status,status);
        assert.doesNotMatch(await response.text(),/internal detail/);
    }
});

test('legacy checkout submits to the Worker only and keeps the cart on rejection', async () => {
    const vm = require('node:vm');
    const code = require('node:fs').readFileSync(require.resolve('../storefront/js/store-checkout.js'),'utf8');
    let calls = 0, cleared = false;
    const Checkout = vm.runInNewContext(code + '\nOfraStoreCheckout', {
        fetch:async (url,options) => {
            assert.equal(url,'https://ofra-store-api.aseelabwahd.workers.dev/api/orders');
            assert.equal(options.headers.Authorization,'Bearer session');
            const parsed = JSON.parse(options.body);
            assert.equal(parsed.shipping_address.account_ticket,'ticket');
            assert.equal(parsed.total_yer,1600);
            calls++;
            return Response.json({ok:false,error:'price_changed'},{status:422});
        },
    });
    const cart = Object.create(Checkout.prototype);
    cart.cart = [{product_id:'00000000-0000-4000-8000-000000000001',unit_price:100,quantity:1}];
    cart.clearCart = () => { cleared=true; };
    const sessionClient = {
        auth:{getSession:async () => ({data:{session:{access_token:'session'}}})},
        rpc:async name=>{assert.equal(name,'ofra_checkout_ticket');return {data:'ticket'};},
    };
    await assert.rejects(cart.submitOrder({sessionClient,customerName:'Buyer',customerPhone:'777000000',
        governorate:'صنعاء',fullAddress:'Street',paymentMethod:'cod',shippingFee:1500}),/لم يتأكد/);
    assert.equal(calls,1);
    assert.equal(cleared,false);
});
