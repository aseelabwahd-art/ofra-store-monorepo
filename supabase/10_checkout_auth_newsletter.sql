-- Run once in the store's Supabase SQL editor. Phone delivery is configured
-- separately in Auth > Providers > Phone. No service key belongs in Flutter.
begin;

create table if not exists public.ofra_newsletter (
  email text primary key check (length(email) between 3 and 254),
  created_at timestamptz not null default now()
);
alter table public.ofra_newsletter enable row level security;
revoke all on public.ofra_newsletter from public, anon, authenticated;
grant select, insert on public.ofra_newsletter to service_role;

create or replace function public.ofra_subscribe(p_email text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  address text := lower(btrim(p_email));
begin
  if address is null or length(address) > 254 or
     address !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' then
    raise exception 'بريد إلكتروني غير صالح' using errcode = '22023';
  end if;
  insert into public.ofra_newsletter(email) values(address)
    on conflict (email) do nothing;
  -- Identical responses keep existing subscribers private.
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.ofra_subscribe(text) from public;
grant execute on function public.ofra_subscribe(text) to anon, authenticated;

-- Only use the confirmed phone of the caller. Never accept a customer ID or
-- a phone number from the request body.
create or replace function public.ofra_my_account()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  verified text;
  phones text[];
  customer uuid;
begin
  select ltrim(u.phone, '+') into verified from auth.users u
    where u.id = auth.uid() and u.phone_confirmed_at is not null;
  if coalesce(verified,'') = '' then
    raise exception 'يلزم تأكيد الهاتف' using errcode='42501';
  end if;
  phones := array[verified, '+' || verified];
  if verified ~ '^9677[0-9]{8}$' then
    phones := phones || array[substr(verified,4), '0' || substr(verified,4)];
  end if;
  select c.id into customer from public.customers c where c.phone = any(phones)
    order by c.updated_at desc nulls last limit 1;
  return jsonb_build_object('ok', true,
    'email', (select c.email from public.customers c where c.id=customer),
    'orders', coalesce((select jsonb_agg(jsonb_build_object('order_number',o.order_number,
        'order_status',o.order_status) order by o.created_at desc)
        from public.orders o where o.customer_phone = any(phones)), '[]'::jsonb),
    'addresses', coalesce((select jsonb_agg(jsonb_build_object('full_address',a.full_address,
        'governorate',a.governorate,'city',a.city,'street',a.street))
        from public.customer_addresses a where a.customer_id=customer),'[]'::jsonb));
end;
$$;
revoke all on function public.ofra_my_account() from public, anon;
grant execute on function public.ofra_my_account() to authenticated;
notify pgrst, 'reload schema';
commit;
