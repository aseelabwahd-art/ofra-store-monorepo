-- Upgrade existing installations after 12. Run as database owner.
begin;
do $$
begin
  if to_regprocedure('public.ofra_my_permissions()') is null or not exists (
    select 1 from ofra_staff.members m join auth.users u on u.id=m.user_id
    where m.role='owner' and u.email_confirmed_at is not null and lower(u.email)=m.email
  ) then
    raise exception 'Configure a verified owner using 12_staff_permissions.sql first';
  end if;
end $$;

-- Installed before 12 on a fresh database. No staff resolver means no admin.
create or replace function public.is_ofra_admin()
returns boolean language plpgsql stable security invoker set search_path = '' as $$
begin
  if auth.uid() is null or to_regprocedure('public.ofra_my_permissions()') is null then
    return false;
  end if;
  return coalesce((public.ofra_my_permissions()->>'role') in ('owner','manager'), false);
end;
$$;
revoke all on function public.is_ofra_admin() from public, anon;
grant execute on function public.is_ofra_admin() to authenticated;

-- Staff order access is mediated by the permission-checked RPCs in 12.
drop policy if exists "admin_all_orders" on public.orders;
drop policy if exists "admin_all_order_items" on public.order_items;

-- A public UPDATE policy would also permit editing discounts and limits.
-- Count direct storefront inserts only. Backend service transactions manage
-- their own coupon accounting.
drop policy if exists "public_update_coupon_usage" on public.coupons;
create or replace function public.ofra_count_checkout_coupon()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.coupons set used_count = used_count + 1
    where code = new.coupon_code and is_active
      and (expires_at is null or expires_at > now())
      and (usage_limit is null or used_count < usage_limit);
  return new;
end;
$$;
revoke all on function public.ofra_count_checkout_coupon() from public, anon, authenticated;
drop trigger if exists ofra_count_checkout_coupon on public.orders;
create trigger ofra_count_checkout_coupon after insert on public.orders
for each row when (current_user in ('anon','authenticated') and new.coupon_code is not null)
execute function public.ofra_count_checkout_coupon();

drop policy if exists admin_all_store_settings on public.store_settings;
drop policy if exists ofra_owner_update_settings on public.store_settings;
create policy ofra_owner_update_settings on public.store_settings
for update to authenticated
using ((select public.ofra_my_permissions()->>'role') = 'owner')
with check ((select public.ofra_my_permissions()->>'role') = 'owner');
commit;
