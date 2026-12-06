begin;

alter table public.quote_items
  add column product_name_snapshot text,
  add column sku_snapshot text,
  add column color_snapshot text,
  add column size_snapshot text;

-- For historical quotes, prefer the immutable record of an existing order. Otherwise
-- the catalog is the only available source for attributes that were not stored.
alter table public.quote_items disable trigger quote_items_freeze;
update public.quote_items qi
set product_name_snapshot = coalesce(snapshot.product_name_snapshot, p.name),
    sku_snapshot = coalesce(snapshot.sku_snapshot, v.sku),
    color_snapshot = coalesce(snapshot.color_snapshot, v.color_name),
    size_snapshot = coalesce(snapshot.size_snapshot, v.size_code)
from public.quotes q, public.product_variants v
join public.products p on p.id = v.product_id,
lateral (
  select oi.product_name_snapshot, oi.sku_snapshot, oi.color_snapshot, oi.size_snapshot
  from public.orders o join public.order_items oi on oi.order_id = o.id
  where o.quote_id = q.id and oi.product_variant_id = v.id
  order by oi.id limit 1
) snapshot
where qi.quote_id = q.id and qi.product_variant_id = v.id and q.sent_at is not null;

update public.quote_items qi
set product_name_snapshot = p.name, sku_snapshot = v.sku,
    color_snapshot = v.color_name, size_snapshot = v.size_code
from public.quotes q, public.product_variants v join public.products p on p.id = v.product_id
where qi.quote_id = q.id and qi.product_variant_id = v.id
  and q.sent_at is not null and qi.product_name_snapshot is null;
alter table public.quote_items enable trigger quote_items_freeze;

create function private.check_quote_availability(p_quote_id uuid)
returns void
language plpgsql set search_path = '' as $$
declare problem record;
begin
  select v.sku, coalesce(i.quantity_available, 0) as available, sum(qi.quantity) as required
    into problem
  from public.quote_items qi
  join public.product_variants v on v.id = qi.product_variant_id
  left join public.inventory i on i.product_variant_id = v.id
  where qi.quote_id = p_quote_id and v.fulfillment_mode = 'stock'
  group by v.id, v.sku, i.quantity_available
  having coalesce(i.quantity_available, 0) < sum(qi.quantity)
  order by v.sku limit 1;
  if found then
    raise exception 'Stock insuficiente para SKU %. Disponible: %, solicitado: %',
      problem.sku, problem.available, problem.required using errcode = '22023';
  end if;

  select v.sku into problem
  from public.quote_items qi join public.product_variants v on v.id = qi.product_variant_id
  where qi.quote_id = p_quote_id and v.fulfillment_mode = 'made_to_order' and not exists (
    select 1 from public.product_recipes r
      join public.product_recipe_materials rm on rm.recipe_id = r.id
    where r.product_variant_id = v.id and r.status = 'active'
  )
  order by v.sku limit 1;
  if found then
    raise exception 'La variante % necesita una receta activa. Configúrala en Materiales y producción.',
      problem.sku using errcode = '22023';
  end if;

  select m.name, m.unit, m.is_active, m.quantity_on_hand - m.quantity_reserved as available,
         sum(ceil(qi.quantity * rm.quantity_per_unit * (1 + rm.waste_percent / 100) * 1000) / 1000) as required
    into problem
  from public.quote_items qi
  join public.product_variants v on v.id = qi.product_variant_id and v.fulfillment_mode = 'made_to_order'
  join public.product_recipes r on r.product_variant_id = v.id and r.status = 'active'
  join public.product_recipe_materials rm on rm.recipe_id = r.id
  join public.materials m on m.id = rm.material_id
  where qi.quote_id = p_quote_id
  group by m.id
  having not m.is_active or m.quantity_on_hand - m.quantity_reserved <
    sum(ceil(qi.quantity * rm.quantity_per_unit * (1 + rm.waste_percent / 100) * 1000) / 1000)
  order by m.name limit 1;
  if found then
    if not problem.is_active then
      raise exception 'La receta usa un material inactivo: %', problem.name using errcode = '22023';
    end if;
    raise exception 'Material insuficiente: %. Disponible: %, requerido: % %',
      problem.name, problem.available, problem.required, problem.unit using errcode = '22023';
  end if;
end;
$$;
revoke all on function private.check_quote_availability(uuid) from public, anon, authenticated;


