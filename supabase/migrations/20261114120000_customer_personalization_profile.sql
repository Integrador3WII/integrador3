begin;

-- Public catalog reads the same published products/variants managed by administrators.
-- Draft, inactive and archived products remain private.

create or replace function public.customer_profile()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_profile jsonb;
begin
  if not (select private.is_customer()) then
    raise exception 'Se requiere una cuenta de cliente activa' using errcode = '42501';
  end if;
  select jsonb_build_object('full_name', p.full_name, 'phone', p.phone,
    'address', (select to_jsonb(a) - 'customer_id' from public.customer_addresses a
      where a.customer_id = auth.uid() and a.is_default order by a.created_at desc, a.id limit 1))
  into v_profile from public.profiles p where p.id = auth.uid();
  return v_profile;
end;
$$;

create or replace function public.customer_save_profile(p_full_name text, p_phone text, p_address jsonb default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_address public.customer_addresses%rowtype;
begin
  if not (select private.is_customer()) then
    raise exception 'Se requiere una cuenta de cliente activa' using errcode = '42501';
  end if;
  if char_length(trim(coalesce(p_full_name, ''))) not between 2 and 120
    or char_length(coalesce(p_phone, '')) > 30 then
    raise exception 'Revisa el nombre y el teléfono' using errcode = '22023';
  end if;
  -- Serializes profile/address changes for this customer only; never accepts role or owner IDs.
  perform 1 from public.profiles where id = auth.uid() for update;
  update public.profiles set full_name = trim(p_full_name), phone = nullif(trim(p_phone), '') where id = auth.uid();
  if p_address is not null and p_address <> 'null'::jsonb then
    if jsonb_typeof(p_address) <> 'object' or octet_length(p_address::text) > 4000 then
      raise exception 'Dirección inválida' using errcode = '22023';
    end if;
    if char_length(trim(coalesce(p_address->>'recipient_name', ''))) not between 2 and 120
      or char_length(trim(coalesce(p_address->>'phone', ''))) not between 5 and 30
      or char_length(trim(coalesce(p_address->>'address_line', ''))) not between 5 and 250
      or char_length(trim(coalesce(p_address->>'city', ''))) not between 2 and 100
      or char_length(coalesce(p_address->>'reference', '')) > 300 then
      raise exception 'Completa destinatario, teléfono, dirección y ciudad' using errcode = '22023';
    end if;
    select * into v_address from public.customer_addresses where customer_id = auth.uid() and is_default
      order by created_at desc, id limit 1;
    if v_address.id is null or (v_address.recipient_name, v_address.phone, v_address.address_line, v_address.city, coalesce(v_address.reference,''))
      is distinct from (trim(p_address->>'recipient_name'), trim(p_address->>'phone'), trim(p_address->>'address_line'), trim(p_address->>'city'), trim(coalesce(p_address->>'reference',''))) then
      update public.customer_addresses set is_default = false where customer_id = auth.uid() and is_default;
      -- Preserve addresses already used by submitted quotes.
      insert into public.customer_addresses(customer_id,label,recipient_name,phone,address_line,city,reference,is_default)
      values(auth.uid(),'Principal',trim(p_address->>'recipient_name'),trim(p_address->>'phone'),
        trim(p_address->>'address_line'),trim(p_address->>'city'),nullif(trim(p_address->>'reference'),''),true);
    end if;
  end if;
  return public.customer_profile();
end;
$$;

create or replace function private.customer_color_design(p_design jsonb)
returns jsonb language plpgsql immutable set search_path = '' as $$
declare v_width integer; v_height integer; v_mask bytea;
begin
  if p_design is null or p_design = 'null'::jsonb then return null; end if;
  if jsonb_typeof(p_design) <> 'object' or octet_length(p_design::text) > 60000
    or coalesce(p_design->>'color', '') !~ '^#[0-9a-fA-F]{6}$'
    or coalesce(p_design->>'renderer', '') <> '1'
    or char_length(coalesce(p_design->>'image_path', '')) not between 1 and 500
    or coalesce(p_design->>'width','') !~ '^[0-9]{1,3}$'
    or coalesce(p_design->>'height','') !~ '^[0-9]{1,3}$'
    or coalesce(p_design->>'mask','') !~ '^[A-Za-z0-9+/]+={0,2}$' then
    raise exception 'La personalización no es válida' using errcode = '22023';
  end if;
  v_width := (p_design->>'width')::integer; v_height := (p_design->>'height')::integer;
  if v_width not between 1 and 512 or v_height not between 1 and 512 then
    raise exception 'Tamaño de personalización inválido' using errcode = '22023';
  end if;
  begin v_mask := decode(p_design->>'mask','base64');
  exception when others then raise exception 'Máscara inválida' using errcode = '22023'; end;
  if octet_length(v_mask) <> (v_width * v_height + 7) / 8 then
    raise exception 'Máscara incompleta' using errcode = '22023';
  end if;
  return jsonb_build_object('color',lower(p_design->>'color'),'renderer',1,
    'image_path',p_design->>'image_path','width',v_width,'height',v_height,'mask',p_design->>'mask');
end;
$$;

-- A submitted design is immutable, so the admin and customer always see the same choice.
create or replace function private.freeze_submitted_customer_design()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists(select 1 from public.quote_items i join public.quotes q on q.id = i.quote_id
    where i.design_id = old.id and q.status <> 'draft')
    or exists(select 1 from public.order_items i where i.design_id = old.id) then
    raise exception 'El diseño ya pertenece a una solicitud enviada' using errcode = '22023';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
create trigger customer_design_freeze before update of design_data, preview_path, customer_id or delete
on public.designs for each row execute function private.freeze_submitted_customer_design();

drop function public.customer_request_quote(uuid,jsonb,text);
create function public.customer_request_quote(
  p_request_id uuid, p_lines jsonb, p_notes text default null,
  p_delivery_method text default 'pickup', p_delivery_address_id uuid default null
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_customer uuid := auth.uid(); v_notes text := nullif(trim(p_notes), '');
  v_id uuid; v_quote public.quotes%rowtype; v_requested jsonb; v_saved jsonb;
  v_line record; v_design uuid; v_custom jsonb;
begin
  if not (select private.is_customer()) then
    raise exception 'Se requiere una cuenta de cliente activa' using errcode = '42501';
  end if;
  if p_request_id is null or jsonb_typeof(p_lines) is distinct from 'array'
    or coalesce(char_length(v_notes),0) > 500 or octet_length(p_lines::text) > 1900000
    or p_delivery_method is null or p_delivery_method not in ('pickup','delivery') then
    raise exception 'Revisa los datos de la solicitud' using errcode = '22023';
  end if;
  if jsonb_array_length(p_lines) not between 1 and 30 then
    raise exception 'Agrega entre 1 y 30 variantes' using errcode = '22023';
  end if;
  if exists(select 1 from jsonb_to_recordset(p_lines) as x(variant_id uuid, quantity numeric)
    group by variant_id having variant_id is null or count(*) > 1
      or bool_or(quantity is null or quantity not between 1 and 100000 or quantity <> trunc(quantity))) then
    raise exception 'Las variantes deben ser únicas y tener cantidades válidas' using errcode = '22023';
  end if;
  if (p_delivery_method = 'pickup' and p_delivery_address_id is not null)
    or (p_delivery_method = 'delivery' and not exists(select 1 from public.customer_addresses
      where id = p_delivery_address_id and customer_id = v_customer)) then
    raise exception 'Selecciona una dirección de tu perfil' using errcode = '22023';
  end if;
  select jsonb_object_agg(variant_id,jsonb_build_object('quantity',quantity,
    'customization',private.customer_color_design(customization))) into v_requested
    from jsonb_to_recordset(p_lines) as x(variant_id uuid,quantity integer,customization jsonb);

  insert into public.quotes(id,customer_id,customer_notes,delivery_method,delivery_address_id)
  values(p_request_id,v_customer,v_notes,p_delivery_method::public.delivery_method,p_delivery_address_id)
  on conflict(id) do nothing returning id into v_id;
  if v_id is null then
    select * into v_quote from public.quotes where id = p_request_id;
    if v_quote.customer_id is distinct from v_customer then
      raise exception 'Identificador de solicitud no disponible' using errcode = '42501';
    end if;
    select jsonb_object_agg(i.product_variant_id,jsonb_build_object('quantity',i.quantity,'customization',d.design_data))
    into v_saved from public.quote_items i left join public.designs d on d.id = i.design_id where i.quote_id = p_request_id;
    if v_saved is distinct from v_requested or v_quote.customer_notes is distinct from v_notes
      or v_quote.delivery_method::text is distinct from p_delivery_method
      or v_quote.delivery_address_id is distinct from p_delivery_address_id then
      raise exception 'El identificador ya se usó con otra solicitud' using errcode = '22023';
    end if;
    return p_request_id;
  end if;
  if exists(select 1 from jsonb_to_recordset(p_lines) as x(variant_id uuid,quantity integer)
    left join public.customer_catalog() c on c.variant_id = x.variant_id where c.variant_id is null) then
    raise exception 'Alguna variante ya no está disponible' using errcode = '22023';
  end if;
  if exists(select 1 from jsonb_to_recordset(p_lines) as x(variant_id uuid,quantity integer)
    join public.product_variants v on v.id = x.variant_id join public.products p on p.id = v.product_id
    group by p.id,p.min_order_quantity,p.max_order_quantity having sum(x.quantity) < p.min_order_quantity
      or (p.max_order_quantity is not null and sum(x.quantity) > p.max_order_quantity)) then
    raise exception 'La cantidad de un producto está fuera del rango del catálogo' using errcode = '22023';
  end if;
  for v_line in select x.*,p.name,p.image_path,p.allows_customization
    from jsonb_to_recordset(p_lines) as x(variant_id uuid,quantity integer,customization jsonb)
    join public.product_variants v on v.id = x.variant_id join public.products p on p.id = v.product_id
  loop
    v_design := null; v_custom := private.customer_color_design(v_line.customization);
    if v_custom is not null then
      if not v_line.allows_customization or v_line.image_path is distinct from v_custom->>'image_path' then
        raise exception 'La prenda no permite esta personalización; actualiza el catálogo' using errcode = '22023';
      end if;
      insert into public.designs(customer_id,name,design_data)
      values(v_customer,left(v_line.name,120),v_custom) returning id into v_design;
    end if;
    insert into public.quote_items(quote_id,product_variant_id,quantity,design_id,line_notes)
    values(v_id,v_line.variant_id,v_line.quantity,v_design,
      case when v_custom is not null then 'Color solicitado: ' || (v_custom->>'color') end);
  end loop;
  perform public.submit_quote(v_id);
  return v_id;
end;
$$;

drop function public.customer_activity();
create function public.customer_activity(p_limit integer default 20, p_offset integer default 0)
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
      case when q.sent_at is not null then t.total end as total,
      (select jsonb_agg(jsonb_build_object('name',p.name,'color',v.color_name,'size',v.size_code,
        'quantity',i.quantity,'customization',d.design_data) order by i.id)
       from public.quote_items i join public.product_variants v on v.id = i.product_variant_id
       join public.products p on p.id = v.product_id left join public.designs d on d.id = i.design_id where i.quote_id = q.id) as items,
      (select jsonb_agg(jsonb_build_object('status',h.to_status,'created_at',h.created_at) order by h.created_at,h.id)
       from public.quote_status_history h where h.quote_id = q.id) as history
    from public.quotes q left join public.v_quote_totals t on t.id = q.id
    where q.customer_id = auth.uid() and q.status <> 'draft'
    order by q.created_at desc,q.id desc limit p_limit offset p_offset
  ) r;
  select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at desc,r.id desc),'[]'::jsonb) into v_orders from (
    select o.id,o.order_number,o.quote_id,o.status,o.total,o.subtotal,o.discount_amount,o.shipping_amount,
      o.created_at,o.delivery_method,o.shipping_recipient_name,o.shipping_address,o.shipping_city,o.customer_notes,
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

revoke all on function private.customer_color_design(jsonb), private.freeze_submitted_customer_design() from public,anon,authenticated;
revoke all on function public.customer_profile(),public.customer_save_profile(text,text,jsonb),
  public.customer_request_quote(uuid,jsonb,text,text,uuid),public.customer_activity(integer,integer) from public,anon,authenticated;
grant execute on function public.customer_profile(),public.customer_save_profile(text,text,jsonb),
  public.customer_request_quote(uuid,jsonb,text,text,uuid),public.customer_activity(integer,integer) to authenticated;
notify pgrst, 'reload schema';
commit;
