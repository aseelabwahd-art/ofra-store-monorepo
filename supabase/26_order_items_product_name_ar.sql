-- Preserve the Arabic product name on order items and keep the checkout RPC
-- compatible with the additional column.
begin;

alter table public.order_items
  add column if not exists product_name_ar text not null default '';

update public.order_items
set product_name_ar = product_name
where btrim(product_name_ar) = ''
  and btrim(product_name) <> '';

do $migration$
declare
  definition text;
  patched text;
  old_insert text := $old$
  insert into public.order_items(order_id,product_id,product_name,variant_name,quantity,unit_price,total_price)
    select saved.id,product_id,name_ar,variant_name,quantity,unit_price,total_price
      from jsonb_to_recordset(lines) as t(product_id uuid,name_ar text,variant_name text,
        quantity integer,unit_price numeric,total_price numeric);
$old$;
  new_insert text := $new$
  insert into public.order_items(order_id,product_id,product_name,product_name_ar,variant_name,quantity,unit_price,total_price)
    select saved.id,product_id,name_ar,name_ar,variant_name,quantity,unit_price,total_price
      from jsonb_to_recordset(lines) as t(product_id uuid,name_ar text,variant_name text,
        quantity integer,unit_price numeric,total_price numeric);
$new$;
  occurrences integer;
begin
  select pg_get_functiondef('public.ofra_submit_order(jsonb,uuid)'::regprocedure)
    into definition;

  if position('product_name_ar' in definition) > 0 then
    return;
  end if;

  occurrences := (length(definition) - length(replace(definition, old_insert, '')))
    / length(old_insert);
  if occurrences <> 1 then
    raise exception 'Expected one order_items insert in ofra_submit_order; found %',
      occurrences;
  end if;

  patched := replace(definition, old_insert, new_insert);
  execute patched;
end
$migration$;

notify pgrst, 'reload schema';
commit;