create or replace function public.admin_send_quote(p_quote_id uuid,p_items jsonb,p_discount numeric,p_shipping numeric,p_valid_until date)
returns void language plpgsql security definer set search_path='' as $$
declare v_quote public.quotes%rowtype; v_subtotal numeric; v_count integer;
begin
  if not private.is_admin() then raise exception 'Se requiere administrador activo' using errcode='42501'; end if;
  select * into v_quote from public.quotes where id=p_quote_id for update;
  if v_quote.id is null then raise exception 'Cotización no encontrada' using errcode='22023'; end if;
  if v_quote.status not in ('submitted','under_review') then raise exception 'Solo se puede valorar una solicitud recibida o en revisión' using errcode='22023'; end if;
  if p_discount is null or p_shipping is null or p_discount<0 or p_shipping<0
    or p_discount::text in ('NaN','Infinity','-Infinity') or p_shipping::text in ('NaN','Infinity','-Infinity')
    or p_discount<>round(p_discount,2) or p_shipping<>round(p_shipping,2) then
    raise exception 'Los importes deben ser no negativos y tener como máximo dos decimales' using errcode='22023';
  end if;
  if v_quote.delivery_method = 'pickup' and p_shipping <> 0 then
    raise exception 'El recojo en taller no admite costo de envío' using errcode = '22023';
  end if;
  if p_valid_until is null or p_valid_until < (now() at time zone 'America/La_Paz')::date then raise exception 'La vigencia no puede estar vencida' using errcode='22023'; end if;
  if p_items is null or jsonb_typeof(p_items)<>'array' then raise exception 'Prendas inválidas' using errcode='22023'; end if;
  select count(*) into v_count from public.quote_items where quote_id=p_quote_id;
  if v_count=0 or jsonb_array_length(p_items)<>v_count then raise exception 'Incluye todas las prendas de la cotización' using errcode='22023'; end if;
  if (select count(distinct id) from jsonb_to_recordset(p_items) as x(id uuid,unit_price numeric))<>v_count
    or exists(select 1 from jsonb_to_recordset(p_items) as x(id uuid,unit_price numeric)
      left join public.quote_items qi on qi.id=x.id and qi.quote_id=p_quote_id
      where qi.id is null or x.unit_price is null or x.unit_price<0 or x.unit_price::text in ('NaN','Infinity','-Infinity') or x.unit_price<>round(x.unit_price,2)) then
    raise exception 'Cada prenda debe tener un precio válido y aparecer una sola vez' using errcode='22023';
  end if;
  update public.quote_items qi set unit_price_snapshot=x.unit_price,unit_price_override=null
    from jsonb_to_recordset(p_items) as x(id uuid,unit_price numeric) where qi.id=x.id and qi.quote_id=p_quote_id;
  update public.quote_item_services qis set pricing_mode_snapshot=coalesce(qis.pricing_mode_snapshot,cs.pricing_mode),
    unit_price_snapshot=coalesce(qis.unit_price_override,qis.unit_price_snapshot,cs.unit_price),unit_price_override=null
    from public.customization_services cs where cs.id=qis.service_id and qis.quote_item_id in (select id from public.quote_items where quote_id=p_quote_id);
  select coalesce(sum(line_total),0) into v_subtotal from public.v_quote_item_pricing where quote_id=p_quote_id;
  if p_discount>v_subtotal then raise exception 'El descuento no puede superar el subtotal' using errcode='22023'; end if;
  perform v.id from public.product_variants v
  where v.id in (select product_variant_id from public.quote_items where quote_id = p_quote_id)
  order by v.id for share;
  perform private.check_quote_availability(p_quote_id);
  update public.quote_items qi
  set product_name_snapshot = p.name, sku_snapshot = v.sku,
      color_snapshot = v.color_name, size_snapshot = v.size_code
  from public.product_variants v join public.products p on p.id = v.product_id
  where qi.quote_id = p_quote_id and qi.product_variant_id = v.id;
  update public.quotes set discount_amount=p_discount,shipping_amount=p_shipping,valid_until=p_valid_until,status='sent',sent_at=now() where id=p_quote_id;
end $$;

