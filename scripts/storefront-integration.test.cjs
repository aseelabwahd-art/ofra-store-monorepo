const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const read = file => fs.readFileSync(require('node:path').join(__dirname,'..',file),'utf8');

test('8080 storefront only redirects to Flutter, preserving deep links', () => {
  const page = read('storefront/index.html');
  assert.doesNotMatch(page,/customization-patch|store-sync|store-ui|<script src/);
  let dest;
  const location = {hostname:'localhost',port:'8080',search:'?a=1',hash:'#b',replace:u=>dest=u};
  const document = {getElementById:()=>({href:'http://localhost:8080/flutter_app/build/web/'})};
  vm.runInNewContext(page.match(/<script>([\s\S]*?)<\/script>/)[1], {document,location,URL});
  assert.equal(dest,'http://localhost:8081/?a=1#b');
});

test('DNS breaker preserves failure, skips burst and allows one recovery probe', async () => {
  let time=0, calls=0, finish;
  const window={};
  const fetch=async()=>{calls++;if(calls===1)throw Error('DNS');return new Promise(resolve=>{finish=resolve})};
  vm.runInNewContext(read('admin/js/store-network.js'),{
    window,URL,fetch,console:{error(){}},location:{href:'https://admin.test'},Date:{now:()=>time}
  });
  const get=()=>window.ofraRequest('https://store.test/api');
  await assert.rejects(get(),/DNS/);
  for(let i=0;i<50;i++)await assert.rejects(get(),/DNS/);
  assert.equal(calls,1);
  time=3001;
  const probe=get();
  await assert.rejects(get(),/DNS/);
  assert.equal(calls,2);
  finish({status:200,ok:true});
  await probe;
  const next=get();
  finish({status:403,ok:false});
  assert.equal((await next).status,403);
});

test('patch copies stay identical', () => {
  for(const dir of ['admin','storefront'])assert.equal(read(dir+'/js/ofra-customization-patch.js'),read('shared/ofra-customization-patch.js'));
});

test('newsletter validates email and does not duplicate subscriptions', async () => {
  const {storefrontRoute}=await import('./storefront-routes.mjs');
  const writes=[];
  const db={from:t=>({upsert:(r,opt)=>{writes.push([t,r,opt]);return {}}})};
  const post=email=>storefrontRoute(new Request('https://test/api/newsletter',{method:'POST',body:JSON.stringify({email})}),{db});
  assert.equal((await post('bad')).status,400);
  assert.equal((await storefrontRoute(new Request('https://test/api/newsletter',
    {method:'POST',body:'invalid'}), {db})).status,400);
  assert.equal((await post(' Ab@Example.COM ')).status,200);
  assert.deepEqual(writes,[['ofra_newsletter',{email:'ab@example.com'},{onConflict:'email',ignoreDuplicates:true}]]);
});

test('account pagination stops on repeated pages and counts raw offsets', async () => {
  const {storefrontRoute}=await import('./storefront-routes.mjs');
  const offsets=[];
  const db={from:table=>({
    select(){return this},eq(){return this},is(){return this},order(){return this},
    maybeSingle(){return {data:{id:'a',phone:'p'}}},
    range(offset){
      if(table!=='orders') return {data:[]};
      offsets.push(offset);
      assert.ok(offset<=1000);
      return {data:Array.from({length:500},(_,i)=>({id:i+(offset?499:0)}))};
    }
  })};
  const res=await storefrontRoute(new Request('https://test/api/account'),
    {db,authenticate:async()=>({customerId:'a',phone:'p'})});
  assert.deepEqual(offsets,[0,500,1000]);
  assert.equal((await res.json()).orders.length,999);
});

test('customer identity comes only from verified account', async () => {
  const {storefrontRoute}=await import('./storefront-routes.mjs');
  const req=new Request('https://test/api/account?phone=untrusted');
  assert.equal((await storefrontRoute(req,{authenticate:async()=>null})).status,401);
  const filters=[];
  const db={from:table=>({
    select(){return this},eq(field,val){filters.push([table,field,val]);return this},
    is(field,val){return this.eq(field,val)},
    maybeSingle(){return {data:{id:'a',phone:'p',email:'user@example.test'}}},
    order(){return this},range(){return {data:[]}}
  })};
  const res=await storefrontRoute(req,{db,authenticate:async()=>({customerId:'a',phone:'p'})});
  assert.equal(res.status,200);
  assert.deepEqual(filters,[['customers','id','a'],['customers','phone','p'],['orders','buyer_id',null],['orders','customer_phone','p'],['customer_addresses','customer_id','a']]);
  assert.match(res.headers.get('cache-control'),/no-store/);
  filters.length=0;
  const email=await storefrontRoute(req,{db,authenticate:async()=>({verifiedEmail:'User@Example.test'})});
  assert.equal(email.status,200);
  assert.deepEqual(filters,[['orders','buyer_id',null],['orders','customer_email','user@example.test']]);
  const sessionDb={rpc(name){assert.equal(name,'ofra_my_account');return {data:{ok:true}}}};
  const account=await storefrontRoute(req,{authenticate:async()=>({sessionDb})});
  assert.deepEqual(await account.json(),{ok:true});
  assert.equal((await storefrontRoute(req,{authenticate:async()=>({email:'unverified@example.test'})})).status,401);
});
