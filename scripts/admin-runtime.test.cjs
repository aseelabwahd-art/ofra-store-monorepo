const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function load(context, file) {
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../admin/js', file), 'utf8'), context);
}

test('auth preserves transport, sends a session only to its own project and resets on switch', async () => {
    const calls = [];
    const ctx = {
        URL, Headers, location: {href:'https://panel.test/'},
        SB_URL:'https://db.test', SB_KEY:'public',
        sessionStorage: {
            getItem: () => JSON.stringify({project:'https://db.test', access_token:'test-only', expires_at: 4000000000}),
            removeItem() {},
        },
        fetch: async (url, options) => { calls.push(options); return {ok:true, status:200}; },
    };
    ctx.window = ctx;
    load(ctx, 'store-network.js');
    const transport = ctx.ofraRequest;
    load(ctx, 'auth.js');
    assert.equal(ctx.ofraRequest, transport);
    await ctx.ofraRequest(ctx.SB_URL + '/rest/v1/products', {headers:{Authorization:'Bearer public'}});
    await ctx.ofraRequest('https://static.test/image');
    ctx.OfraAdminAuth.resetProject();
    await ctx.ofraRequest(ctx.SB_URL + '/rest/v1/products');
    assert.equal(calls[0].headers.get('Authorization'), 'Bearer test-only');
    assert.equal(calls[1].headers, undefined);
    assert.equal(calls[2].headers, undefined);
});

test('network errors retain status and database code without exposing server details', async () => {
    const ctx = {window:{}, localStorage:{getItem:()=>null},
        document:{getElementById:id=>id==='hiddenFilePicker'?{addEventListener(){}}:null}, showToast(){}};
    load(ctx, 'config.js');
    for (const [status, code] of [[400,'22001'],[400,'other'],[401],[403],[404]]) {
        ctx.window.ofraRequest = async () => ({ok:false,status,text:async()=>JSON.stringify({code,message:'internal details'})});
        await assert.rejects(ctx.sbReq('products'), e => e.status === status && e.code === code &&
            e.message.includes(code === '22001' ? code : String(status)) && !e.message.includes('internal details'));
    }
});

test('section readers share pending work and retry after failure', async () => {
    let calls = 0;
    const ctx = {document:{readyState:'loading',addEventListener(){},getElementById:()=>null,querySelector:()=>null},
        window:{sbFetch:async()=>{calls++;throw Error('offline');}}};
    load(ctx,'sections-categories-fix.js');
    const first = ctx.window.loadHomeSections();
    assert.equal(first, ctx.window.loadHomeSections());
    await assert.rejects(first,/offline/);
    await assert.rejects(ctx.window.loadHomeSections(),/offline/);
    assert.equal(calls,2);
});

test('search debounces input, encodes delimiters and ignores a late result', async () => {
    let callback, resolveFirst;
    const search = {value:'a&b#1'};
    const queries = [];
    const ctx = {document:{getElementById:id=>id==='p_search'?search:null},
        clearTimeout(){callback=null;}, setTimeout(fn){callback=fn; return 1;},
        sbReq: query => {
            queries.push(query);
            if (queries.length === 1) return new Promise(resolve=>{resolveFirst=resolve;});
            return {data:[{id:'new'}]};
        }};
    load(ctx,'products.js');
    ctx.scheduleProductSearch();
    ctx.scheduleProductSearch();
    assert.equal(queries.length,0);
    const first = callback();
    assert.match(queries[0], /a%26b%231/);
    search.value='next';
    await ctx.loadProducts(1);
    resolveFirst({data:[{id:'old'}]});
    await first;
    assert.equal(vm.runInContext('productsCacheById.has("new")',ctx),true);
});

test('mobile admin menu opens, closes after tab selection and handles Escape', () => {
    const listeners = {};
    const classes = new Set();
    const attributes = {};
    let scrolled = false;
    const navButton = {dataset:{tab:'products'},classList:{contains:name=>name==='active'}};
    const menuButton = {setAttribute:(name,value)=>{attributes[name]=value;}};
    const ctx = {
        MutationObserver: class { observe() {} },
        setInterval:()=>0,
        window:{matchMedia:()=>({matches:true})},
        document: {
            body:{classList:{
                add:name=>classes.add(name),
                remove:name=>classes.delete(name),
                contains:name=>classes.has(name),
            }},
            readyState:'loading',
            addEventListener:(name,callback)=>{listeners[name]=callback;},
            querySelector:selector=>selector==='.mobile-menu-toggle'?menuButton:null,
            getElementById:id=>id==='tab-products'?{scrollIntoView:()=>{scrolled=true;}}:null,
        },
    };
    load(ctx,'ui.js');

    ctx.toggleAdminMenu();
    assert.equal(classes.has('admin-nav-open'),true);
    assert.equal(attributes['aria-expanded'],'true');
    listeners.click({target:{closest:()=>navButton}});
    assert.equal(classes.has('admin-nav-open'),false);
    assert.equal(attributes['aria-expanded'],'false');
    assert.equal(scrolled,true);

    ctx.toggleAdminMenu();
    listeners.keydown({key:'Escape'});
    assert.equal(classes.has('admin-nav-open'),false);
});