-- A hidden make-to-order variant can be prepared before an offer is sent.
create function private.ensure_offer_variant(p_product_id uuid, p_size text, p_color text, p_price numeric)
returns uuid
language plpgsql set search_path = '' as $$
declare variant_id uuid; color text := btrim(p_color);
begin
  if p_size is null or p_size not in ('XXXS','XXS','XS','S','M','L','XL','XXL','XXXL','UNICA')
    or color is null or length(color) not between 2 and 50
    or p_price is null or p_price::text in ('NaN','Infinity','-Infinity')
    or p_price not between 0 and 99999999.99 or p_price <> round(p_price, 2) then
    raise exception 'Completa talla, color y precio por cada línea' using errcode = '22023';
  end if;
  perform 1 from public.products where id = p_product_id for update;
  select v.id into variant_id from public.product_variants v
  where v.product_id = p_product_id and v.size_code = p_size
    and lower(btrim(v.color_name)) = lower(color)
    and (v.status = 'active' or (v.status = 'inactive' and v.fulfillment_mode = 'made_to_order' and v.sku like 'COT-%'))
  order by (v.status = 'active') desc, v.id limit 1 for share;
  if not found then
    if exists (select 1 from public.product_variants v where v.product_id = p_product_id
      and v.size_code = p_size and lower(btrim(v.color_name)) = lower(color)) then
      raise exception 'La configuración elegida está desactivada. Revisa su disponibilidad en Productos.' using errcode = '22023';
    end if;
    insert into public.product_variants(product_id, sku, color_name, size_code, base_price, status, fulfillment_mode)
    values (p_product_id, 'COT-' || replace(gen_random_uuid()::text, '-', ''), color, p_size, p_price, 'inactive', 'made_to_order')
    returning id into variant_id;
  end if;
  return variant_id;
end;
$$;
revoke all on function private.ensure_offer_variant(uuid, text, text, numeric) from public, anon, authenticated;

create function public.admin_prepare_quote_variant(
  p_quote_id uuid, p_position integer, p_size text, p_color text, p_unit_price numeric
)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare quote_status public.quote_status; product_id uuid; variant_id uuid;
begin
  if not private.is_admin() then raise exception 'Se requiere un administrador activo' using errcode = '42501'; end if;
  select status into quote_status from public.quotes where id = p_quote_id for update;
  if not found or quote_status not in ('submitted', 'under_review') then
    raise exception 'Esta solicitud ya no se puede valorar' using errcode = '22023';
  end if;
  if p_position is null then
    select r.product_id into product_id from public.quote_product_requests r where r.quote_id = p_quote_id;
  else
    select b.product_id into product_id from public.quote_batches b
    where b.quote_id = p_quote_id and b.position = p_position;
  end if;
  if product_id is null then raise exception 'No se encontró la prenda solicitada' using errcode = '22023'; end if;
  variant_id := private.ensure_offer_variant(product_id, p_size, p_color, p_unit_price);
  return (select jsonb_build_object('sku', v.sku, 'mode', v.fulfillment_mode)
          from public.product_variants v where v.id = variant_id);
end;
$$;
revoke all on function public.admin_prepare_quote_variant(uuid, integer, text, text, numeric) from public, anon;
grant execute on function public.admin_prepare_quote_variant(uuid, integer, text, text, numeric) to authenticated;

create or replace function private.send_bulk_offer(p_quote_id uuid, p_offers jsonb, p_discount numeric, p_shipping numeric, p_valid_until date)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  q public.quotes%rowtype;
  line record;
  variant uuid;
  item uuid;
  design_id uuid;
  offered_design jsonb;
  prices jsonb := '[]';
