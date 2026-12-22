// Run with Node and @electric-sql/pglite installed. No remote requests.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite();
const sql = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const owner = '00000000-0000-4000-8000-000000000001';
const value = async expression => (await db.query('select ' + expression + ' as result')).rows[0].result;
const schema = sql('01_to_05_unified_ofra_schema.sql').replace('create extension if not exists "pgcrypto";','');
await db.exec(`
    create role anon; create role service_role bypassrls; create schema realtime;
    create role authenticated;
    create schema auth;
    grant usage on schema auth to anon, authenticated;
    create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,phone text,phone_confirmed_at timestamptz);
    create function auth.uid() returns uuid language sql as
        $$select current_setting('test.uid',true)::uuid$$;
    insert into auth.users values ('${owner}','test@example.org',now(),null,null);
    set ofra.owner_id = '${owner}';
    set test.uid = '${owner}';
    create schema storage;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(bucket_id text,name text,metadata jsonb);
    alter table storage.objects enable row level security;
    grant usage on schema storage to authenticated, anon;
    grant select, insert, update, delete on storage.objects to authenticated, anon;
`);
await db.exec(schema);
assert.equal(await value('public.is_ofra_admin()'), false);
await db.exec(sql('12_staff_permissions.sql'));
await db.exec(sql('13_owner_store_settings.sql'));
await db.exec(sql('18_trusted_admin.sql'));
await db.exec(sql('18_trusted_admin.sql'));
await db.exec(schema);

await db.exec(sql('16_account_orders.sql'));
await db.exec(`
  create table realtime.events(payload jsonb, event text, topic text);
  create function realtime.send(jsonb,text,text,boolean) returns void language sql as
    $$ insert into realtime.events values($1,$2,$3) $$;
  create policy old_order_read on public.orders for select to authenticated using (true);
  create policy old_order_update on public.orders for update to authenticated using (true);
  create policy old_member_read on ofra_staff.members for select to authenticated using (true);
`);
await db.exec('grant insert on public.orders, public.order_items to service_role,anon,authenticated');
await db.exec(sql('19_worker_checkout.sql'));
await db.exec(sql('19_worker_checkout.sql'));
const product = '00000000-0000-4000-8000-000000000002';
const variant = '00000000-0000-4000-8000-000000000003';
const receipt = 'receipts/abcdefghijklmnopqrstuvwx.jpg';
await db.exec(`
  insert into public.products(id,name_ar,base_price,sale_price,stock_quantity)
    values ('${product}','Catalog',100,80,5);
  insert into public.products(id,base_price,has_variants,variants)
    values ('${variant}',100,true,'[{"id":"red","price":85,"stock_quantity":4,"name":"Red"}]');
  insert into storage.objects values('payment-receipts','${receipt}','{"size":5242880,"mimetype":"image/jpeg"}');
  insert into public.coupons(code,discount_type,discount_value,usage_limit) values('SAVE','percent',10,1);
`);
for (const role of ['anon','authenticated','service_role']) {
  await db.exec('reset role; set role '+role);
  for (const table of ['orders','order_items']) {
    await assert.rejects(db.exec('insert into public.'+table+' default values'), /permission denied/);
  }
  if (role!=='service_role') await assert.rejects(db.query("select public.ofra_submit_order('{}',null)"),/permission denied/);
}
await db.exec('reset role; set role authenticated');
const ticket = await value('public.ofra_checkout_ticket()');
await db.exec('reset role; set role service_role');
const addr = {governorate:'صنعاء',full_address:'Street'};
const line = {product_id:product,quantity:2,unit_price_yer:80,total_price_yer:160,name_ar:'untrusted'};
const payload = {customer_name:'Buyer',customer_phone:'777000000',payment_method:'cod',currency_code:'YER',
    shipping_address:addr,items:[line],subtotal_yer:160,shipping_yer:1500,total_yer:1660};
const send = async (changes={},buyer=null) => (await db.query(
    'select public.ofra_submit_order($1::jsonb,$2::uuid) as result',[JSON.stringify({...payload,...changes}),buyer])).rows[0].result;
