-- Apply after 12, 16, 17 and 18. Independent of the Worker rollout in 19.
-- Staff and customers use separate security-definer RPCs. Direct reads and
-- status changes bypass their projections, archive logic and validation.
begin;
do $$
begin
  if to_regprocedure('public.ofra_my_account()') is null or
     to_regprocedure('public.ofra_admin_orders(text,uuid,text,jsonb,integer)') is null or
     to_regprocedure('public.ofra_my_permissions()') is null then
    raise exception 'Install the account and staff migrations first';
  end if;
end $$;

alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table ofra_staff.members enable row level security;
revoke all on public.orders, public.order_items, ofra_staff.members from public,anon,authenticated;
revoke all on schema ofra_staff from public,anon,authenticated;

-- Remove permissive policies even when a previous installation renamed them.
-- Leave policies for backend roles and restrictive policies intact.
do $$
declare pol record;
begin
  for pol in select schemaname,tablename,policyname from pg_policies
    where (schemaname,tablename) in (('public','orders'),('public','order_items'),('ofra_staff','members'))
      and permissive='PERMISSIVE' and roles && array['anon','authenticated','public']::name[]
  loop
    execute format('drop policy %I on %I.%I',pol.policyname,pol.schemaname,pol.tablename);
  end loop;
end $$;

-- Fail closed even if a future migration re-grants default table permissions.
drop policy if exists ofra_orders_rpc_only on public.orders;
create policy ofra_orders_rpc_only on public.orders as restrictive for all
  to anon,authenticated using (false) with check (false);
drop policy if exists ofra_items_rpc_only on public.order_items;
create policy ofra_items_rpc_only on public.order_items as restrictive for all
  to anon,authenticated using (false) with check (false);
drop policy if exists ofra_members_rpc_only on ofra_staff.members;
create policy ofra_members_rpc_only on ofra_staff.members as restrictive for all
  to anon,authenticated using (false) with check (false);

create or replace function ofra_staff.require_permission(p text)
returns void language plpgsql security definer set search_path = '' as $$
declare member jsonb := public.ofra_my_permissions();
begin
  if (member->'permissions' ? p) is not true or
      (p='users.manage' and (member->>'role' in ('owner','manager')) is not true) then
    raise exception 'permission denied' using errcode='42501';
  end if;
end $$;
revoke all on all functions in schema ofra_staff from public,anon,authenticated;
revoke all on function public.ofra_staff_list(),public.ofra_staff_change(text,uuid,text,text,text[]),
  public.ofra_staff_accept(text),public.ofra_my_permissions(),public.ofra_admin_orders(text,uuid,text,jsonb,integer),
  public.ofra_my_account() from public,anon;
grant execute on function public.ofra_staff_list(),public.ofra_staff_change(text,uuid,text,text,text[]),
  public.ofra_staff_accept(text),public.ofra_my_permissions(),public.ofra_admin_orders(text,uuid,text,jsonb,integer),
  public.ofra_my_account() to authenticated;
notify pgrst,'reload schema';
commit;
