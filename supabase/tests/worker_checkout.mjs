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
await db.exec('alter table public.order_items drop column product_name');
await db.exec(sql('22_order_items_product_name_compat.sql'));
await db.exec(sql('19_worker_checkout.sql'));
await db.exec(sql('19_worker_checkout.sql'));
await db.exec(sql('23_shipping_zones_checkout.sql'));
await db.exec(sql('23_shipping_zones_checkout.sql'));
await db.exec('alter table public.order_items alter column product_id type text using product_id::text');
const legacyOrder = (await db.query(`
  insert into public.orders(order_number,customer_name,customer_phone)
  values('LEGACY-PRODUCT-ID-MIGRATION','Migration test','777000000')
  returning id
`)).rows[0].id;
await db.query(`
  insert into public.order_items(order_id,product_id,product_name)
  values ($1,$2,'legacy UUID'),($1,'','legacy empty')
`, [legacyOrder,'00000000-0000-4000-8000-000000000009']);
await db.exec(sql('24_order_items_product_id_uuid.sql'));
await db.exec(sql('24_order_items_product_id_uuid.sql'));
await db.exec(sql('25_shipping_other_area_checkout.sql'));
await db.exec(sql('25_shipping_other_area_checkout.sql'));
await db.exec(sql('26_order_items_product_name_ar.sql'));
await db.exec(sql('26_order_items_product_name_ar.sql'));
await db.exec(`
  do $test$
  declare
    definition text;
    patched text;
    old_path text := $oldpath$receipt is null or receipt !~* '^receipts/[^/[:cntrl:]]{1,128}[.](jpe?g|png|webp)$'$oldpath$;
    legacy_path text := $legacypath$receipt is null or receipt !~ '^receipts/[A-Za-z0-9_-]{24}[.](jpe?g|png|webp)$'$legacypath$;
    check_start integer;
    for_update_start integer;
    legacy_object_check text := 'perform 1 from storage.objects where bucket_id=''payment-receipts'' and name=receipt for update;';
  begin
    select pg_get_functiondef('public.ofra_submit_order(jsonb,uuid)'::regprocedure)
      into definition;
    patched := replace(definition,old_path,legacy_path);
    if patched=definition then raise exception 'Test receipt path patch did not match'; end if;
    check_start := strpos(patched,'perform 1 from storage.objects');
    for_update_start := strpos(substring(patched from check_start),'for update;');
    if check_start=0 or for_update_start=0 then
      raise exception 'Test receipt object check did not match';
    end if;
    patched := substring(patched from 1 for check_start-1)
      || legacy_object_check
      || substring(patched from check_start+for_update_start+length('for update;')-1);
    execute patched;
  end
  $test$;
`);
await db.exec(sql('27_checkout_validation_compat.sql'));
await db.exec(sql('27_checkout_validation_compat.sql'));
await db.exec(sql('28_flexible_receipts_and_variant_fallback.sql'));
await db.exec(sql('28_flexible_receipts_and_variant_fallback.sql'));
assert.equal(await value("(select udt_name from information_schema.columns where table_schema='public' and table_name='order_items' and column_name='product_id')"),'uuid');
assert.equal(await value("(select udt_name from information_schema.columns where table_schema='public' and table_name='order_items' and column_name='product_name_ar')"),'text');
const migratedProductIds = (await db.query(
  'select product_name,product_name_ar,product_id::text as product_id from public.order_items where order_id=$1 order by product_name',
  [legacyOrder]
)).rows;
assert.equal(migratedProductIds.find(row=>row.product_name==='legacy UUID').product_id,
  '00000000-0000-4000-8000-000000000009');