begin
  if not private.is_admin() then raise exception 'Se requiere un administrador activo' using errcode = '42501'; end if;
  select * into q from public.quotes where id = p_quote_id for update;
  if not found or q.status not in ('submitted', 'under_review')
    or exists(select 1 from public.quote_items where quote_id = p_quote_id) then
    raise exception 'Esta solicitud ya no se puede valorar' using errcode = '22023';
  end if;
  if jsonb_typeof(p_offers) is distinct from 'array' or jsonb_array_length(p_offers) not between 1 and 300 then
    raise exception 'Incluye todas las tallas en la oferta' using errcode = '22023';
  end if;
  if exists (
    with requested as (
      select b.position, s.key as requested, s.value::integer as quantity
      from public.quote_batches b cross join lateral jsonb_each_text(b.sizes) s
      where b.quote_id = p_quote_id
    ), offered as (
      select * from jsonb_to_recordset(p_offers)
        as x(position integer, requested text, size text, color text, price numeric, quantity integer)
    )
    select 1 from requested r full join offered o using (position, requested)
    group by r.position, r.requested, r.quantity
    having r.position is null or count(o.position) = 0
      or (r.requested <> 'TALLER' and count(o.position) <> 1)
      or bool_or(o.quantity <= 0)
      or sum(coalesce(o.quantity, r.quantity)) <> r.quantity
      or count(distinct (o.size, lower(btrim(o.color)))) <> count(o.position)
  ) then
    raise exception 'La suma por talla debe coincidir con la cantidad de prendas solicitada' using errcode = '22023';
  end if;

  for line in
    select b.product_id, b.product_name, b.design, o.size, o.color, o.price,
           coalesce(o.quantity, (b.sizes ->> o.requested)::integer) as quantity
    from jsonb_to_recordset(p_offers)
      as o(position integer, requested text, size text, color text, price numeric, quantity integer)
    join public.quote_batches b on b.quote_id = p_quote_id and b.position = o.position
    order by b.product_id, b.position, o.size, o.color
  loop
    variant := private.ensure_offer_variant(line.product_id, line.size, line.color, line.price);
    design_id := null;
    if line.design is not null and btrim(line.color) ~* '^#[0-9a-f]{6}$' then
      offered_design := jsonb_set(line.design, '{color}', to_jsonb(lower(btrim(line.color))));
      insert into public.designs(customer_id, name, design_data)
      values (q.customer_id, left(line.product_name, 120), offered_design) returning id into design_id;
    end if;
    insert into public.quote_items(quote_id, product_variant_id, quantity, unit_price_snapshot, design_id)
    values (p_quote_id, variant, line.quantity, line.price, design_id) returning id into item;
    prices := prices || jsonb_build_object('id', item, 'unit_price', line.price);
  end loop;
  perform public.admin_send_quote(p_quote_id, prices, p_discount, p_shipping, p_valid_until);
end;
$$;

