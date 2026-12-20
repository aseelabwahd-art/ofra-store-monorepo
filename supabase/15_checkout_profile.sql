-- Return delivery defaults only for the caller’s verified phone.
begin;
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
    'full_name', (select c.full_name from public.customers c where c.id=customer),
    'email', (select c.email from public.customers c where c.id=customer),
    'orders', coalesce((select jsonb_agg(jsonb_build_object('order_number',o.order_number,
        'order_status',o.order_status) order by o.created_at desc)
        from public.orders o where o.customer_phone = any(phones)), '[]'::jsonb),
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
