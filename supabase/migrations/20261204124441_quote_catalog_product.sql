-- A request for a published product may reach the workshop before it has a SKU.
create table public.quote_product_requests (
  quote_id uuid primary key references public.quotes(id) on delete cascade,
  product_id uuid not null references public.products(id),
  product_name text not null,
  quantity integer not null check (quantity between 1 and 100000),
  requested_size text check (char_length(requested_size) <= 60),
  requested_color text check (char_length(requested_color) <= 60)
);
alter table public.quote_product_requests enable row level security;
revoke all on public.quote_product_requests from public, anon, authenticated;
grant select on public.quote_product_requests to authenticated;
create policy quote_product_requests_read on public.quote_product_requests for select to authenticated
  using ((select private.is_admin()) or (
    (select private.is_customer()) and exists (
      select 1 from public.quotes q where q.id = quote_product_requests.quote_id and q.customer_id = (select auth.uid())
    )
  ));

create function private.request_catalog_product(
  p_request_id uuid, p_product_id uuid, p_quantity integer, p_size text, p_color text, p_notes text,
  p_delivery_method text, p_delivery_address_id uuid
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := (select auth.uid());
  v_quote public.quotes%rowtype;
  v_request public.quote_product_requests%rowtype;
  v_product public.products%rowtype;
  v_size text := nullif(btrim(p_size), '');
  v_color text := nullif(btrim(p_color), '');
  v_notes text := nullif(btrim(p_notes), '');
begin
  if not (select private.is_customer()) then
    raise exception 'Se requiere una cuenta de cliente activa' using errcode = '42501';
  end if;
  if p_request_id is null or p_product_id is null or p_quantity is null or p_quantity not between 1 and 100000
    or coalesce(char_length(v_size), 0) > 60 or coalesce(char_length(v_color), 0) > 60
    or coalesce(char_length(v_notes), 0) > 500 or p_delivery_method is null
    or p_delivery_method not in ('pickup', 'delivery') then
    raise exception 'Revisa la cantidad, las preferencias y el método de entrega' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_request_id::text, 0));
  select * into v_quote from public.quotes where id = p_request_id;
  if found then
    if v_quote.customer_id is distinct from v_actor then
      raise exception 'Identificador de solicitud no disponible' using errcode = '42501';
    end if;
    select * into v_request from public.quote_product_requests where quote_id = p_request_id;
    if (v_request.product_id, v_request.quantity, v_request.requested_size, v_request.requested_color,
      v_quote.customer_notes, v_quote.delivery_method::text, v_quote.delivery_address_id)
      is distinct from (p_product_id, p_quantity, v_size, v_color, v_notes, p_delivery_method, p_delivery_address_id) then
      raise exception 'El identificador ya se usó con otra solicitud' using errcode = '22023';
    end if;
    return p_request_id;
  end if;

  select p.* into v_product from public.products p join public.categories c on c.id = p.category_id
  where p.id = p_product_id and p.status = 'active' and c.is_active for share of p, c;
  if not found then raise exception 'Esta prenda ya no está publicada' using errcode = '22023'; end if;
  if p_quantity < v_product.min_order_quantity or p_quantity > v_product.max_order_quantity then
    raise exception 'La cantidad está fuera del rango de esta prenda' using errcode = '22023';
  end if;
  if (p_delivery_method = 'pickup' and p_delivery_address_id is not null)
    or (p_delivery_method = 'delivery' and not exists (select 1 from public.customer_addresses
      where id = p_delivery_address_id and customer_id = v_actor)) then
    raise exception 'Selecciona una dirección de tu perfil' using errcode = '22023';
  end if;

  insert into public.quotes(id, customer_id, customer_notes, delivery_method, delivery_address_id, status, submitted_at)
  values (p_request_id, v_actor, v_notes, p_delivery_method::public.delivery_method, p_delivery_address_id, 'submitted', now());
  insert into public.quote_product_requests(quote_id, product_id, product_name, quantity, requested_size, requested_color)
  values (p_request_id, p_product_id, v_product.name, p_quantity, v_size, v_color);
  return p_request_id;
end;
$$;

