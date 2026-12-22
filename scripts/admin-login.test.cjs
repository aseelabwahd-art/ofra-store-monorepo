const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const auth = require('node:fs').readFileSync(require.resolve('../admin/js/auth.js'),'utf8');

function panel() {
    const storage = new Map();
    const calls = [], elements = [];
    const element = tag => {
        const node = {tag, textContent:'', style:{}, appendChild(){}, focus(){}, addEventListener(){},
            setAttribute(){}, isConnected:true, remove(){this.isConnected = false;}};
        elements.push(node);
        return node;
    };
    const user = {email:'staff@example.org', id:'test-user', phone_confirmed_at:null};
    const ctx = {
        crypto, URL, URLSearchParams, TextEncoder, btoa, AbortSignal, isSecureContext:true,
        SB_URL:'https://db.test', SB_KEY:'public',
        location:{origin:'https://shop.test', pathname:'/admin/', hash:'', search:'',
            assign(url){this.next = new URL(url);}},
        history:{replaceState(){}},
        document:{getElementById(){}, querySelector(){}, body:element('body'), createElement:element},
        sessionStorage:{getItem:key=>storage.get(key), setItem:(k,v)=>storage.set(k,v), removeItem:k=>storage.delete(k)},
        fetch:async (url,options) => {
            calls.push({url,options});
            return Response.json({access_token:'test',user});
        },
    };
    ctx.window = ctx;
    vm.runInNewContext(auth,ctx);
    return {ctx,calls,elements};
}

test('admin starts at email and password only and accepts a staff account without phone', async () => {
    const {ctx,elements,calls} = panel();
    assert.deepEqual(elements.filter(e=>e.tag==='input').map(e=>e.type),['email','password']);
    assert.equal(calls.length,0);
    assert.ok(!elements.some(e => /Apple|Google|WhatsApp|SMS/.test(e.textContent)));
    await ctx.OfraAdminAuth.login('staff@example.org','example-password');
    assert.equal(ctx.OfraAdminAuth.isLoggedIn(), true);
    assert.equal(calls[0].url,'https://db.test/auth/v1/token?grant_type=password');
    assert.equal(ctx.OfraAdminAuth.register,undefined);
});

function accessPanel() {
    const nodes = new Map();
    const get = id => {
        if (!nodes.has(id)) nodes.set(id,{id,dataset:{},elements:{namedItem:get},reset(){},replaceChildren(){},
            classList:{add(){},remove(){}},style:{}});
        return nodes.get(id);
    };
    const tabs = ['orders','users','settings','customers','products'];
    const buttons = tabs.map(tab=>({dataset:{tab}}));
    const panels = tabs.map(tab=>get('tab-'+tab));
    const requests = [];
    let member;
    const ctx = {
        document:{readyState:'loading',addEventListener(){},body:get('body'),getElementById:get,
            querySelectorAll:q=>q==='.nav-btn[data-tab]' ? buttons : q==='.tab-panel'?panels:[]},
        OfraAdminAuth:{isLoggedIn:()=>true},
        sbReq:async path=>{requests.push(path); return {data:member};},
        MutationObserver:class {observe(){}},setTimeout() {},setInterval() {},
    };
    ctx.window = ctx;
    for (const file of ['users-permissions','ui']) {
        vm.runInNewContext(require('node:fs').readFileSync(require.resolve('../admin/js/'+file+'.js'),'utf8'),ctx);
    }
    return {ctx,get,requests,set:async (role,permissions)=>{
        member = {role,permissions};
        return ctx.OfraAccess.enter();
    }};
}

test('staff access defaults closed and never opens team management on login', async () => {
    const {ctx,get,requests,set} = accessPanel();
    assert.equal(ctx.OfraAccess.canOpen('users'),false);
    for (const role of ['owner','manager','operator','viewer','custom']) {
        assert.equal(await set(role,['orders.read','users.manage']),true);
        const admin = ['owner','manager'].includes(role);
        assert.equal(get('tab-users').hidden,!admin);
        assert.equal(get('tab-products').hidden,!admin);
        assert.equal(get('tab-settings').hidden,role!=='owner');
        assert.equal(get('tab-orders').hidden,false);
        assert.notEqual(ctx.__OFRA_ACTIVE_STD_TAB__,'users');
        if (!admin) {
            ctx.switchTab('users');
            await ctx.OfraAccess.loadUsers();
            assert.notEqual(ctx.__OFRA_ACTIVE_STD_TAB__,'users');
        }
    }
    assert.equal(await set(null,[]),false);
    assert.equal(get('tab-orders').hidden,true);
    assert.equal(get('staffAccept').hidden,false);
    assert.ok(requests.every(p=>p==='rpc/ofra_my_permissions'));
});
