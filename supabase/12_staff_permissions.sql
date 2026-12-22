-- Run once as the database owner after the unified schema. Bootstrap the
-- first owner in the same transaction (see STAFF_ACCESS.md). No client keys.
begin;
create schema if not exists ofra_staff;
revoke all on schema ofra_staff from public, anon, authenticated;

create table if not exists ofra_staff.members (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users(id) on delete cascade,
  email text unique not null check (email = lower(trim(email))),
  role text not null check (role in ('owner','manager','operator','viewer','custom')),
  permissions text[] not null default '{}',
  invite_hash bytea,
  expires_at timestamptz,
  check ((user_id is not null and invite_hash is null and expires_at is null)
      or (user_id is null and invite_hash is not null and expires_at is not null and role <> 'owner'))
);
create table if not exists ofra_staff.archived_orders (
  order_id uuid primary key references public.orders(id) on delete cascade,
  archived_by uuid not null,
  archived_at timestamptz not null default now()
);
revoke all on all tables in schema ofra_staff from public, anon, authenticated;
alter table ofra_staff.members enable row level security;
alter table ofra_staff.archived_orders enable row level security;

-- On first installation, set ofra.owner_id in the SQL Editor session before
-- this transaction. Abort rather than disable the current staff's access.
do $$
begin
  if not exists (select 1 from ofra_staff.members where role='owner') then
    insert into ofra_staff.members(user_id,email,role)
      select id,lower(email),'owner' from auth.users
      where id=nullif(current_setting('ofra.owner_id',true),'')::uuid
        and email_confirmed_at is not null and email is not null;
    if not found then raise exception 'Set ofra.owner_id to a verified Auth user UUID first'; end if;
  end if;
end $$;

create or replace function ofra_staff.grants_for(r text, custom_grants text[])
returns text[] language sql immutable set search_path = '' as $$
  select case
    when r in ('owner','manager') then array['users.manage','orders.read','orders.create','orders.update','orders.delete']
    when r='operator' then array['orders.read','orders.create','orders.update']
    when r='viewer' then array['orders.read']
    when r='custom' then array(select distinct p from unnest(custom_grants) p
      where p in ('orders.read','orders.create','orders.update','orders.delete') order by p)
    else '{}'::text[] end
$$;

-- Only a verified, bound Auth UUID can exercise staff privileges.
create or replace function public.ofra_my_permissions()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce((
    select jsonb_build_object('id',m.id,'role',m.role,'permissions',ofra_staff.grants_for(m.role,m.permissions))
    from ofra_staff.members m join auth.users u on u.id=m.user_id
    where m.user_id=auth.uid() and u.email_confirmed_at is not null
      and lower(u.email)=m.email
  ), '{"role":null,"permissions":[]}'::jsonb)
$$;

-- ofra_my_permissions checks the confirmed Auth user and current membership.
drop policy if exists "staff_read_payment_receipts" on storage.objects;
create policy "staff_read_payment_receipts" on storage.objects
for select to authenticated using (
  -- Allow staff to sign legacy receipts while the Storage move is in progress.
  bucket_id in ('payment-receipts','store-media')
  and name ~ '^receipts/[A-Za-z0-9_-]{1,128}[.](jpe?g|png|webp)$'
  and ((select public.ofra_my_permissions())->'permissions') ? 'orders.read'
);

