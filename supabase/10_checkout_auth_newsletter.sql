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

-- Use confirmed contacts from Auth only, never values from the request.
create or replace function public.ofra_my_account()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  buyer uuid := auth.uid();
  verified text;
  mail text;
  phones text[] := '{}';
  customer uuid;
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
  return jsonb_build_object('ok', true,
    'email', mail,
    'orders', coalesce((select jsonb_agg(jsonb_build_object('order_number',o.order_number,
        'order_status',o.order_status) order by o.created_at desc)
        from public.orders o where (to_jsonb(o)->>'buyer_id') = buyer::text
          or ((to_jsonb(o)->>'buyer_id') is null and
              (o.customer_phone = any(phones) or lower(o.customer_email) = mail))), '[]'::jsonb),
    'addresses', coalesce((select jsonb_agg(jsonb_build_object('full_address',a.full_address,
        'governorate',a.governorate,'city',a.city,'street',a.street))
        from public.customer_addresses a where a.customer_id=customer),'[]'::jsonb));
end;
$$;
revoke all on function public.ofra_my_account() from public, anon;
grant execute on function public.ofra_my_account() to authenticated;
notify pgrst, 'reload schema';
commit;