for (const changes of [{quantity:0},{quantity:1.5},{quantity:-1},{quantity:'2'},{quantity:1000}]) {
  await assert.rejects(send({items:[{...line,...changes}]}), /invalid_quantity/);
}
await assert.rejects(send({items:[line,line]}), /invalid_quantity/);
await assert.rejects(send({items:[{...line,quantity:6,total_price_yer:480}]}), /insufficient_stock/);
await assert.rejects(send({items:[{...line,unit_price_yer:1,total_price_yer:2}],subtotal_yer:2,total_yer:1502}), /price_changed/);
await assert.rejects(send({items:[{...line,product_id:variant}]}), /invalid_variant/);
for (const changes of [{shipping_yer:0},{discount_yer:25},{subtotal_yer:null},{total_yer:1},{coupon_code:'SAVE'}]) {
  await assert.rejects(send(changes),/total_changed/);
}
await assert.rejects(send({shipping_address:{...addr,governorate:'محافظة غير معتمدة'}}),/invalid_order/);
await assert.rejects(send({
  governorate:'عدن',
  shipping_address:{...addr,governorate:'عدن'},
}),/cod_unavailable/);
await assert.rejects(send({payment_method:'transfer_wallet'}),/invalid_receipt/);
for (const [size,mimetype] of [[0,'image/jpeg'],[5242881,'image/jpeg'],[80,'image/png']]) {
  const bad = `receipts/${String(size).padStart(24,'0')}.jpg`;
  await db.exec(`reset role; insert into storage.objects values ('payment-receipts','${bad}','${JSON.stringify({size,mimetype})}'); set role service_role`);
  await assert.rejects(send({payment_method:'transfer_wallet',payment_receipt_url:bad}),/invalid_receipt/);
}
const bound = {shipping_address:{...addr,account_ticket:ticket}};
await assert.rejects(send(bound),/invalid_ticket/);
await assert.rejects(send(bound,product),/invalid_ticket/);
await assert.rejects(send({},owner),/invalid_ticket/);
await assert.rejects(send({...bound,total_yer:1},owner),/total_changed/);
await db.exec('reset role');
assert.equal(await value("(select stock_quantity from public.products where name_ar='Catalog')"),5);
assert.equal(await value("(select used_count from public.coupons)"),0);
assert.equal(await value('(select count(*)::int from public.orders)'),0);
await db.exec("update public.checkout_tickets set expires_at=now()-interval '1 minute'; set role service_role");
await assert.rejects(send(bound,owner),/invalid_ticket/);
await db.exec("reset role; update public.checkout_tickets set expires_at=now()+interval '1 minute'; set role service_role");
assert.equal((await send({...bound,coupon_code:'SAVE',discount_yer:16,total_yer:1644},owner)).total_yer,1644);
await assert.rejects(send(bound,owner),/invalid_ticket/);
await assert.rejects(send({coupon_code:'SAVE'}),/invalid_coupon/);
await db.exec('reset role');
assert.equal(await value('(select buyer_id from public.orders)'),owner);
assert.equal(await value("(select shipping_address ? 'account_ticket' from public.orders)"),false);
assert.equal(await value("(select product_name from public.order_items)"),'Catalog');
assert.equal(await value("(select stock_quantity from public.products where name_ar='Catalog')"),3);
assert.equal(await value("(select used_count from public.coupons)"),1);
await db.exec('set role service_role');
const option = {items:[{...line,product_id:variant,variant_id:'red',unit_price_yer:85,total_price_yer:170}],subtotal_yer:170,total_yer:1670};
const transfer = {...option,payment_method:'transfer_wallet',payment_receipt_url:receipt};
assert.equal((await send(transfer)).total_yer,1670);
await assert.rejects(send(transfer),/invalid_receipt/);
const unicodeReceipt = 'receipts/إيصال-١٢٣_2026.photo.jpg';
await db.exec(`reset role; insert into storage.objects values ('payment-receipts','${unicodeReceipt}','{"size":5242880,"mimetype":"image/jpeg"}'); set role service_role`);
assert.equal((await send({...option,payment_method:'transfer_wallet',payment_receipt_url:unicodeReceipt})).total_yer,1670);
await assert.rejects(send(option),/insufficient_stock/);
await db.exec('reset role');
await db.exec(sql('20_tighten_admin_orders_rls.sql'));
await db.exec(sql('20_tighten_admin_orders_rls.sql'));
assert.equal(await value("(select count(*)::int from pg_policies where policyname in ('old_order_read','old_order_update','old_member_read'))"),0);
const verification = (await db.query(sql('verify_worker_checkout.sql'))).rows[0];
for (const [check, result] of Object.entries(verification)) assert.equal(result,true,check);
const order = await value('(select id from public.orders where buyer_id is not null)');
await db.exec("insert into auth.users(id,email,email_confirmed_at) values ('"+variant+"','other@test.org',now())");
for (const role of ['owner','manager','operator','viewer','custom']) {
  await db.exec(`reset role; update ofra_staff.members set role='${role}',permissions=array['orders.read']; set role authenticated`);
  for (const q of ['select * from public.orders','select * from public.order_items',
     'select * from ofra_staff.members',"update public.orders set order_status='delivered'"]) {
    await assert.rejects(db.query(q),/permission denied/);
  }
  assert.equal(await value("jsonb_array_length(public.ofra_admin_orders('list'))"),3);
  if (['owner','manager'].includes(role)) {
    assert.equal(await value('jsonb_array_length(public.ofra_staff_list())'),1);
  } else {
    await assert.rejects(db.query('select public.ofra_staff_list()'),/permission denied/);
    await assert.rejects(db.query("select public.ofra_staff_change('add',null,'test2@example.org','viewer')"),/permission denied/);
  }
  const update = () => db.query("select public.ofra_admin_orders('update',$1,'confirmed')",[order]);
  if (['viewer','custom'].includes(role)) await assert.rejects(update(),/permission denied/);
  else await update();
}
const profile = await value('public.ofra_my_account()');
assert.equal(profile.orders.length,1);
assert.equal(profile.orders[0].order_status,'confirmed');
assert.equal(profile.addresses[0].full_address,'Street');
await db.exec(`set test.uid='${variant}'`);
const other = await value('public.ofra_my_account()');
assert.deepEqual(other.orders,[]);
assert.deepEqual(other.addresses,[]);
await assert.rejects(db.query("select public.ofra_admin_orders('list')"),/permission denied/);
await db.exec('reset role');
assert.equal(await value("exists(select from realtime.events where topic='ofra-order-updates' and event='changed' and payload='{}')"),true);
await db.close();
console.log('Worker checkout passed');
