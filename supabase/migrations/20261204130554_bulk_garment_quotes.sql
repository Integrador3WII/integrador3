-- Each entry captures one garment/color and the requested units per size.
create table public.quote_batches (
  quote_id uuid not null references public.quotes(id) on delete cascade,
  position integer not null,
  product_id uuid not null references public.products(id),
  product_name text not null,
  sizes jsonb not null,
  color text,
  design jsonb,
  primary key (quote_id,position)
);
create index quote_batches_product_idx on public.quote_batches(product_id);
alter table public.quote_batches enable row level security;
revoke all on public.quote_batches from public,anon,authenticated;
grant select on public.quote_batches to authenticated;
create policy quote_batches_read on public.quote_batches for select to authenticated using (
  (select private.is_admin()) or ((select private.is_customer()) and exists
  (select 1 from public.quotes q where q.id=quote_id and q.customer_id=(select auth.uid()))));

create function private.request_bulk_quote(p_request_id uuid,p_lines jsonb,p_notes text,p_delivery_method text,p_delivery_address_id uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  actor uuid := auth.uid(); q public.quotes%rowtype; p public.products%rowtype;
  entry record; normalized jsonb; saved jsonb; design_data jsonb;
  notes text := nullif(btrim(p_notes),'');
begin
  if not private.is_customer() then raise exception 'Se requiere una cuenta de cliente activa' using errcode='42501'; end if;
  if p_request_id is null or jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) not between 1 and 30
    or octet_length(p_lines::text)>1800000 or length(notes)>500 or p_delivery_method is null or p_delivery_method not in ('pickup','delivery') then
    raise exception 'Revisa las prendas, las notas y la entrega' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_request_id::text,0));
  select * into q from public.quotes where id=p_request_id;
  if found then
    if q.customer_id is distinct from actor then raise exception 'Identificador no disponible' using errcode='42501'; end if;
    select jsonb_agg(jsonb_build_object('product_id',product_id,'sizes',sizes,'color',color,'design',design) order by position)
      into saved from public.quote_batches where quote_id=p_request_id;
    if saved is distinct from p_lines or (q.customer_notes,q.delivery_method::text,q.delivery_address_id) is distinct from
      (notes,p_delivery_method,p_delivery_address_id) then raise exception 'La solicitud ya contiene otra selección' using errcode='22023'; end if;
    return p_request_id;
  end if;
  if (p_delivery_method='pickup' and p_delivery_address_id is not null) or
    (p_delivery_method='delivery' and not exists(select 1 from public.customer_addresses where id=p_delivery_address_id and customer_id=actor)) then
    raise exception 'Completa la dirección de entrega en tu perfil' using errcode='22023'; end if;
  insert into public.quotes(id,customer_id,customer_notes,delivery_method,delivery_address_id,status,submitted_at)
    values(p_request_id,actor,notes,p_delivery_method::public.delivery_method,p_delivery_address_id,'submitted',now());
  for entry in select value as line, ordinality as pos from jsonb_array_elements(p_lines) with ordinality loop
    select pr.* into p from public.products pr join public.categories c on c.id=pr.category_id
      where pr.id=(entry.line->>'product_id')::uuid and pr.status='active' and c.is_active for share of pr,c;
    if not found then raise exception 'Una prenda ya no está publicada' using errcode='22023'; end if;
    normalized := entry.line->'sizes';
    if jsonb_typeof(normalized) is distinct from 'object' or normalized='{}'::jsonb then
      raise exception 'Incluye al menos una cantidad' using errcode='22023'; end if;
    if (normalized ? 'TALLER' and (normalized - 'TALLER') <> '{}'::jsonb) or exists(
      select 1 from jsonb_each(normalized) where key not in ('XXXS','XXS','XS','S','M','L','XL','XXL','XXXL','UNICA','TALLER')
      or jsonb_typeof(value)<>'number' or value::text !~ '^[1-9][0-9]{0,5}$' or (value::text)::numeric>100000) then
      raise exception 'Revisa las tallas y cantidades de cada prenda' using errcode='22023'; end if;
    if entry.line->>'color' is not null and length(btrim(entry.line->>'color')) not between 1 and 50 then
      raise exception 'Color inválido' using errcode='22023'; end if;
    design_data := private.customer_color_design(entry.line->'design');
    if design_data is not null and (not p.allows_customization or p.image_path is distinct from design_data->>'image_path'
      or lower(entry.line->>'color') is distinct from design_data->>'color') then
      raise exception 'Actualiza la foto o el color de la prenda' using errcode='22023'; end if;
    insert into public.quote_batches values(p_request_id,entry.pos,p.id,p.name,normalized,entry.line->>'color',design_data);
  end loop;
  if exists(select 1 from public.quote_batches b join public.products pr on pr.id=b.product_id
    cross join lateral jsonb_each_text(b.sizes) s where b.quote_id=p_request_id
    group by pr.id having sum(s.value::integer) not between pr.min_order_quantity and least(coalesce(pr.max_order_quantity,100000),100000)) then
    raise exception 'Revisa el mínimo y máximo total de unidades por prenda' using errcode='22023'; end if;
  return p_request_id;
