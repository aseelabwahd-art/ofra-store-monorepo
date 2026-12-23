-- Allow a customer-entered area at the governorate shipping rate.
-- Shipping configuration stays in store_settings.shipping_zones (JSONB).
begin;

do $migration$
declare
  definition text;
  patched text;
  old_area_guard text := $oldarea$
    if exists (
      select 1
      from jsonb_array_elements(coalesce(
        nullif(settings.shipping_zones,'[]'::jsonb),
        settings.social_links->'__shipping_zones',
        '[]'::jsonb
      )) as province(value)
      cross join lateral jsonb_array_elements(coalesce(
        province.value->'areas',province.value->'districts',province.value->'zones','[]'::jsonb
      )) as area(value)
      where province.value->>'governorate'=gov
        and coalesce(province.value->>'is_active','true') in ('true','t','1')
        and coalesce(area.value->>'is_active','true') in ('true','t','1')
    ) then raise exception 'shipping_zone_required'; end if;
$oldarea$;
  new_area_guard text := $newarea$
    if length(coalesce(address->>'custom_area_name','')) > 120
        or coalesce(address->>'custom_area_name','') ~ '[[:cntrl:]]' then
      raise exception 'invalid_shipping_area';
    end if;
    if nullif(btrim(address->>'custom_area_name'),'') is null and exists (
      select 1
      from jsonb_array_elements(coalesce(
        nullif(settings.shipping_zones,'[]'::jsonb),
        settings.social_links->'__shipping_zones',
        '[]'::jsonb
      )) as province(value)
      cross join lateral jsonb_array_elements(coalesce(
        province.value->'areas',province.value->'districts',province.value->'zones','[]'::jsonb
      )) as area(value)
      where province.value->>'governorate'=gov
        and coalesce(province.value->>'is_active','true') in ('true','t','1')
        and coalesce(area.value->>'is_active','true') in ('true','t','1')
    ) then raise exception 'shipping_zone_required'; end if;
$newarea$;
  old_saved_address text := $oldaddress$
    nullif(btrim(payload->>'customer_email'),''),jsonb_build_object('governorate',gov,'city',address->>'city',
      'full_address',btrim(address->>'full_address')) || case when verified_buyer is null then '{}'::jsonb
        else jsonb_build_object('account_ticket',address->>'account_ticket') end,
$oldaddress$;
  new_saved_address text := $newaddress$
    nullif(btrim(payload->>'customer_email'),''),jsonb_build_object('governorate',gov,'city',address->>'city',
      'full_address',btrim(address->>'full_address')) ||
      case when nullif(btrim(address->>'custom_area_name'),'') is not null
        then jsonb_build_object('custom_area_name',btrim(address->>'custom_area_name'))
        else '{}'::jsonb end ||
      case when verified_buyer is null then '{}'::jsonb
        else jsonb_build_object('account_ticket',address->>'account_ticket') end,
$newaddress$;
  occurrences integer;
begin
  select pg_get_functiondef('public.ofra_submit_order(jsonb,uuid)'::regprocedure)
    into definition;

  if position('custom_area_name' in definition) > 0 then
    return;
  end if;

  occurrences := (length(definition) - length(replace(definition, old_area_guard, '')))
    / length(old_area_guard);
  if occurrences <> 1 then
    raise exception 'Expected one active-area requirement in ofra_submit_order; found %',
      occurrences;
  end if;
  patched := replace(definition, old_area_guard, new_area_guard);

  occurrences := (length(patched) - length(replace(patched, old_saved_address, '')))
    / length(old_saved_address);
  if occurrences <> 1 then
    raise exception 'Expected one saved shipping address in ofra_submit_order; found %',
      occurrences;
  end if;
  patched := replace(patched, old_saved_address, new_saved_address);

  execute patched;
end
$migration$;

notify pgrst, 'reload schema';
commit;
