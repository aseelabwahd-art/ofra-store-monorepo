-- Updates the existing atomic checkout RPC without replacing unrelated logic.
-- Shipping configuration remains in store_settings.shipping_zones (JSONB).
begin;
do $migration$
declare
  definition text;
  patched text;
  old_shipping text := $old$
  shipping := case when gov in ('صنعاء','أمانة العاصمة') then settings.sanaa_shipping_yer
                   else settings.governorates_shipping_yer end;
$old$;
  new_shipping text := $new$
  if exists (
    select 1 from jsonb_array_elements(coalesce(
      nullif(settings.shipping_zones,'[]'::jsonb),
      settings.social_links->'__shipping_zones',
      '[]'::jsonb
    )) as province(value)
    where province.value->>'governorate'=gov
      and coalesce(province.value->>'is_active','true') not in ('true','t','1')
  ) then raise exception 'invalid_order'; end if;

  if address ? 'shipping_zone_id' then
    select (area.value->>'fee_yer')::numeric into shipping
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
      and area.value->>'id'=address->>'shipping_zone_id'
      and coalesce(area.value->>'is_active','true') in ('true','t','1')
    limit 1;
    if not found then raise exception 'invalid_shipping_zone'; end if;
  else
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

    select coalesce(
      nullif(province.value->>'fee_yer','')::numeric,
      nullif(province.value->>'shipping_yer','')::numeric,
      nullif(province.value->>'price','')::numeric
    ) into shipping
    from jsonb_array_elements(coalesce(
      nullif(settings.shipping_zones,'[]'::jsonb),
      settings.social_links->'__shipping_zones',
      '[]'::jsonb
    )) as province(value)
    where province.value->>'governorate'=gov
      and coalesce(province.value->>'is_active','true') in ('true','t','1')
    limit 1;
    if not found then
      shipping := case when gov in ('صنعاء','أمانة العاصمة') then settings.sanaa_shipping_yer
                       else settings.governorates_shipping_yer end;
    end if;
    if shipping is null then
      shipping := case when gov in ('صنعاء','أمانة العاصمة') then settings.sanaa_shipping_yer
                       else settings.governorates_shipping_yer end;
    end if;
  end if;
$new$;
  old_governorates text := $oldgov$and gov in ('أمانة العاصمة','صنعاء','عدن','تعز','إب','الحديدة','حضرموت','ذمار','مأرب',
        'عمران','صعدة','الضالع','لحج','أبين','شبوة','المهرة','الجوف','ريمة','المحويت','حجة')$oldgov$;
  new_governorates text := $newgov$and gov in ('أمانة العاصمة','صنعاء','عدن','تعز','إب','الحديدة','حضرموت','ذمار','مأرب',
        'عمران','صعدة','الضالع','لحج','أبين','شبوة','المهرة','الجوف','ريمة','المحويت','حجة','البيضاء','سقطرى')$newgov$;
begin
  select pg_get_functiondef('public.ofra_submit_order(jsonb,uuid)'::regprocedure)
    into definition;
  if position('shipping_zone_required' in definition) > 0
      and position('invalid_shipping_zone' in definition) > 0 then
    return;
  end if;
  patched := replace(definition, old_shipping, new_shipping);
  if patched = definition then
    raise exception 'Could not locate the shipping calculation in ofra_submit_order';
  end if;
  definition := patched;
  patched := replace(definition, old_governorates, new_governorates);
  if patched = definition then
    raise exception 'Could not locate the governorate validation in ofra_submit_order';
  end if;
  execute patched;
end
$migration$;
notify pgrst,'reload schema';
commit;