create or replace function public.convert_quote_to_order(p_quote_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_quote public.quotes%rowtype; v_order_id uuid; v_existing_order uuid; v_order_item_id uuid;
  v_item record; v_service record; v_delivery_address public.customer_addresses%rowtype;
  v_mode text;
begin
  if not (select private.is_admin()) then raise exception 'Solo un administrador puede convertir cotizaciones en pedidos' using errcode='42501'; end if;
  select * into v_quote from public.quotes where id=p_quote_id for update;
  if v_quote.id is null then raise exception 'Cotización no encontrada'; end if;
  if v_quote.status<>'approved' then raise exception 'La cotización debe estar aprobada por el cliente'; end if;
  select id into v_existing_order from public.orders where quote_id=p_quote_id;
  if v_existing_order is not null then return v_existing_order; end if;
  -- The deadline applies when the customer responds. An accepted offer remains convertible.
  if not exists(select 1 from public.quote_items where quote_id=p_quote_id) then raise exception 'La cotización debe tener prendas'; end if;
  -- Keep fulfillment mode and the active recipe stable throughout conversion.
  perform v.id
  from public.product_variants v
  where v.id in (select product_variant_id from public.quote_items where quote_id=p_quote_id)
  order by v.id for share;
  perform i.product_variant_id from public.inventory i where i.product_variant_id in (select product_variant_id from public.quote_items where quote_id=p_quote_id) order by i.product_variant_id for update;
  perform m.id from public.materials m where m.id in (select prm.material_id from public.quote_items qi join public.product_variants pv on pv.id=qi.product_variant_id and pv.fulfillment_mode='made_to_order' join public.product_recipes pr on pr.product_variant_id=pv.id and pr.status='active' join public.product_recipe_materials prm on prm.recipe_id=pr.id where qi.quote_id=p_quote_id) order by m.id for update;
  perform private.check_quote_availability(p_quote_id);
  if v_quote.delivery_method='delivery' then
    if v_quote.delivery_address_id is null then raise exception 'El pedido de entrega necesita una dirección'; end if;
    select * into v_delivery_address from public.customer_addresses where id=v_quote.delivery_address_id and customer_id=v_quote.customer_id;
    if v_delivery_address.id is null then raise exception 'La dirección de entrega no es válida'; end if;
  end if;
  insert into public.orders(quote_id,customer_id,status,delivery_method,shipping_recipient_name,shipping_phone,shipping_address,shipping_neighborhood,shipping_city,shipping_department,shipping_reference,discount_amount,shipping_amount,customer_notes,admin_notes)
  values(v_quote.id,v_quote.customer_id,'confirmed',v_quote.delivery_method,
    case when v_quote.delivery_method='delivery' then v_delivery_address.recipient_name end,
    case when v_quote.delivery_method='delivery' then v_delivery_address.phone end,
    case when v_quote.delivery_method='delivery' then v_delivery_address.address_line end,
    case when v_quote.delivery_method='delivery' then v_delivery_address.neighborhood end,
    case when v_quote.delivery_method='delivery' then v_delivery_address.city end,
    case when v_quote.delivery_method='delivery' then v_delivery_address.department end,
    case when v_quote.delivery_method='delivery' then v_delivery_address.reference end,
    v_quote.discount_amount,v_quote.shipping_amount,v_quote.customer_notes,v_quote.admin_notes) returning id into v_order_id;
  for v_item in
    select vqi.*, coalesce(qi.product_name_snapshot, p.name) as product_name,
      coalesce(qi.sku_snapshot, pv.sku) as sku, coalesce(qi.color_snapshot, pv.color_name) as color_name,
      coalesce(qi.size_snapshot, pv.size_code) as size_code, pv.fulfillment_mode, d.design_data, d.preview_path
    from public.v_quote_item_pricing vqi join public.quote_items qi on qi.id = vqi.id
    join public.product_variants pv on pv.id=vqi.product_variant_id
    join public.products p on p.id=pv.product_id left join public.designs d on d.id=vqi.design_id
    where vqi.quote_id=p_quote_id order by vqi.id
  loop
    v_mode:=v_item.fulfillment_mode;
    insert into public.order_items(order_id,product_variant_id,design_id,product_name_snapshot,sku_snapshot,color_snapshot,size_snapshot,design_data_snapshot,preview_path_snapshot,quantity,unit_price,customization_total)
    values(v_order_id,v_item.product_variant_id,v_item.design_id,v_item.product_name,v_item.sku,v_item.color_name,v_item.size_code,v_item.design_data,v_item.preview_path,v_item.quantity,v_item.unit_price,v_item.customization_total) returning id into v_order_item_id;
    if v_mode='made_to_order' then perform private.reserve_order_item_materials(v_order_id,v_order_item_id,v_item.product_variant_id,v_item.quantity); end if;
    for v_service in
      select qis.service_id,cs.name,coalesce(qis.pricing_mode_snapshot,cs.pricing_mode) pricing_mode,qis.units,
        coalesce(qis.unit_price_override,qis.unit_price_snapshot,cs.unit_price) unit_price,
        case coalesce(qis.pricing_mode_snapshot,cs.pricing_mode)
          when 'flat' then coalesce(qis.unit_price_override,qis.unit_price_snapshot,cs.unit_price)
          when 'per_item' then coalesce(qis.unit_price_override,qis.unit_price_snapshot,cs.unit_price)*v_item.quantity
          when 'per_unit' then coalesce(qis.unit_price_override,qis.unit_price_snapshot,cs.unit_price)*qis.units end amount
      from public.quote_item_services qis join public.customization_services cs on cs.id=qis.service_id where qis.quote_item_id=v_item.id
    loop
      insert into public.order_item_services(order_item_id,service_id,service_name_snapshot,pricing_mode_snapshot,units,unit_price,amount)
      values(v_order_item_id,v_service.service_id,v_service.name,v_service.pricing_mode,v_service.units,v_service.unit_price,v_service.amount);
    end loop;
    if v_mode='stock' then
      update public.inventory set quantity_available=quantity_available-v_item.quantity,updated_at=now() where product_variant_id=v_item.product_variant_id;
      insert into public.inventory_movements(product_variant_id,movement_type,quantity_delta,reason,order_id,created_by)
      values(v_item.product_variant_id,'sale',-v_item.quantity,'Salida de prenda terminada por pedido',v_order_id,(select auth.uid()));
    end if;
  end loop;
  return v_order_id;
end; $$;

create or replace function public.customer_activity(p_limit integer default 20, p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_quotes jsonb; v_orders jsonb;
begin
  if not (select private.is_customer()) then
    raise exception 'Se requiere una cuenta de cliente activa' using errcode = '42501';
  end if;
  if p_limit is null or p_limit not between 1 and 50 or p_offset is null or p_offset < 0 then
    raise exception 'Paginación inválida' using errcode = '22023';
  end if;
  select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at desc,r.id desc),'[]'::jsonb) into v_quotes from (
    select q.id,q.quote_number,q.status,q.valid_until,q.created_at,q.customer_notes,q.delivery_method,
      case when q.status = 'sent' and q.valid_until < (now() at time zone 'America/La_Paz')::date
        then 'expired' else q.status::text end as effective_status,
      linked.order_number, linked.id as order_id,
      case when q.sent_at is not null then t.total end as total,
      case when q.sent_at is not null then t.subtotal end as subtotal,
      case when q.sent_at is not null then t.discount_amount end as discount_amount,
      case when q.sent_at is not null then t.shipping_amount end as shipping_amount,
      (select jsonb_agg(jsonb_build_object('name', coalesce(i.product_name_snapshot, p.name),
        'color', coalesce(i.color_snapshot, v.color_name), 'size', coalesce(i.size_snapshot, v.size_code),
        'quantity', i.quantity, 'customization', d.design_data) order by i.id)
       from public.quote_items i join public.product_variants v on v.id = i.product_variant_id
       join public.products p on p.id = v.product_id left join public.designs d on d.id = i.design_id where i.quote_id = q.id) as items,
      (select jsonb_agg(jsonb_build_object('status',h.to_status,'created_at',h.created_at) order by h.created_at,h.id)
       from public.quote_status_history h where h.quote_id = q.id) as history
    from public.quotes q left join public.v_quote_totals t on t.id = q.id
    left join public.orders linked on linked.quote_id = q.id
    where q.customer_id = auth.uid() and q.status <> 'draft'
    order by q.created_at desc,q.id desc limit p_limit offset p_offset
  ) r;
  select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at desc,r.id desc),'[]'::jsonb) into v_orders from (
    select o.id,o.order_number,o.quote_id,o.status,o.total,o.subtotal,o.discount_amount,o.shipping_amount,
      o.created_at,o.delivery_method,o.shipping_recipient_name,o.shipping_phone,o.shipping_address,
      o.shipping_neighborhood,o.shipping_city,o.shipping_department,o.shipping_reference,o.customer_notes,
      (select jsonb_agg(jsonb_build_object('name',i.product_name_snapshot,'color',i.color_snapshot,
        'size',i.size_snapshot,'quantity',i.quantity,'customization',i.design_data_snapshot) order by i.id)
       from public.order_items i where i.order_id = o.id) as items,
      (select jsonb_agg(jsonb_build_object('status',h.to_status,'created_at',h.created_at) order by h.created_at,h.id)
       from public.order_status_history h where h.order_id = o.id) as history
    from public.orders o where o.customer_id = auth.uid()
    order by o.created_at desc,o.id desc limit p_limit offset p_offset
  ) r;
  return jsonb_build_object('quotes',v_quotes,'orders',v_orders,
    'has_more',exists(select 1 from public.quotes where customer_id = auth.uid() and status <> 'draft' offset p_offset+p_limit)
      or exists(select 1 from public.orders where customer_id = auth.uid() offset p_offset+p_limit));