end $$;

create function private.send_bulk_offer(p_quote_id uuid,p_offers jsonb,p_discount numeric,p_shipping numeric,p_valid_until date)
returns void language plpgsql security definer set search_path='' as $$
declare q public.quotes%rowtype; line record; offer record; variant uuid; item uuid; design_id uuid; prices jsonb := '[]';
begin
  if not private.is_admin() then raise exception 'Se requiere un administrador activo' using errcode='42501'; end if;
  select * into q from public.quotes where id=p_quote_id for update;
  if not found or q.status not in ('submitted','under_review') or exists(select 1 from public.quote_items where quote_id=p_quote_id) then
    raise exception 'Esta solicitud ya no se puede valorar' using errcode='22023'; end if;
  if jsonb_typeof(p_offers) is distinct from 'array' or jsonb_array_length(p_offers) not between 1 and 300 then
    raise exception 'Incluye todas las tallas en la oferta' using errcode='22023'; end if;
  for line in select b.*,s.key as requested,s.value::integer as qty from public.quote_batches b
    cross join lateral jsonb_each_text(b.sizes) s where b.quote_id=p_quote_id order by b.product_id,b.position,s.key loop
    select x.* into offer from jsonb_to_recordset(p_offers) x(position integer,requested text,size text,color text,price numeric)
      where x.position=line.position and x.requested=line.requested;
    if not found or offer.size is null or offer.size not in ('XXXS','XXS','XS','S','M','L','XL','XXL','XXXL','UNICA')
      or offer.color is null or length(btrim(offer.color)) not between 2 and 50 or offer.price is null or
      offer.price not between 0 and 99999999.99 or offer.price<>round(offer.price,2) then
      raise exception 'Completa talla, color y precio por cada línea' using errcode='22023'; end if;
    perform 1 from public.products where id=line.product_id for update;
    select v.id into variant from public.product_variants v where v.product_id=line.product_id and v.size_code=offer.size
      and lower(btrim(v.color_name))=lower(btrim(offer.color)) and (v.status='active' or (v.status='inactive' and v.fulfillment_mode='made_to_order' and v.sku like 'COT-%'))
      order by (v.status='active') desc,v.id limit 1 for share;
    if not found then
      if exists(select 1 from public.product_variants v where v.product_id=line.product_id and v.size_code=offer.size and lower(btrim(v.color_name))=lower(btrim(offer.color))) then
        raise exception 'La configuración elegida está desactivada. Revisa su disponibilidad' using errcode='22023'; end if;
      insert into public.product_variants(product_id,sku,color_name,size_code,base_price,status,fulfillment_mode)
        values(line.product_id,'COT-'||replace(gen_random_uuid()::text,'-',''),btrim(offer.color),offer.size,offer.price,'inactive','made_to_order') returning id into variant;
    end if;
    design_id := null;
    if line.design is not null then
      insert into public.designs(customer_id,name,design_data) values(q.customer_id,left(line.product_name,120),line.design) returning id into design_id;
    end if;
    insert into public.quote_items(quote_id,product_variant_id,quantity,unit_price_snapshot,design_id)
      values(p_quote_id,variant,line.qty,offer.price,design_id) returning id into item;
    prices := prices || jsonb_build_object('id',item,'unit_price',offer.price);
  end loop;
  if jsonb_array_length(prices)<>jsonb_array_length(p_offers) then raise exception 'La oferta contiene líneas inesperadas' using errcode='22023'; end if;
  perform public.admin_send_quote(p_quote_id,prices,p_discount,p_shipping,p_valid_until);
end $$;

create function public.customer_request_bulk_quote(p_request_id uuid,p_lines jsonb,p_notes text,p_delivery_method text,p_delivery_address_id uuid)
returns uuid language sql security invoker set search_path='' as $$ select private.request_bulk_quote($1,$2,$3,$4,$5) $$;
create function public.admin_send_bulk_offer(p_quote_id uuid,p_offers jsonb,p_discount numeric,p_shipping numeric,p_valid_until date)
returns void language sql security invoker set search_path='' as $$ select private.send_bulk_offer($1,$2,$3,$4,$5) $$;
revoke all on function private.request_bulk_quote(uuid,jsonb,text,text,uuid),private.send_bulk_offer(uuid,jsonb,numeric,numeric,date),
  public.customer_request_bulk_quote(uuid,jsonb,text,text,uuid),public.admin_send_bulk_offer(uuid,jsonb,numeric,numeric,date) from public,anon,authenticated;
grant execute on function private.request_bulk_quote(uuid,jsonb,text,text,uuid),private.send_bulk_offer(uuid,jsonb,numeric,numeric,date),
  public.customer_request_bulk_quote(uuid,jsonb,text,text,uuid),public.admin_send_bulk_offer(uuid,jsonb,numeric,numeric,date) to authenticated;
notify pgrst,'reload schema';
