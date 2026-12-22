const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const load = file => fs.readFileSync(require.resolve('../' + file), 'utf8');
const base = 'https://db.test';
const key = 'receipts/abcd1234.jpg';
const endpoint = '/object/sign/payment-receipts/' + key;

test('migration defaults to a dry run and verifies moved bytes', async () => {
    const source = load('scripts/migrate-receipts.mjs').replace("import { createHash } from 'node:crypto';", '');
    const calls = [];
    const ctx = {
        URL, Buffer, createHash:require('node:crypto').createHash,
        process:{env:{SUPABASE_URL:base,SUPABASE_SERVICE_ROLE_KEY:'fake'},argv:[]},
        fetch:async (url, options) => {
            calls.push({url, options});
            if (url.endsWith('/list/store-media')) return Response.json([
                {name:'abcd1234.jpg',metadata:{size:4,mimetype:'image/jpeg'}},
                {name:'bad.svg',metadata:{size:4,mimetype:'image/svg+xml'}},
            ]);
            return new Response(new Uint8Array([255,216,255,224]));
        },
    };
    const run = () => vm.runInNewContext('(async () => {' + source + '})()',ctx);
    await run();
    assert.equal(calls.length,1);
    assert.equal(ctx.process.exitCode,1);
    ctx.process.argv.push('--apply');
    await run();
    assert.equal(calls.length,5);
    assert.equal(calls[3].url,base + '/storage/v1/object/move');
    assert.deepEqual(JSON.parse(calls[3].options.body),{
        bucketId:'store-media',sourceKey:key,destinationBucket:'payment-receipts',destinationKey:key,
    });
    assert.equal(calls[4].url,base + '/storage/v1/object/authenticated/payment-receipts/' + key);
});

test('preview signs only local receipt paths with the active staff session', async () => {
    const img = {style:{},removeAttribute(k) { delete this[k]; }};
    const modal = {classList:{add(){},remove(){}},style:{}};
    const status = {hidden:true,textContent:''};
    const calls = [];
    let permitted = true, signedURL = endpoint + '?token=temporary', errors = 0;
    const ctx = {
        URL, Headers, URLSearchParams, SB_URL:base, SB_KEY:'public',
        location:{href:'https://panel.test/'},
        sessionStorage:{getItem:() => JSON.stringify({project:base, access_token:'staff', expires_at:4000000000})},
        OfraAccess:{can:name => permitted && name === 'orders.read'},
        showToast:() => errors++,
        fetch:async (url, options) => {
            calls.push({url,options});
            return {ok:true,json:async () => ({signedURL})};
        },
    };
    ctx.window = ctx;
    vm.runInNewContext(load('admin/js/auth.js'), ctx);
    ctx.document = {readyState:'loading',addEventListener(){},
        getElementById:id => id === 'receiptModalImg' ? img
            : id === 'receiptModalStatus' ? status : modal};
    vm.runInNewContext(load('admin/js/orders.js'), ctx);
    for (const ref of ['https://other.test/' + key,'receipts/../x.jpg',key+'?token=x','data:image/png,x']) {
        await ctx.openReceiptModal(ref);
    }
    permitted = false;
    await ctx.openReceiptModal(key);
    assert.equal(calls.length,0);
    permitted = true;
    await ctx.openReceiptModal(base + '/storage/v1/object/public/store-media/' + key);
    assert.equal(calls[0].url,base + '/storage/v1' + endpoint);
    assert.equal(calls[0].options.headers.get('Authorization'),'Bearer staff');
    assert.equal(JSON.parse(calls[0].options.body).expiresIn,60);
    assert.equal(img.src,base + '/storage/v1' + signedURL);
    assert.equal(modal.style.display,'flex');
    signedURL = base + endpoint + '?token=absolute';
    await ctx.openReceiptModal(key);
    assert.equal(img.src,base + '/storage/v1' + endpoint + '?token=absolute');
    ctx.closeReceiptModal();
    assert.equal(img.src,undefined);
    assert.equal(modal.style.display,'none');
    const pending = ctx.openReceiptModal(key);
    ctx.closeReceiptModal();
    await pending;
    assert.equal(img.src,undefined);
    signedURL = 'https://other.test/image';
    await ctx.openReceiptModal(base + '/storage/v1/object/authenticated/payment-receipts/' + key);
    assert.equal(img.src,undefined);
    assert.equal(errors,1);
    const old = '/object/sign/store-media/' + key;
    ctx.ofraRequest = async url => {
        calls.push({url});
        return url.endsWith(old) ? Response.json({signedURL:old+'?token=legacy'})
            : new Response(null,{status:404});
    };
    await ctx.openReceiptModal(base + '/storage/v1/object/public/store-media/' + key);
    assert.equal(img.src,base + '/storage/v1' + old + '?token=legacy');
    img.onload();
    assert.equal(status.hidden,true);
    assert.equal(img.style.display,'block');
    const before = calls.length;
    await ctx.openReceiptModal(key);
    assert.equal(calls.length,before+1);
    assert.equal(img.src,undefined);
    ctx.ofraRequest = async () => Response.json({signedURL:endpoint.replace('abcd1234','other')+'?token=bad'});
    await ctx.openReceiptModal(key);
    assert.equal(img.src,undefined);
});

