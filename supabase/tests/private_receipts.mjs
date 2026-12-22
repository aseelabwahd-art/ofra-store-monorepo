// Run with Node and @electric-sql/pglite installed. No remote database.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite();
const sql = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const owner = '00000000-0000-4000-8000-000000000001';
await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
    create function auth.uid() returns uuid language sql as
        $$select current_setting('test.uid',true)::uuid$$;
    insert into auth.users values ('${owner}','test@example.org',now());
    set ofra.owner_id = '${owner}';
    set test.uid = '${owner}';
    create table public.orders(id uuid primary key,order_status text,order_number text);
    create table public.order_items(id uuid);
    create function public.is_ofra_admin() returns boolean language sql as $$select false$$;
    create schema storage;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(bucket_id text,name text);
    alter table storage.objects enable row level security;
    grant usage on schema storage to authenticated, anon;
    grant select, insert, update, delete on storage.objects to authenticated, anon;
`);
const schema = sql('01_to_05_unified_ofra_schema.sql');
await db.exec(schema.slice(schema.indexOf('insert into storage.buckets'),schema.indexOf('drop policy if exists "admin_delete_store_media"')));
await db.exec(sql('12_staff_permissions.sql'));
const upgrade = sql('17_private_receipts.sql');
await db.exec(upgrade);
await db.exec(upgrade);
const path = 'receipts/abcdefghijklmnopqrstuvwx.jpg';
await db.exec("insert into storage.objects values ('store-media','receipts/old.jpg'),('store-media','products/item.jpg')");
const media = async () => (await db.query("select name from storage.objects where bucket_id='store-media' order by name")).rows.map(r => r.name);
const count = async () => (await db.query("select * from storage.objects where bucket_id='payment-receipts'")).rows.length;
await db.exec(`set role anon; insert into storage.objects values('payment-receipts','${path}')`);
assert.equal(await count(),0);
assert.deepEqual(await media(),['products/item.jpg']);
for (const [bucket,name] of [['store-media',path],['payment-receipts','receipts/bad.svg'],['payment-receipts','../'+path]]) {
    await assert.rejects(db.exec(`insert into storage.objects values('${bucket}','${name}')`), /row-level security/);
}
for (const role of ['owner','manager','operator','viewer','custom']) {
    await db.exec(`reset role; update ofra_staff.members set role='${role}'; set role authenticated`);
    assert.equal(await count(),role === 'custom' ? 0 : 1, role);
    assert.deepEqual(await media(),role === 'custom' ? ['products/item.jpg'] : ['products/item.jpg','receipts/old.jpg']);
}
await db.exec("reset role; update ofra_staff.members set permissions=array['orders.read']; set role authenticated");
assert.equal(await count(),1);
await db.exec('delete from storage.objects');
assert.equal(await count(),1);
await db.exec('reset role; update auth.users set email_confirmed_at=null; set role authenticated');
assert.equal(await count(),0);
await db.exec("set test.uid='00000000-0000-4000-8000-000000000002'");
assert.equal(await count(),0);
await db.close();
console.log('Receipt RLS passed');
