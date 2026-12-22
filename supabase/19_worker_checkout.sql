-- Install after 16 and 18. Deploy the Worker adapter before switching traffic.
begin;
-- Checkout goes through the Worker and the atomic RPC in 19.
drop policy if exists "public_insert_orders" on public.orders;
drop policy if exists "public_insert_order_items" on public.order_items;
drop policy if exists "public_update_coupon_usage" on public.coupons;
revoke insert on public.orders, public.order_items from public, anon, authenticated;

revoke insert on public.orders, public.order_items from service_role;
drop trigger if exists ofra_count_checkout_coupon on public.orders;
drop function if exists public.ofra_count_checkout_coupon();

-- Keep ticket consumption inside the existing BEFORE INSERT trigger in 16.
do $$
begin
  if not exists (select from pg_trigger where tgrelid='public.orders'::regclass
      and tgname='ofra_bind_buyer' and tgenabled in ('O','A')) then
    raise exception 'Install 16_account_orders.sql first';
  end if;
end $$;

create or replace function public.ofra_submit_order(payload jsonb, verified_buyer uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  address jsonb := payload->'shipping_address';
  gov text := btrim(address->>'governorate');
  method text := payload->>'payment_method';
  receipt text := payload->>'payment_receipt_url';
  coupon text := nullif(btrim(payload->>'coupon_code'),'');
  settings public.store_settings%rowtype;
  product public.products%rowtype;
  promo public.coupons%rowtype;
  item jsonb;
  opt jsonb;
  opt_index integer;
  opt_name text;
  opt_id text;
  available integer;
  qty integer;
  base numeric;
  sale numeric;
  price numeric;
  subtotal numeric := 0;
  shipping numeric;
  discount numeric := 0;
  total numeric;
  lines jsonb := '[]';
  line_key text;
  seen text[] := '{}';
  saved public.orders%rowtype;
begin
  if not coalesce(jsonb_typeof(payload->'items')='array'
      and jsonb_array_length(payload->'items') between 1 and 100
      and jsonb_typeof(address)='object'
      and length(btrim(payload->>'customer_name')) between 1 and 150
      and (payload->>'customer_phone') ~ '^[+]?[0-9]{7,15}$'
      and length(btrim(address->>'full_address')) between 1 and 1000
      and gov in ('أمانة العاصمة','صنعاء','عدن','تعز','إب','الحديدة','حضرموت','ذمار','مأرب',
        'عمران','صعدة','الضالع','لحج','أبين','شبوة','المهرة','الجوف','ريمة','المحويت','حجة')
      and method in ('cod','transfer_wallet')
      and payload->>'currency_code' in ('YER','USD','SAR'),false) then
    raise exception 'invalid_order';
  end if;
  if method='cod' and gov not in ('صنعاء','أمانة العاصمة') then
    raise exception 'cod_unavailable';
  end if;

  if verified_buyer is null then
    if address ? 'account_ticket' then raise exception 'invalid_ticket'; end if;
  else
    perform 1 from public.checkout_tickets t
      where t.ticket::text=address->>'account_ticket' and t.buyer_id=verified_buyer
        and t.expires_at>now() for update;
    if not found then raise exception 'invalid_ticket'; end if;
  end if;

  if method='transfer_wallet' then
    if receipt is null or receipt !~* '^receipts/[^/[:cntrl:]]{1,128}[.](jpe?g|png|webp)$' then
      raise exception 'invalid_receipt';
    end if;
    -- Check the completed upload, including clients that bypass the storefront.
    perform 1 from storage.objects
      where bucket_id='payment-receipts' and name=receipt
        and (metadata->>'size')::bigint between 1 and 5242880
        and metadata->>'mimetype' = case lower(substring(receipt from '[.]([^.]+)$'))
          when 'png' then 'image/png'
          when 'webp' then 'image/webp'
          else 'image/jpeg' end
      for update;
    if not found or exists (select from public.orders where payment_receipt_url=receipt) then
      raise exception 'invalid_receipt';
    end if;
  elsif receipt is not null then raise exception 'invalid_receipt';
  end if;

  select * into strict settings from public.store_settings order by updated_at desc nulls last,id limit 1 for share;
  shipping := case when gov in ('صنعاء','أمانة العاصمة') then settings.sanaa_shipping_yer
                   else settings.governorates_shipping_yer end;
  if shipping is null or shipping<0 then raise exception 'invalid_order'; end if;

  -- Stable lock order across carts. Re-read each row for shared parent stock.
  for item in select value from jsonb_array_elements(payload->'items') order by value->>'product_id' loop
    if jsonb_typeof(item->'quantity') is distinct from 'number'
        or (item->>'quantity') !~ '^[1-9][0-9]{0,2}$' then raise exception 'invalid_quantity'; end if;
    qty := (item->>'quantity')::integer;
    if not coalesce((item->>'product_id') ~ '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$',false)
        then raise exception 'invalid_product'; end if;
    select * into product from public.products where id=(item->>'product_id')::uuid and is_active for update;
    if not found then raise exception 'invalid_product'; end if;
    opt := null; opt_index := null; opt_name := null; opt_id := null;
    base := product.base_price; sale := product.sale_price;
    if jsonb_array_length(product.variants)>0 then
      begin
        select v, n-1, label, vid into strict opt,opt_index,opt_name,opt_id
        from jsonb_array_elements(product.variants) with ordinality as variants(v,n)
        cross join lateral (select coalesce(nullif(v->>'id',''),nullif(v->>'variant_id','')) as vid,
          coalesce(nullif(v->>'option_value_ar',''),nullif(v->>'option_name_ar',''),
            nullif(v->>'option_value',''),nullif(v->>'option_name',''),nullif(v->>'name_ar',''),
            nullif(v->>'label_ar',''),nullif(v->>'title',''),nullif(v->>'name',''),v->>'id','خيار') as label) names
        where coalesce(v->>'is_active','true')='true' and
          case when item->>'variant_id' is not null then vid=item->>'variant_id'
            else vid is null and label=item->>'variant_name' end;
      exception when no_data_found or too_many_rows then raise exception 'invalid_variant';
      end;
      base := coalesce(nullif(opt->>'price','')::numeric,base);
      sale := nullif(opt->>'sale_price','')::numeric;
    elsif product.has_variants or item->>'variant_id' is not null or item->>'variant_name' is not null then
      raise exception 'invalid_variant';
    end if;
    line_key := product.id::text || ':' || coalesce(opt_index,-1)::text;
    if line_key=any(seen) then raise exception 'invalid_quantity'; end if;
    seen := array_append(seen,line_key);
    price := round(case when sale>0 and sale<base then sale else base end,2);
    if price is null or price<=0 or price>=1000000000000
       or jsonb_typeof(item->'unit_price_yer') is distinct from 'number'
       or jsonb_typeof(item->'total_price_yer') is distinct from 'number'
       or (item->>'unit_price_yer')::numeric<>price
       or round((item->>'total_price_yer')::numeric,2)<>price*qty then raise exception 'price_changed'; end if;
    if product.manage_stock then
      available := coalesce(opt->>'stock_quantity',opt->>'stockQuantity',opt->>'stock')::integer;
      if available is null then
        if coalesce(product.stock_quantity,0)<qty then raise exception 'insufficient_stock'; end if;
        update public.products set stock_quantity=stock_quantity-qty where id=product.id;
      else
        if available<qty then raise exception 'insufficient_stock'; end if;
        update public.products set variants=jsonb_set(variants,array[opt_index::text,'stock_quantity'],
          to_jsonb(available-qty)) where id=product.id;
      end if;
    elsif qty>99 then raise exception 'invalid_quantity';
    end if;
    subtotal := subtotal+price*qty;
    lines := lines || jsonb_build_array(jsonb_build_object('product_id',product.id,'name_ar',product.name_ar,
      'variant_id',opt_id,'variant_name',opt_name,'quantity',qty,'unit_price',price,'total_price',price*qty));
  end loop;

  if coupon is not null then
    select * into promo from public.coupons where code=coupon and is_active
      and (expires_at is null or expires_at>now()) and (usage_limit is null or used_count<usage_limit)
      and subtotal>=greatest(min_subtotal_yer,min_order_amount) for update;
    if not found or promo.discount_value<0 then raise exception 'invalid_coupon'; end if;
    if promo.discount_type='percent' then
      discount := least(subtotal*promo.discount_value/100,promo.max_discount_yer);
    elsif promo.discount_type in ('fixed','fixed_yer') then discount := promo.discount_value;
    else raise exception 'invalid_coupon'; end if;
    discount := round(greatest(0,least(subtotal,discount)),2);
    update public.coupons set used_count=used_count+1 where id=promo.id;
  end if;
  total := subtotal-discount+shipping;
  if jsonb_typeof(payload->'subtotal_yer') is distinct from 'number'
    or jsonb_typeof(payload->'shipping_yer') is distinct from 'number'
    or jsonb_typeof(payload->'total_yer') is distinct from 'number'
    or jsonb_typeof(coalesce(payload->'discount_yer','0')) is distinct from 'number'
    or round((payload->>'subtotal_yer')::numeric,2)<>subtotal
    or (payload->>'shipping_yer')::numeric<>shipping
    or round(coalesce((payload->>'discount_yer')::numeric,0),2)<>discount
    or round((payload->>'total_yer')::numeric,2)<>total then raise exception 'total_changed'; end if;

  insert into public.orders(order_number,customer_name,customer_phone,customer_email,shipping_address,
    payment_method,payment_receipt_url,subtotal_amount,discount_amount,shipping_amount,total_amount,
    currency_code,coupon_code,items,customer_note,order_status)
  values('OFRA-'||gen_random_uuid(),btrim(payload->>'customer_name'),payload->>'customer_phone',
    nullif(btrim(payload->>'customer_email'),''),jsonb_build_object('governorate',gov,'city',address->>'city',
      'full_address',btrim(address->>'full_address')) || case when verified_buyer is null then '{}'::jsonb
        else jsonb_build_object('account_ticket',address->>'account_ticket') end,
    method,receipt,subtotal,discount,shipping,total,'YER',coupon,lines,left(payload->>'customer_note',1000),'pending_review')
  returning * into saved;
  if saved.buyer_id is distinct from verified_buyer or saved.shipping_address ? 'account_ticket' then
    raise exception 'invalid_ticket';
  end if;
  insert into public.order_items(order_id,product_id,product_name,variant_name,quantity,unit_price,total_price)
    select saved.id,product_id,name_ar,variant_name,quantity,unit_price,total_price
      from jsonb_to_recordset(lines) as t(product_id text,name_ar text,variant_name text,
        quantity integer,unit_price numeric,total_price numeric);
  return jsonb_build_object('order_number',saved.order_number,'order_status',saved.order_status,
    'currency_code','YER','subtotal_yer',subtotal,'shipping_yer',shipping,'discount_yer',discount,
    'total_yer',total,'total_amount',total);
end $$;
revoke all on function public.ofra_submit_order(jsonb,uuid) from public,anon,authenticated;
grant execute on function public.ofra_submit_order(jsonb,uuid) to service_role;
notify pgrst,'reload schema';
commit;