end;
$$;

-- Preserve the identity of stock backing an outstanding offer. Renaming the
-- garment or editing pricing remains possible without affecting the snapshot.
create function private.keep_offered_variant_identity()
returns trigger
language plpgsql security definer set search_path = '' as $guard$
begin
  if (new.product_id, new.sku, new.color_name, new.size_code)
       is distinct from (old.product_id, old.sku, old.color_name, old.size_code)
    and exists (
      select 1 from public.quote_items qi join public.quotes q on q.id = qi.quote_id
      where qi.product_variant_id = old.id and (
        (q.status = 'sent' and (q.valid_until is null or q.valid_until >= (now() at time zone 'America/La_Paz')::date))
        or (q.status = 'approved' and not exists (select 1 from public.orders o where o.quote_id = q.id))
      )
    ) then
    raise exception 'Esta variante tiene una oferta pendiente. Crea otra variante para cambiar el SKU, la talla o el color.'
      using errcode = '22023';
  end if;
  return new;
end;
$guard$;
revoke all on function private.keep_offered_variant_identity() from public, anon, authenticated;
create trigger keep_offered_variant_identity
before update of product_id, sku, color_name, size_code on public.product_variants
for each row execute function private.keep_offered_variant_identity();

notify pgrst, 'reload schema';
commit;