create or replace function ofra_staff.require_permission(p text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not ((public.ofra_my_permissions()->'permissions') ? p) then
    raise exception 'permission denied' using errcode='42501';
  end if;
end $$;

create or replace function public.ofra_staff_list()
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform ofra_staff.require_permission('users.manage');
  return (select coalesce(jsonb_agg(jsonb_build_object(
    'id',m.id,'email',m.email,'role',m.role,'permissions',ofra_staff.grants_for(m.role,m.permissions),
    'state',case when m.user_id is null then
      case when m.expires_at<=now() then 'expired' else 'pending' end
      when lower(u.email) is distinct from m.email or u.email_confirmed_at is null then 'inactive'
      else 'active' end) order by m.email),'[]'::jsonb)
    from ofra_staff.members m left join auth.users u on u.id=m.user_id);
end $$;

create or replace function public.ofra_staff_change(
  action text, member_id uuid default null, staff_email text default null,
  staff_role text default null, grants_list text[] default '{}')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  target ofra_staff.members%rowtype;
  owner_access boolean;
  code text;
  clean_email text := lower(trim(staff_email));
begin
  perform ofra_staff.require_permission('users.manage');
  owner_access := public.ofra_my_permissions()->>'role'='owner';
  if action is null or action not in ('add','update','remove') then
    raise exception 'invalid action' using errcode='22023';
  end if;
  if action <> 'add' then
    select * into target from ofra_staff.members where id=member_id for update;
    if not found then raise exception 'member not found' using errcode='P0002'; end if;
    if target.user_id=auth.uid() or target.role='owner' or
       (target.role='manager' and not owner_access) then
      raise exception 'protected member' using errcode='42501';
    end if;
    if action='remove' then
      -- Remove dashboard membership only, never the Auth identity or customer history.
      delete from ofra_staff.members where id=member_id;
      return jsonb_build_object('ok',true);
    end if;
  end if;
  if staff_role='manager' and not owner_access then
    raise exception 'owner only' using errcode='42501';
  end if;
  if staff_role is null or staff_role not in ('manager','operator','viewer','custom') or
      (staff_role='custom' and (grants_list is null or not ('orders.read'=any(grants_list))
       or array_position(grants_list,null) is not null
       or not (grants_list <@ array['orders.read','orders.create','orders.update','orders.delete']))) then
    raise exception 'invalid role or permissions' using errcode='22023';
  end if;
  if action='add' then
    if clean_email is null or length(clean_email)>254 or clean_email !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' then
      raise exception 'invalid email' using errcode='22023';
    end if;
    code := gen_random_uuid()::text;
    insert into ofra_staff.members(email,role,permissions,invite_hash,expires_at)
    values(clean_email,staff_role,ofra_staff.grants_for(staff_role,grants_list),
      sha256(convert_to(code,'UTF8')),now()+interval '48 hours');
    return jsonb_build_object('ok',true,'invite',code);
  end if;
  update ofra_staff.members set role=staff_role, permissions=ofra_staff.grants_for(staff_role,grants_list)
    where id=member_id;
  return jsonb_build_object('ok',true);
end $$;

create or replace function public.ofra_staff_accept(invite_code text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  update ofra_staff.members m set user_id=u.id,invite_hash=null,expires_at=null
    from auth.users u where u.id=auth.uid() and u.email_confirmed_at is not null
    and m.email=lower(u.email) and m.user_id is null and m.expires_at>now()
    and m.invite_hash=sha256(convert_to(trim(invite_code),'UTF8'));
  if not found then raise exception 'invalid invitation' using errcode='22023'; end if;
  return jsonb_build_object('ok',true);
end $$;

-- Dashboard operations use this permission-checked RPC independently of checkout.
drop policy if exists admin_all_orders on public.orders;
drop policy if exists admin_all_order_items on public.order_items;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
drop policy if exists ofra_checkout_only on public.orders;
create policy ofra_checkout_only on public.orders as restrictive for insert to anon,authenticated
  with check (order_status='pending_review' and order_number not like 'ADM-%');

create or replace function public.ofra_admin_orders(
  action text, order_id uuid default null, new_status text default null,
  payload jsonb default null, page_offset integer default 0)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  result_id uuid;
  qty integer;
  price numeric(14,2);
begin
  perform ofra_staff.require_permission('orders.read');
  if action in ('list','alerts') then
    if page_offset is null or page_offset<0 then raise exception 'invalid offset' using errcode='22023'; end if;
    return (select coalesce(jsonb_agg(case when action='alerts' then jsonb_build_object(
      'id',r.id,'order_number',r.order_number,'customer_name',r.customer_name,
      'total_amount',r.total_amount,'currency_code',r.currency_code,'created_at',r.created_at)
      else to_jsonb(r) end order by r.created_at desc,r.id desc),'[]'::jsonb)
      from (select o.* from public.orders o where not exists
        (select 1 from ofra_staff.archived_orders a where a.order_id=o.id)
        order by o.created_at desc,o.id desc limit 100 offset page_offset) r);
  elsif action='create' then
    perform ofra_staff.require_permission('orders.create');
    if payload is null or not coalesce(
      length(trim(payload->>'name')) between 1 and 100 and
      length(trim(payload->>'item')) between 1 and 150 and
      (payload->>'phone') ~ '^[+0-9 ()-]{6,25}$' and (payload->>'phone') ~ '[0-9]' and
      (payload->>'quantity') ~ '^[1-9][0-9]{0,3}$' and
      (payload->>'price') ~ '^[0-9]{1,8}([.][0-9]{1,2})?$',false) then
      raise exception 'invalid order' using errcode='22023';
    end if;
    qty := (payload->>'quantity')::integer;
    price := (payload->>'price')::numeric;
    if price<=0 then raise exception 'invalid price' using errcode='22023'; end if;
    insert into public.orders(order_number,customer_name,customer_phone,items,subtotal_amount,total_amount,currency_code,order_status)
    values ('ADM-'||gen_random_uuid(),trim(payload->>'name'),trim(payload->>'phone'),
      jsonb_build_array(jsonb_build_object('name_ar',trim(payload->>'item'),'quantity',qty,'unit_price',price)),
      qty*price,qty*price,'YER','pending_review') returning id into result_id;
  elsif action in ('update','delete') then
    perform ofra_staff.require_permission('orders.'||action);
    select o.id into result_id from public.orders o where o.id=ofra_admin_orders.order_id for update;
    if result_id is null or exists(select 1 from ofra_staff.archived_orders a where a.order_id=result_id) then
      raise exception 'order not found' using errcode='P0002';
    end if;
    if action='update' then
      if new_status is null or new_status not in ('pending_review','confirmed','preparing','shipped','delivered','cancelled') then
        raise exception 'invalid status' using errcode='22023';
      end if;
      update public.orders set order_status=new_status where id=result_id;
    else
      insert into ofra_staff.archived_orders(order_id,archived_by) values(result_id,auth.uid());
    end if;
  else
    raise exception 'invalid action' using errcode='22023';
  end if;
  return jsonb_build_object('ok',true,'id',result_id);
end $$;

revoke all on all functions in schema ofra_staff from public, anon, authenticated;
revoke all on function public.ofra_my_permissions(), public.ofra_staff_list(),
  public.ofra_staff_change(text,uuid,text,text,text[]),public.ofra_staff_accept(text),
  public.ofra_admin_orders(text,uuid,text,jsonb,integer) from public, anon;
grant execute on function public.ofra_my_permissions(), public.ofra_staff_list(),
  public.ofra_staff_change(text,uuid,text,text,text[]),public.ofra_staff_accept(text),
  public.ofra_admin_orders(text,uuid,text,jsonb,integer) to authenticated;
notify pgrst,'reload schema';
commit;
