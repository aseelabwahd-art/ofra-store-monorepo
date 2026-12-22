-- Verified phone contacts can also retrieve saved delivery defaults.
begin;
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
    'full_name', (select c.full_name from public.customers c where c.id=customer),
    'email', mail,
    'orders', coalesce((select jsonb_agg(jsonb_build_object('order_number',o.order_number,
        'order_status',o.order_status) order by o.created_at desc)
        from public.orders o where (to_jsonb(o)->>'buyer_id') = buyer::text
          or ((to_jsonb(o)->>'buyer_id') is null and
              (o.customer_phone = any(phones) or lower(o.customer_email) = mail))), '[]'::jsonb),
    'addresses', coalesce((select jsonb_agg(jsonb_build_object('full_address',a.full_address,
        'governorate',a.governorate,'city',a.city,'street',a.street,
        'is_default',a.is_default) order by a.is_default desc, a.created_at desc, a.id)
        from public.customer_addresses a where a.customer_id=customer),'[]'::jsonb));
end;
$$;
revoke all on function public.ofra_my_account() from public, anon;
grant execute on function public.ofra_my_account() to authenticated;
notify pgrst, 'reload schema';
commit;
