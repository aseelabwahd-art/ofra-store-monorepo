-- Align order_items.product_id with products.id and the checkout RPC record type.
-- Invalid legacy text aborts the transaction so no existing identifiers are lost.
begin;

do $column_type$
declare
  current_type text;
  nullable_column boolean;
  invalid_count bigint;
  empty_count bigint;
begin
  select c.udt_name, c.is_nullable = 'YES'
    into current_type, nullable_column
  from information_schema.columns c
  where c.table_schema = 'public'
    and c.table_name = 'order_items'
    and c.column_name = 'product_id';

  if not found then
    raise exception 'public.order_items.product_id does not exist';
  end if;

  if current_type = 'uuid' then
    null;
  elsif current_type in ('text', 'varchar', 'bpchar') then
    select
      count(*) filter (
        where product_id is not null
          and btrim(product_id::text) <> ''
          and btrim(product_id::text) !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      ),
      count(*) filter (
        where product_id is not null and btrim(product_id::text) = ''
      )
    into invalid_count, empty_count
    from public.order_items;

    if invalid_count > 0 then
      raise exception
        'Cannot convert order_items.product_id: % non-empty value(s) are not UUIDs. No data was changed; correct these rows and rerun migration 24.',
        invalid_count;
    end if;
    if empty_count > 0 and not nullable_column then
      raise exception
        'Cannot convert order_items.product_id: % empty value(s) exist on a NOT NULL column. No data was changed; review these rows before rerunning migration 24.',
        empty_count;
    end if;
    if empty_count > 0 then
      raise notice 'Converting % empty order_items.product_id value(s) to NULL.', empty_count;
    end if;

    alter table public.order_items
      alter column product_id type uuid
      using nullif(btrim(product_id::text), '')::uuid;
  else
    raise exception
      'Unsupported public.order_items.product_id type: %. Expected uuid or text.',
      current_type;
  end if;
end
$column_type$;

do $rpc$
declare
  definition text;
  patched text;
  old_record_type text := 'as t(product_id text,';
  new_record_type text := 'as t(product_id uuid,';
  occurrences integer;
begin
  select pg_get_functiondef('public.ofra_submit_order(jsonb,uuid)'::regprocedure)
    into definition;

  if position(new_record_type in definition) > 0 then
    return;
  end if;

  occurrences := (length(definition) - length(replace(definition, old_record_type, '')))
    / length(old_record_type);
  if occurrences <> 1 then
    raise exception
      'Expected one text product_id record field in ofra_submit_order; found %',
      occurrences;
  end if;

  patched := replace(definition, old_record_type, new_record_type);
  execute patched;
end
$rpc$;

notify pgrst, 'reload schema';
commit;