assert.equal(migratedProductIds.find(row=>row.product_name==='legacy UUID').product_name_ar,'legacy UUID');
assert.equal(migratedProductIds.find(row=>row.product_name==='legacy empty').product_id,null);
await db.query('delete from public.orders where id=$1',[legacyOrder]);
const invalidProductIdDb = new PGlite();
await invalidProductIdDb.exec(`
  create table public.order_items(product_id text);
  insert into public.order_items values ('not-a-uuid');
`);
await assert.rejects(
  invalidProductIdDb.exec(sql('24_order_items_product_id_uuid.sql')),
  /non-empty value\(s\) are not UUIDs/
);
await invalidProductIdDb.exec('rollback');
assert.equal(
  (await invalidProductIdDb.query(`select product_id from public.order_items`)).rows[0].product_id,
  'not-a-uuid'
);
await invalidProductIdDb.close();
const product = '00000000-0000-4000-8000-000000000002';
const variant = '00000000-0000-4000-8000-000000000003';
const receipt = 'receipts/abcdefghijklmnopqrstuvwx.jpg';
const gifReceipt = 'receipts/abcdefghijklmnopqrstuvwx.gif';
const areaReceipt = 'receipts/abcdefghijklmnopqrstuvwx-area.jpg';
const governorateReceipt = 'receipts/abcdefghijklmnopqrstuvwx-gov.jpg';
const missingAreaReceipt = 'receipts/abcdefghijklmnopqrstuvwx-missing.jpg';
const tamperReceipt = 'receipts/abcdefghijklmnopqrstuvwx-tamper.jpg';
const disabledZoneReceipt = 'receipts/abcdefghijklmnopqrstuvwx-disabled.jpg';
const otherAreaReceipt = 'receipts/abcdefghijklmnopqrstuvwx-other.jpg';
await db.exec(`
  insert into public.products(id,name_ar,base_price,sale_price,stock_quantity)
    values ('${product}','Catalog',100,80,5);
  insert into public.products(id,base_price,has_variants,variants)
    values ('${variant}',100,true,'[{"id":"red","variant_id":"not-canonical","price":85,"stock_quantity":6,"name":"Red"}]');
  insert into public.products(id,name_ar,base_price,has_variants,variants)
    values ('00000000-0000-4000-8000-000000000004','No ID variant',100,true,
      '[{"id":"","variant_id":"","name":"No-ID","price":90,"stock_quantity":2},
        {"id":"disabled","name":"Disabled","price":80,"stock_quantity":2,"is_active":false}]');
  insert into storage.objects values
    ('payment-receipts','${receipt}','{"size":5242880,"mimetype":"image/jpeg"}'),
    ('payment-receipts','${areaReceipt}','{"size":5242880,"mimetype":"image/jpeg"}'),
    ('payment-receipts','${governorateReceipt}','{"size":5242880,"mimetype":"image/jpeg"}'),
    ('payment-receipts','${missingAreaReceipt}','{"size":5242880,"mimetype":"image/jpeg"}'),
    ('payment-receipts','${tamperReceipt}','{"size":5242880,"mimetype":"image/jpeg"}'),
    ('payment-receipts','${disabledZoneReceipt}','{"size":5242880,"mimetype":"image/jpeg"}'),
    ('payment-receipts','${otherAreaReceipt}','{"size":5242880,"mimetype":"image/jpeg"}'),
    ('payment-receipts','${gifReceipt}','{"size":1048576,"mimetype":"image/gif"}');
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
await db.exec(`reset role; update public.store_settings set shipping_zones='[
  {"governorate":"عدن","fee_yer":3200,"is_active":true,"areas":[
    {"id":"aden-mansoura","name":"المنصورة","fee_yer":2100,"is_active":true},
    {"id":"aden-disabled","name":"منطقة معطّلة","fee_yer":1900,"is_active":false}
  ]},
  {"governorate":"تعز","fee_yer":4100,"is_active":true,"areas":[]}
]'::jsonb; set role service_role`);
await db.exec('begin; set local role service_role');
const areaOrder = await send({
  payment_method:'transfer_wallet',
  shipping_address:{governorate:'عدن',full_address:'Street',shipping_zone_id:'aden-mansoura',shipping_zone_name:'المنصورة'},
  payment_receipt_url:areaReceipt,
  items:[{...line,quantity:1,total_price_yer:80}],
  subtotal_yer:80,
  shipping_yer:2100,
  total_yer:2180,
});
assert.equal(areaOrder.shipping_yer,2100);
await db.exec('savepoint other_area_success');
const otherAreaOrder = await send({
  payment_method:'transfer_wallet',
  shipping_address:{governorate:'عدن',full_address:'Street',custom_area_name:'الميدان'},
  payment_receipt_url:otherAreaReceipt,
  items:[{...line,quantity:1,total_price_yer:80}],
  subtotal_yer:80,
  shipping_yer:3200,
  total_yer:3280,
});
assert.equal(otherAreaOrder.shipping_yer,3200);
await db.exec('reset role');
assert.equal(
  (await db.query(
    "select shipping_address->>'custom_area_name' as area from public.orders where order_number=$1",
    [otherAreaOrder.order_number]
  )).rows[0].area,
  'الميدان'
);
await db.exec('rollback to savepoint other_area_success; release savepoint other_area_success');
await db.exec('set local role service_role');
const governorateOrder = await send({
  payment_method:'transfer_wallet',
  shipping_address:{governorate:'تعز',full_address:'Street'},
  payment_receipt_url:governorateReceipt,
  items:[{...line,quantity:1,total_price_yer:80}],
  subtotal_yer:80,
  shipping_yer:4100,
  total_yer:4180,
});
assert.equal(governorateOrder.shipping_yer,4100);
const socotraOrder = await send({
  payment_method:'transfer_wallet',
  shipping_address:{governorate:'سقطرى',full_address:'Street'},
  payment_receipt_url:receipt,
  items:[{...line,quantity:1,total_price_yer:80}],
  subtotal_yer:80,
  shipping_yer:3500,
  total_yer:3580,
});
assert.equal(socotraOrder.shipping_yer,3500);
let shippingCase = 0;
const rejectsShipping = async (changes, error) => {
  const savepoint = `shipping_case_${++shippingCase}`;
  await db.exec(`savepoint ${savepoint}`);
  await assert.rejects(send(changes),error);
  await db.exec(`rollback to savepoint ${savepoint}; release savepoint ${savepoint}`);
};
await rejectsShipping({
  payment_method:'transfer_wallet',
  shipping_address:{governorate:'عدن',full_address:'Street'},
  payment_receipt_url:missingAreaReceipt,
  shipping_yer:3200,
  total_yer:3360,
},/shipping_zone_required/);
await rejectsShipping({
  payment_method:'transfer_wallet',
  shipping_address:{governorate:'عدن',full_address:'Street',custom_area_name:'x'.repeat(121)},
  payment_receipt_url:tamperReceipt,
  shipping_yer:3200,
  total_yer:3360,
},/invalid_shipping_area/);
await rejectsShipping({
  payment_method:'transfer_wallet',
  shipping_address:{governorate:'عدن',full_address:'Street',shipping_zone_id:'aden-mansoura'},
  payment_receipt_url:tamperReceipt,
  shipping_yer:9999,
  total_yer:10159,
},/total_changed/);
await rejectsShipping({
  payment_method:'transfer_wallet',
  shipping_address:{governorate:'عدن',full_address:'Street',shipping_zone_id:'aden-disabled'},
  payment_receipt_url:disabledZoneReceipt,
  shipping_yer:1900,
  total_yer:2060,
},/invalid_shipping_zone/);
await db.exec('rollback; set role service_role');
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
for (const [size,mimetype] of [
  [0,'image/jpeg'],
  [5242881,'image/jpeg'],
  [80,'image/png'],
  ['not-a-number','image/jpeg'],
]) {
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
assert.equal(await value(`(select product_name_ar from public.order_items where product_id='${product}')`),'Catalog');
assert.equal(await value("(select stock_quantity from public.products where name_ar='Catalog')"),3);
assert.equal(await value("(select used_count from public.coupons)"),1);
await db.exec('set role service_role');
const option = {items:[{...line,product_id:variant,variant_id:'red',unit_price_yer:85,total_price_yer:170}],subtotal_yer:170,total_yer:1670};
const transfer = {...option,payment_method:'transfer_wallet',payment_receipt_url:receipt};
assert.equal((await send(transfer)).total_yer,1670);
await assert.rejects(send(transfer),/invalid_receipt/);
const emptyVariantId = await send({
  items:[{...line,product_id:variant,variant_id:'',variant_name:'Red',quantity:1,unit_price_yer:85,total_price_yer:85}],
  subtotal_yer:85,
  total_yer:1585,
});
assert.equal(emptyVariantId.total_yer,1585);
await db.exec('reset role');
assert.equal((await db.query(
  "select items->0->>'variant_id' as variant_id from public.orders where order_number=$1",
  [emptyVariantId.order_number]
)).rows[0].variant_id,'red');
await db.exec('set role service_role');
const staleVariantId = await send({
  items:[{...line,product_id:variant,variant_id:'stale-red-id',variant_name:'Red',quantity:1,unit_price_yer:85,total_price_yer:85}],
  subtotal_yer:85,
  total_yer:1585,
});
assert.equal(staleVariantId.total_yer,1585);
await db.exec('reset role');
assert.equal((await db.query(
  "select items->0->>'variant_id' as variant_id from public.orders where order_number=$1",
  [staleVariantId.order_number]
)).rows[0].variant_id,'red');
await db.exec('set role service_role');
const gifTransfer = {
  ...option,
  items:[{...option.items[0],quantity:1,total_price_yer:85}],
  subtotal_yer:85,
  total_yer:1585,
  payment_method:'transfer_wallet',
  payment_receipt_url:gifReceipt,
};
assert.equal((await send(gifTransfer)).total_yer,1585);
await assert.rejects(send(gifTransfer),/invalid_receipt/);
await assert.rejects(send({
  items:[{...line,product_id:'00000000-0000-4000-8000-000000000004',variant_id:'',variant_name:'Disabled',quantity:1,unit_price_yer:80,total_price_yer:80}],
  subtotal_yer:80,
  total_yer:1580,
}),/invalid_variant/);
const nameOnlyVariant = await send({
  items:[{...line,product_id:'00000000-0000-4000-8000-000000000004',variant_id:'',variant_name:'No-ID',quantity:1,unit_price_yer:90,total_price_yer:90}],
  subtotal_yer:90,
  total_yer:1590,
});
assert.equal(nameOnlyVariant.total_yer,1590);
await db.exec('reset role');
const nameOnlyRow = (await db.query(
  "select o.items->0->>'variant_id' as variant_id,oi.product_name_ar from public.orders o join public.order_items oi on oi.order_id=o.id where o.order_number=$1",
  [nameOnlyVariant.order_number]
)).rows[0];
assert.equal(nameOnlyRow.variant_id,null);
assert.equal(nameOnlyRow.product_name_ar,'No ID variant');
const unicodeReceipt = 'receipts/إيصال-١٢٣_2026.photo.jpg';
await db.exec(`reset role; insert into storage.objects values ('payment-receipts','${unicodeReceipt}','{"size":5242880,"mimetype":"image/jpeg"}'); set role service_role`);
const unicodeTransfer = {
  ...option,
  items:[{...option.items[0],quantity:1,total_price_yer:85}],
  subtotal_yer:85,
  total_yer:1585,
  payment_method:'transfer_wallet',
  payment_receipt_url:unicodeReceipt,
};
assert.equal((await send(unicodeTransfer)).total_yer,1585);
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
  assert.equal(await value("jsonb_array_length(public.ofra_admin_orders('list'))"),7);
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
