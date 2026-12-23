const test = require('node:test');
const assert = require('node:assert/strict');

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
    const path = 'receipts/abcdefghijklmnopqrstuvwx.png';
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