test('orders show a per-row receipt preview without the global receipt dock', async () => {
    const table = {innerHTML:''};
    const body = {style:{},appendChild(){}};
    const nodes = {
        orderMessage:{textContent:''},
        orderCreator:{},
        ordersTable:table,
        createOrderForm:{},
    };
    const ctx = {
        URL,SB_URL:base,SB_KEY:'public',
        window:{
            __OFRA_STRONG_ORDER_ALERT__:true,
            state:{},
            OfraAccess:{
                require:async()=>{},
                can:()=>false,
                rpc:async()=>[{
                    id:'order-1',
                    order_number:'OFRA-1',
                    order_status:'pending_review',
                    payment_receipt_url:key,
                }],
            },
        },
        document:{
            body,
            getElementById:id=>nodes[id] ?? null,
            addEventListener(){},
        },
    };
    vm.runInNewContext(load('admin/js/orders.js'),ctx);
    assert.equal(await ctx.loadOrders(),true);
    assert.match(table.innerHTML,/معاينة الإيصال/);
    assert.match(table.innerHTML,/openReceiptModal\(this\.dataset\.url\)/);
    assert.equal(nodes.ofraBottomReceiptsBar,undefined);
    assert.equal(body.style.paddingBottom,undefined);
});

test('web upload checks size, signature and MIME and ignores the product bucket', async () => {
    const calls = [];
    const ctx = {crypto,fetch:async (url,opts) => {calls.push({url,opts});return {ok:true};}};
    const Checkout = vm.runInNewContext(load('storefront/js/store-checkout.js') + '\nOfraStoreCheckout',ctx);
    const checkout = Object.create(Checkout.prototype);
    checkout.sync = {url:base,anonKey:'sb_publishable_test',bucket:'store-media'};
    const jpg = new Uint8Array([255,216,255,224]);
    for (const file of [new File([jpg],'x.png',{type:'image/png'}),
        new File([jpg],'x.jpg',{type:'text/plain'}),
        new File([],'x.jpg',{type:'image/jpeg'}),
        {size:5242881,name:'x.jpg',type:'image/jpeg'}]) {
        await assert.rejects(checkout.uploadReceipt(file));
    }
    assert.equal(calls.length,0);
    const ref = await checkout.uploadReceipt(new File([jpg],'x.jpg',{type:'image/jpeg'}));
    assert.match(calls[0].url,/object\/payment-receipts\/receipts\/[a-f0-9]{24}\.jpg$/);
    assert.equal(calls[0].opts.headers['x-upsert'],undefined);
    assert.equal(ref,calls[0].url.replace('/object/','/object/authenticated/'));
});
