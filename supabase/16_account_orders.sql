-- Run after 15_checkout_profile.sql. The orders Worker must preserve
-- shipping_address.account_ticket when forwarding an authenticated checkout.
begin;
alter table public.orders add column if not exists buyer_id uuid;
create index if not exists orders_buyer_created on public.orders(buyer_id, created_at desc);
create index if not exists orders_customer_phone on public.orders(customer_phone);

create table if not exists public.checkout_tickets (
  ticket uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null default now() + interval '10 minutes'
);
alter table public.checkout_tickets enable row level security;
revoke all on public.checkout_tickets from public, anon, authenticated;

create or replace function public.ofra_checkout_ticket() returns uuid
language plpgsql security definer set search_path = '' as $$
declare result uuid;
begin
  if auth.uid() is null then raise insufficient_privilege; end if;
  delete from public.checkout_tickets where expires_at <= now();
  insert into public.checkout_tickets(buyer_id) values (auth.uid()) returning ticket into result;
  return result;
end;
$$;
revoke all on function public.ofra_checkout_ticket() from public, anon;
grant execute on function public.ofra_checkout_ticket() to authenticated;

create or replace function public.ofra_bind_buyer() returns trigger
language plpgsql security definer set search_path = '' as $$
declare token text := new.shipping_address->>'account_ticket';
begin
  if tg_op='UPDATE' then
    new.buyer_id := old.buyer_id;
    return new;
  end if;
  new.buyer_id := null;
  if token is not null then
    delete from public.checkout_tickets where ticket=token::uuid and expires_at>now()
      returning buyer_id into new.buyer_id;
    if not found then raise exception 'Invalid checkout ticket'; end if;
    new.shipping_address := new.shipping_address - 'account_ticket';
  end if;
  return new;
end;
$$;
drop trigger if exists ofra_bind_buyer on public.orders;
create trigger ofra_bind_buyer before insert or update of buyer_id on public.orders
  for each row execute function public.ofra_bind_buyer();

create or replace function public.ofra_my_account()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  buyer uuid := auth.uid();
  verified text;
  mail text;
  phones text[] := '{}';
  customer uuid;
  addresses jsonb;
begin
  if buyer is null then raise insufficient_privilege; end if;
  -- Account ownership comes from auth.uid(), including OAuth sessions.
  -- Confirmed contacts are optional and only expand legacy matches.
  select case when u.phone_confirmed_at is not null then ltrim(u.phone,'+') end,
         case when u.email_confirmed_at is not null then nullif(lower(btrim(u.email)),'') end
    into verified, mail from auth.users u where u.id=buyer;
  if coalesce(verified,'') <> '' then
    phones := array[verified,'+' || verified];
    if verified ~ '^9677[0-9]{8}$' then
      phones := phones || array[substr(verified,4), '0' || substr(verified,4)];
    end if;
    select c.id into customer from public.customers c where c.phone=any(phones)
      order by c.updated_at desc nulls last limit 1;
  end if;
  select jsonb_agg(jsonb_build_object('full_address',a.full_address,
    'governorate',a.governorate,'city',a.city,'street',a.street,
    'is_default',a.is_default) order by a.is_default desc,a.created_at desc,a.id)
    into addresses from public.customer_addresses a where a.customer_id=customer;
  -- Only the authenticated buyer may retrieve addresses from order history.
  -- Older Workers may have persisted a string or separate address columns.
  with history as (
    select o.created_at,
      coalesce(nullif(trim(o.shipping_address->>'full_address'),''),
               nullif(trim(o.shipping_address->>'address_details'),''),
               nullif(trim(to_jsonb(o)->>'full_address'),''),
               nullif(trim(to_jsonb(o)->>'address_details'),''),
               case when jsonb_typeof(o.shipping_address)='string'
                    then nullif(trim(o.shipping_address #>> '{}'),'') end) as details,
      coalesce(nullif(o.shipping_address->>'governorate',''),to_jsonb(o)->>'governorate') as gov,
      coalesce(nullif(o.shipping_address->>'city',''),to_jsonb(o)->>'city') as city,
      o.shipping_address->>'street' as street
    from public.orders o where o.buyer_id=buyer
  ), unique_addresses as (
    select details,gov,city,street,max(created_at) as last_used
    from history where coalesce(details,nullif(city,''),nullif(street,''),nullif(gov,'')) is not null
    group by details,gov,city,street
  ), ranked as (
    select *,row_number() over(order by last_used desc nulls last,details,gov,city,street) as pos
    from unique_addresses h
    where not exists (
      select 1 from jsonb_array_elements(addresses) a
      where (a->>'full_address') is not distinct from h.details
        and (a->>'governorate') is not distinct from h.gov
        and (a->>'city') is not distinct from h.city
        and (a->>'street') is not distinct from h.street)
  )
  select coalesce(addresses,'[]'::jsonb) || coalesce(jsonb_agg(jsonb_build_object(
    'full_address',details,'governorate',gov,'city',city,'street',street,
    'is_default',addresses is null and pos=1) order by pos),'[]'::jsonb)
    into addresses from ranked;
  return jsonb_build_object('ok',true,
    'full_name',(select c.full_name from public.customers c where c.id=customer),
    'email',mail,'addresses',coalesce(addresses,'[]'::jsonb),
    'orders',coalesce((select jsonb_agg(jsonb_build_object('order_number',o.order_number,
      'created_at',o.created_at,'order_status',o.order_status) order by o.created_at desc)
      from public.orders o where o.buyer_id=buyer or (o.buyer_id is null and
      (o.customer_phone=any(phones) or lower(o.customer_email)=mail))), '[]'::jsonb));
end;
$$;
revoke all on function public.ofra_my_account() from public, anon;
grant execute on function public.ofra_my_account() to authenticated;

-- Broadcast only a refresh signal. Order details always require the account RPC.
create or replace function public.ofra_order_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send('{}'::jsonb,'changed','ofra-order-updates',false);
  return null;
exception when others then
  raise warning 'Order refresh broadcast failed (%)', sqlstate;
  return null;
end;
$$;
drop trigger if exists ofra_order_changed on public.orders;
create trigger ofra_order_changed after insert or delete or update of order_status on public.orders
  for each statement execute function public.ofra_order_changed();
notify pgrst,'reload schema';
commit;
