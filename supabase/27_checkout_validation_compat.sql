-- Align variant matching with the option labels exposed by the Worker.
-- Keep receipt metadata failures inside invalid_receipt validation.
begin;

do $migration$
declare
  definition text;
  patched text;
  old_variant_label text := $oldlabel$coalesce(nullif(v->>'option_value_ar',''),nullif(v->>'option_name_ar',''),
            nullif(v->>'option_value',''),nullif(v->>'option_name',''),nullif(v->>'name_ar',''),
            nullif(v->>'label_ar',''),nullif(v->>'title',''),nullif(v->>'name',''),v->>'id','خيار') as label) names$oldlabel$;
  new_variant_label text := $newlabel$coalesce(nullif(btrim(v->>'option_value_ar'),''),nullif(btrim(v->>'option_value'),''),
            nullif(btrim(v->>'name_ar'),''),nullif(btrim(v->>'label_ar'),''),nullif(btrim(v->>'title'),''),
            nullif(btrim(v->>'name'),''),'خيار '||n::text) as label) names$newlabel$;
  old_variant_match text := $oldmatch$
        where coalesce(v->>'is_active','true')='true' and
          case when item->>'variant_id' is not null then vid=item->>'variant_id'
            else vid is null and label=item->>'variant_name' end;
$oldmatch$;
  new_variant_match text := $newmatch$
        where lower(btrim(coalesce(v->>'is_active','true'))) in ('true','t','1','yes') and
          case when nullif(btrim(item->>'variant_id'),'') is not null
            then vid=btrim(item->>'variant_id')
            else btrim(label)=nullif(btrim(item->>'variant_name'),'') end;
$newmatch$;
  old_variant_id text := $oldid$coalesce(nullif(v->>'id',''),nullif(v->>'variant_id','')) as vid$oldid$;
  new_variant_id text := $newid$coalesce(nullif(btrim(v->>'id'),''),nullif(btrim(v->>'variant_id'),'')) as vid$newid$;
  old_receipt_size text := $oldsize$and (metadata->>'size')::bigint between 1 and 5242880$oldsize$;
  old_receipt_object_check text := $oldobject$
    perform 1 from storage.objects where bucket_id='payment-receipts' and name=receipt for update;
$oldobject$;
  new_receipt_size text := $newsize$
        and case when metadata->>'size' ~ '^[0-9]{1,10}$'
          then (metadata->>'size')::bigint else 0 end between 1 and 5242880
$newsize$;
  new_receipt_object_check text := $newobject$
    perform 1 from storage.objects
      where bucket_id='payment-receipts' and name=receipt
        and case when metadata->>'size' ~ '^[0-9]{1,10}$'
          then (metadata->>'size')::bigint else 0 end between 1 and 5242880
        and metadata->>'mimetype' = case lower(substring(receipt from '[.]([^.]+)$'))
          when 'png' then 'image/png'
          when 'webp' then 'image/webp'
          else 'image/jpeg' end
      for update;
$newobject$;
  safe_receipt_size_marker text := $safesize$and case when metadata->>'size' ~ '^[0-9]{1,10}$'$safesize$;
  old_area_guard text := $oldarea$
    if length(coalesce(address->>'custom_area_name','')) > 120
$oldarea$;
  new_area_guard text := $newarea$
    if address ? 'shipping_zone_id'
        and nullif(btrim(address->>'custom_area_name'),'') is not null then
      raise exception 'invalid_shipping_area';
    end if;
    if length(coalesce(address->>'custom_area_name','')) > 120
$newarea$;
  occurrences integer;
begin
  select pg_get_functiondef('public.ofra_submit_order(jsonb,uuid)'::regprocedure)
    into definition;

  if position('btrim(label)=nullif(btrim(item->>' in definition) > 0
      and position('product_name_ar' in definition) > 0 then
    return;
  end if;

  occurrences := (length(definition) - length(replace(definition, old_variant_label, '')))
    / length(old_variant_label);
  if occurrences <> 1 then
    raise exception 'Expected one variant display label in ofra_submit_order; found %',
      occurrences;
  end if;
  patched := replace(definition, old_variant_label, new_variant_label);

  occurrences := (length(patched) - length(replace(patched, old_variant_id, '')))
    / length(old_variant_id);
  if occurrences <> 1 then
    raise exception 'Expected one variant id selector in ofra_submit_order; found %',
      occurrences;
  end if;
  patched := replace(patched, old_variant_id, new_variant_id);

  occurrences := (length(patched) - length(replace(patched, old_variant_match, '')))
    / length(old_variant_match);
  if occurrences <> 1 then
    raise exception 'Expected one variant matching rule in ofra_submit_order; found %',
      occurrences;
  end if;
  patched := replace(patched, old_variant_match, new_variant_match);

  if position(new_receipt_size in patched) = 0
      and position(safe_receipt_size_marker in patched) = 0 then
    occurrences := (length(patched) - length(replace(patched, old_receipt_size, '')))
      / length(old_receipt_size);
    if occurrences = 1 then
      patched := replace(patched, old_receipt_size, new_receipt_size);
    elsif occurrences = 0 then
      occurrences := (length(patched) - length(replace(patched, old_receipt_object_check, '')))
        / length(old_receipt_object_check);
      if occurrences <> 1 then
        raise exception 'Expected one receipt storage check in ofra_submit_order; found %',
          occurrences;
      end if;
      patched := replace(patched, old_receipt_object_check, new_receipt_object_check);
    else
      raise exception 'Expected at most one receipt size validation in ofra_submit_order; found %',
        occurrences;
    end if;
  end if;

  occurrences := (length(patched) - length(replace(patched, old_area_guard, '')))
    / length(old_area_guard);
  if occurrences <> 1 then
    raise exception 'Expected one custom area validation in ofra_submit_order; found %',
      occurrences;
  end if;
  patched := replace(patched, old_area_guard, new_area_guard);

  execute patched;
end
$migration$;

notify pgrst, 'reload schema';
commit;