create function private.send_catalog_product_quote(
  p_quote_id uuid, p_size text, p_color text, p_unit_price numeric, p_discount numeric,
  p_shipping numeric, p_valid_until date
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_status public.quote_status;
  v_request public.quote_product_requests%rowtype;
  v_variant uuid;
  v_item uuid;
  v_size text := upper(btrim(p_size));
  v_color text := btrim(p_color);
begin
  if not (select private.is_admin()) then
    raise exception 'Se requiere un administrador activo' using errcode = '42501';
  end if;
  if v_size is null or v_size not in ('XXXS','XXS','XS','S','M','L','XL','XXL','XXXL','UNICA')
    or v_color is null or char_length(v_color) not between 2 and 50
    or p_unit_price is null or p_unit_price::text in ('NaN','Infinity','-Infinity')
    or p_unit_price not between 0 and 99999999.99 or p_unit_price <> round(p_unit_price, 2) then
    raise exception 'Confirma la talla, el color y el precio unitario de la oferta' using errcode = '22023';
  end if;
  select status into v_status from public.quotes where id = p_quote_id for update;
  select * into v_request from public.quote_product_requests where quote_id = p_quote_id;
  if not found or v_status not in ('submitted', 'under_review') then
    raise exception 'Esta solicitud ya no se puede valorar' using errcode = '22023';
  end if;
  if exists(select 1 from public.quote_items where quote_id = p_quote_id) then
    raise exception 'Actualiza la cotización antes de enviar la oferta' using errcode = '22023';
  end if;

  -- Keep the existing stock/material and order contracts. The specific
  -- made-to-order configuration becomes public only if staff publishes it later.
  perform 1 from public.products where id = v_request.product_id for update;
  select id into v_variant from public.product_variants
  where product_id = v_request.product_id and size_code = v_size
    and lower(btrim(color_name)) = lower(v_color)
    and (status = 'active' or (status = 'inactive' and fulfillment_mode = 'made_to_order' and sku like 'COT-%'))
  order by (status = 'active') desc, id limit 1 for share;
  if not found then
    if exists (select 1 from public.product_variants where product_id = v_request.product_id
      and size_code = v_size and lower(btrim(color_name)) = lower(v_color)) then
      raise exception 'La configuración elegida está desactivada. Revisa su disponibilidad en Productos' using errcode = '22023';
    end if;
    insert into public.product_variants(product_id, sku, color_name, size_code, base_price, status, fulfillment_mode)
    values (v_request.product_id, 'COT-' || replace(p_quote_id::text, '-', ''), v_color, v_size, p_unit_price, 'inactive', 'made_to_order')
    returning id into v_variant;
  end if;
  insert into public.quote_items(quote_id, product_variant_id, quantity, unit_price_snapshot)
  values (p_quote_id, v_variant, v_request.quantity, p_unit_price) returning id into v_item;
  perform public.admin_send_quote(p_quote_id, jsonb_build_array(jsonb_build_object('id', v_item, 'unit_price', p_unit_price)),
    p_discount, p_shipping, p_valid_until);
end;
$$;

create function public.customer_request_product_quote(
  p_request_id uuid, p_product_id uuid, p_quantity integer, p_size text, p_color text, p_notes text,
  p_delivery_method text, p_delivery_address_id uuid
)
returns uuid language sql security invoker set search_path = '' as $$
  select private.request_catalog_product(p_request_id, p_product_id, p_quantity, p_size, p_color, p_notes,
    p_delivery_method, p_delivery_address_id);
$$;
create function public.admin_send_product_quote(
  p_quote_id uuid, p_size text, p_color text, p_unit_price numeric, p_discount numeric,
  p_shipping numeric, p_valid_until date
)
returns void language sql security invoker set search_path = '' as $$
  select private.send_catalog_product_quote(p_quote_id, p_size, p_color, p_unit_price, p_discount,
    p_shipping, p_valid_until);
$$;
revoke all on function private.request_catalog_product(uuid,uuid,integer,text,text,text,text,uuid),
  private.send_catalog_product_quote(uuid,text,text,numeric,numeric,numeric,date), public.customer_request_product_quote(uuid,uuid,integer,text,text,text,text,uuid),
  public.admin_send_product_quote(uuid,text,text,numeric,numeric,numeric,date) from public, anon, authenticated;
grant execute on function private.request_catalog_product(uuid,uuid,integer,text,text,text,text,uuid),
  private.send_catalog_product_quote(uuid,text,text,numeric,numeric,numeric,date), public.customer_request_product_quote(uuid,uuid,integer,text,text,text,text,uuid),
  public.admin_send_product_quote(uuid,text,text,numeric,numeric,numeric,date) to authenticated;
notify pgrst, 'reload schema';
