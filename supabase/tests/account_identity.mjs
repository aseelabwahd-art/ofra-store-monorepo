// Run with Node and @electric-sql/pglite installed. No external database.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite();
const uid = '10000000-0000-4000-8000-000000000001';
await db.exec(`
  create role anon;
  create role authenticated;
  create role service_role;
  create schema auth;
  create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,
    phone text,phone_confirmed_at timestamptz);
  create function auth.uid() returns uuid language sql as $$select '${uid}'::uuid$$;
  insert into auth.users values ('${uid}','User@Example.test',now(),'967712345678',null);
  create table public.orders(order_number text,order_status text,created_at timestamptz,
    customer_email text,customer_phone text,buyer_id uuid,shipping_address jsonb);
  create table public.customers(id uuid,full_name text,phone text,updated_at timestamptz);
  create table public.customer_addresses(id uuid,customer_id uuid,full_address text,
    governorate text,city text,street text,is_default boolean,created_at timestamptz);
  insert into public.orders(order_number,customer_email,customer_phone,buyer_id) values
    ('owned',null,null,'${uid}'),
    ('other','user@example.test','712345678',gen_random_uuid()),
    ('phone',null,'712345678',null),
    ('email','USER@example.test',null,null);
`);
async function check(expected) {
  await db.exec('set role authenticated');
  const {rows} = await db.query('select public.ofra_my_account() as account');
  assert.equal(rows[0].account.ok,true);
  assert.deepEqual(rows[0].account.orders.map(o=>o.order_number).sort(),expected);
  await db.exec('reset role');
}
for (const file of ['10_checkout_auth_newsletter.sql','15_checkout_profile.sql','16_account_orders.sql']) {
  await db.exec(readFileSync(new URL('../' + file,import.meta.url),'utf8'));
  await check(['email','owned']);
  await db.exec('update auth.users set email_confirmed_at=null');
  await check(['owned']);
  await db.exec('update auth.users set phone_confirmed_at=now()');
  await check(['owned','phone']);
  await db.exec('update auth.users set phone_confirmed_at=null,email_confirmed_at=now()');
}
await db.close();
console.log('Account identity checks passed');
