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
    create role anon;
    create role authenticated;
    create schema auth;
    grant usage on schema auth to anon, authenticated;
    create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
    create function auth.uid() returns uuid language sql as
        $$select current_setting('test.uid',true)::uuid$$;
    insert into auth.users values ('${owner}','test@example.org',now());
    set ofra.owner_id = '${owner}';
    set test.uid = '${owner}';
    create schema storage;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(bucket_id text,name text);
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
const checks = (await db.query(sql('verify_trusted_admin.sql'))).rows[0];
assert.equal(Number(checks.active_owners), 1);
assert.equal(Number(checks.remaining_public_receipts), 0);
for (const [key, result] of Object.entries(checks)) {
    if (!['active_owners','remaining_public_receipts'].includes(key)) assert.equal(result, true, key);
}
await db.exec(`
    grant select,insert,update,delete on all tables in schema public to anon,authenticated;
    insert into public.coupons(code) values('CHECK');
    insert into public.orders(order_number,customer_name,customer_phone,coupon_code)
        values('test','buyer','123456','CHECK');
`);
await db.exec('set role anon');
await assert.rejects(db.exec("insert into public.orders default values"),/row-level security/);
assert.equal((await db.query('update public.coupons set discount_value=50 returning id')).rows.length,0);
for (const role of ['owner','manager','operator','viewer','custom']) {
    await db.exec(`reset role; update ofra_staff.members set role='${role}',permissions=array['orders.read']; set role authenticated`);
    const admin = ['owner','manager'].includes(role);
    assert.equal(await value('public.is_ofra_admin()'),admin,role);
    assert.equal((await db.query('update public.coupons set discount_value=5 returning id')).rows.length,Number(admin));
    assert.equal((await db.query('update public.store_settings set store_name_ar=store_name_ar returning id')).rows.length,Number(role==='owner'));
    assert.equal(await value('(select count(*)::int from public.orders)'),0);
    assert.equal(await value("jsonb_array_length(public.ofra_admin_orders('list'))"),1);
}
await db.exec("reset role; update ofra_staff.members set role='owner'; update auth.users set email='changed@example.org'; set role authenticated");
assert.equal(await value('public.is_ofra_admin()'),false);
await db.exec("reset role; update auth.users set email='test@example.org', email_confirmed_at=null; set role authenticated");
assert.equal(await value('public.is_ofra_admin()'),false);
await db.exec(`set test.uid='00000000-0000-4000-8000-000000000002';
    set request.jwt.claims='{"user_metadata":{"role":"admin"},"app_metadata":{"role":"admin"}}'`);
assert.equal(await value('public.is_ofra_admin()'),false);
await assert.rejects(db.query("select public.ofra_admin_orders('list')"),/permission denied/);
await db.close();
console.log('Trusted admin RLS passed');
