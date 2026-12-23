-- Accept additional raster receipt formats and recover stale variant IDs
-- by the current active option label without weakening price/stock checks.
begin;

do $migration$
declare
  definition text;
  patched text;
  old_variant_match text := $oldmatch$
        where lower(btrim(coalesce(v->>'is_active','true'))) in ('true','t','1','yes') and
          case when nullif(btrim(item->>'variant_id'),'') is not null
            then vid=btrim(item->>'variant_id')
            else btrim(label)=nullif(btrim(item->>'variant_name'),'') end;
$oldmatch$;
  new_variant_match text := $newmatch$
        where lower(btrim(coalesce(v->>'is_active','true'))) in ('true','t','1','yes') and
          case
            when nullif(btrim(item->>'variant_id'),'') is not null
              and exists (
                select 1
                from jsonb_array_elements(coalesce(product.variants,'[]'::jsonb)) as candidate(v)
                where coalesce(nullif(btrim(candidate.v->>'id'),''),nullif(btrim(candidate.v->>'variant_id'),''))=
                  btrim(item->>'variant_id')
              )
              then vid=btrim(item->>'variant_id')
            else btrim(label)=nullif(btrim(item->>'variant_name'),'')
          end;
$newmatch$;
  old_receipt_path text := $oldpath$receipt is null or receipt !~* '^receipts/[^/[:cntrl:]]{1,128}[.](jpe?g|png|webp)$'$oldpath$;
  legacy_receipt_path text := $legacypath$receipt is null or receipt !~ '^receipts/[A-Za-z0-9_-]{24}[.](jpe?g|png|webp)$'$legacypath$;
  new_receipt_path text := $newpath$receipt is null or receipt !~* '^receipts/[^/[:cntrl:]]{1,128}[.](jpe?g|png|webp|gif|bmp|avif|heic|heif|tiff?|ico)$'$newpath$;
  old_receipt_mime text := $oldmime$metadata->>'mimetype' = case lower(substring(receipt from '[.]([^.]+)$'))
          when 'png' then 'image/png'
          when 'webp' then 'image/webp'
          else 'image/jpeg' end$oldmime$;
  new_receipt_mime text := $newmime$metadata->>'mimetype' = case lower(substring(receipt from '[.]([^.]+)$'))
          when 'jpg' then 'image/jpeg'
          when 'jpeg' then 'image/jpeg'
          when 'png' then 'image/png'
          when 'webp' then 'image/webp'
          when 'gif' then 'image/gif'
          when 'bmp' then 'image/bmp'
          when 'avif' then 'image/avif'
          when 'heic' then 'image/heic'
          when 'heif' then 'image/heif'
          when 'tif' then 'image/tiff'
          when 'tiff' then 'image/tiff'
          when 'ico' then 'image/vnd.microsoft.icon'
          else null end$newmime$;
  occurrences integer;
begin
  select pg_get_functiondef('public.ofra_submit_order(jsonb,uuid)'::regprocedure)
    into definition;
  patched := definition;

  if position(new_variant_match in patched)=0 then
    occurrences := (length(patched)-length(replace(patched,old_variant_match,'')))
      / length(old_variant_match);
    if occurrences <> 1 then
      raise exception 'Expected one variant matching rule in ofra_submit_order; found %',
        occurrences;
    end if;
    patched := replace(patched,old_variant_match,new_variant_match);
  end if;

  if position(new_receipt_path in patched)=0 then
    occurrences := (length(patched)-length(replace(patched,old_receipt_path,'')))
      / length(old_receipt_path);
    if occurrences = 1 then
      patched := replace(patched,old_receipt_path,new_receipt_path);
    elsif occurrences = 0 then
      occurrences := (length(patched)-length(replace(patched,legacy_receipt_path,'')))
        / length(legacy_receipt_path);
      if occurrences <> 1 then
        raise exception 'Expected one receipt path validation in ofra_submit_order; found %',
          occurrences;
      end if;
      patched := replace(patched,legacy_receipt_path,new_receipt_path);
    else
      raise exception 'Expected at most one receipt path validation in ofra_submit_order; found %',
        occurrences;
    end if;
  end if;

  if position(new_receipt_mime in patched)=0 then
    occurrences := (length(patched)-length(replace(patched,old_receipt_mime,'')))
      / length(old_receipt_mime);
    if occurrences <> 1 then
      raise exception 'Expected one receipt MIME validation in ofra_submit_order; found %',
        occurrences;
    end if;
    patched := replace(patched,old_receipt_mime,new_receipt_mime);
  end if;

  if patched <> definition then
    execute patched;
  end if;
end
$migration$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'payment-receipts',
  'payment-receipts',
  false,
  5242880,
  array[
    'image/jpeg','image/png','image/webp','image/gif','image/bmp',
    'image/avif','image/heic','image/heif','image/tiff',
    'image/vnd.microsoft.icon'
  ]
)
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "public_upload_receipts_only" on storage.objects;
create policy "public_upload_receipts_only" on storage.objects
for insert to anon, authenticated with check (
  bucket_id = 'payment-receipts'
  and name ~* '^receipts/[^/[:cntrl:]]{1,128}[.](jpe?g|png|webp|gif|bmp|avif|heic|heif|tiff?|ico)$'
);

drop policy if exists "staff_read_payment_receipts" on storage.objects;
create policy "staff_read_payment_receipts" on storage.objects
for select to authenticated using (
  bucket_id in ('payment-receipts','store-media')
  and name ~* '^receipts/[^/[:cntrl:]]{1,128}[.](jpe?g|png|webp|gif|bmp|avif|heic|heif|tiff?|ico)$'
  and ((select public.ofra_my_permissions())->'permissions') ? 'orders.read'
);

notify pgrst, 'reload schema';
commit;
