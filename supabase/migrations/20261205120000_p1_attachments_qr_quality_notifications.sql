begin;

-- ============================================================================
-- P1 · SCRUM-28: Private customer design attachments (PNG/JPEG <= 5 MB)
-- ============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('customer-designs', 'customer-designs', false, 5242880, array['image/png','image/jpeg']::text[])
on conflict (id) do update set
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists customer_designs_owner_insert on storage.objects;
create policy customer_designs_owner_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'customer-designs'
    and (select private.is_customer())
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists customer_designs_authorized_select on storage.objects;
create policy customer_designs_authorized_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'customer-designs'
    and (
      ((select private.is_customer()) and (storage.foldername(name))[1] = (select auth.uid())::text)
      or (select private.is_admin())
      or (
        (select private.is_staff())
        and (
          exists (
            select 1
            from public.order_items oi
            join public.orders o on o.id = oi.order_id
            where o.status in ('confirmed', 'in_production', 'quality_check', 'ready')
              and oi.design_data_snapshot->'attachment'->>'path' = name
          )
          or exists (
            select 1
            from public.quote_items qi
            join public.orders o on o.quote_id = qi.quote_id
            join public.designs d on d.id = qi.design_id
            where o.status in ('confirmed', 'in_production', 'quality_check', 'ready')
              and d.design_data->'attachment'->>'path' = name
          )
        )
      )
    )
  );

drop policy if exists customer_designs_owner_delete on storage.objects;
create policy customer_designs_owner_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'customer-designs'
    and (select private.is_customer())
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and not exists (
      select 1 from public.quote_batches qb
      join public.quotes q on q.id = qb.quote_id
      where q.status <> 'draft' and qb.design->'attachment'->>'path' = name
    )
    and not exists (
      select 1 from public.designs d
      where d.design_data->'attachment'->>'path' = name
    )
    and not exists (
      select 1 from public.order_items oi
      where oi.design_data_snapshot->'attachment'->>'path' = name
    )
  );

create or replace function private.customer_color_design(p_design jsonb)
returns jsonb language plpgsql stable set search_path = '' as $$
declare
  v_width integer;
  v_height integer;
  v_mask bytea;
  v_attachment jsonb;
  v_att_path text;
  v_att_mime text;
  v_att_size bigint;
  v_result jsonb := '{}'::jsonb;
  v_has_color boolean := false;
begin
  if p_design is null or p_design = 'null'::jsonb then return null; end if;
  if jsonb_typeof(p_design) <> 'object' or octet_length(p_design::text) > 65000 then
    raise exception 'La personalización no es válida' using errcode = '22023';
  end if;

  if p_design ? 'renderer' or p_design ? 'color' or p_design ? 'mask' then
    if coalesce(p_design->>'color', '') !~ '^#[0-9a-fA-F]{6}$'
      or coalesce(p_design->>'renderer', '') <> '1'
      or char_length(coalesce(p_design->>'image_path', '')) not between 1 and 500
      or coalesce(p_design->>'width','') !~ '^[0-9]{1,3}$'
      or coalesce(p_design->>'height','') !~ '^[0-9]{1,3}$'
      or coalesce(p_design->>'mask','') !~ '^[A-Za-z0-9+/]+={0,2}$' then
      raise exception 'La personalización no es válida' using errcode = '22023';
    end if;
    v_width := (p_design->>'width')::integer;
    v_height := (p_design->>'height')::integer;
    if v_width not between 1 and 512 or v_height not between 1 and 512 then
      raise exception 'Tamaño de personalización inválido' using errcode = '22023';
    end if;
    begin
      v_mask := decode(p_design->>'mask','base64');
    exception when others then
      raise exception 'Máscara inválida' using errcode = '22023';
    end;
    if octet_length(v_mask) <> (v_width * v_height + 7) / 8 then
      raise exception 'Máscara incompleta' using errcode = '22023';
    end if;
    v_result := jsonb_build_object(
      'color', lower(p_design->>'color'),
      'renderer', 1,
      'image_path', p_design->>'image_path',
      'width', v_width,
      'height', v_height,
      'mask', p_design->>'mask'
    );
    v_has_color := true;
  end if;

  if p_design ? 'attachment' and p_design->'attachment' is not null and p_design->'attachment' <> 'null'::jsonb then
    v_attachment := p_design->'attachment';
    if jsonb_typeof(v_attachment) <> 'object' then
      raise exception 'El adjunto de diseño no es válido' using errcode = '22023';
    end if;
    v_att_path := coalesce(v_attachment->>'path', '');
    v_att_mime := lower(coalesce(v_attachment->>'mime', ''));
    if v_att_path !~ ('^' || coalesce((select auth.uid())::text, '') || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|jpeg)$')
      or v_att_mime not in ('image/png', 'image/jpeg')
      or coalesce(v_attachment->>'size', '') !~ '^[0-9]{1,8}$' then
      raise exception 'El adjunto debe ser PNG o JPEG de hasta 5 MB' using errcode = '22023';
    end if;
    v_att_size := (v_attachment->>'size')::bigint;
    if v_att_size < 1 or v_att_size > 5242880 then
      raise exception 'El adjunto debe pesar como máximo 5 MB' using errcode = '22023';
    end if;
    if to_regclass('storage.objects') is not null then
      if not exists (
        select 1 from storage.objects o
        where o.bucket_id = 'customer-designs' and o.name = v_att_path
      ) then
        raise exception 'Sube nuevamente tu archivo de diseño antes de enviar' using errcode = '22023';
      end if;
    end if;
    v_result := v_result || jsonb_build_object(
      'attachment', jsonb_build_object('path', v_att_path, 'mime', v_att_mime, 'size', v_att_size)
    );
  elsif not v_has_color then
    raise exception 'La personalización no es válida' using errcode = '22023';
  end if;

  return v_result;
end;
$$;

create or replace function private.request_bulk_quote(
  p_request_id uuid, p_lines jsonb, p_notes text, p_delivery_method text, p_delivery_address_id uuid
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  notes text := nullif(btrim(p_notes), '');
  requested jsonb;
  saved jsonb;
  entry record;
  p public.products%rowtype;
  normalized jsonb;
  design_data jsonb;
begin
  if not (select private.is_customer()) then
    raise exception 'Se requiere una cuenta de cliente activa' using errcode = '42501';
  end if;
  if p_request_id is null or jsonb_typeof(p_lines) is distinct from 'array'
    or jsonb_array_length(p_lines) not between 1 and 30
    or coalesce(char_length(notes), 0) > 500 or octet_length(p_lines::text) > 1900000
    or p_delivery_method is null or p_delivery_method not in ('pickup', 'delivery') then
    raise exception 'Revisa los datos de la solicitud' using errcode = '22023';
  end if;
  if exists(
    select 1 from public.quotes where id = p_request_id
  ) then
    if not exists(
      select 1 from public.quotes where id = p_request_id and customer_id = actor
    ) then
      raise exception 'Identificador de solicitud no disponible' using errcode = '42501';
    end if;
    select jsonb_agg(jsonb_build_object(
      'product_id', product_id, 'sizes', sizes, 'color', color, 'design', design
    ) order by position) into saved from public.quote_batches where quote_id = p_request_id;
    select jsonb_agg(jsonb_build_object(
      'product_id', (value->>'product_id')::uuid,
      'sizes', value->'sizes',
      'color', value->>'color',
      'design', private.customer_color_design(value->'design')
    ) order by ordinality) into requested from jsonb_array_elements(p_lines) with ordinality;
    if (saved, (select (customer_notes, delivery_method::text, delivery_address_id) from public.quotes where id = p_request_id))
      is distinct from (requested, (notes, p_delivery_method, p_delivery_address_id)) then
      raise exception 'La solicitud ya contiene otra selección' using errcode = '22023';
    end if;
    return p_request_id;
  end if;
  if (p_delivery_method = 'pickup' and p_delivery_address_id is not null)
    or (p_delivery_method = 'delivery' and not exists(
      select 1 from public.customer_addresses where id = p_delivery_address_id and customer_id = actor
    )) then
    raise exception 'Completa la dirección de entrega en tu perfil' using errcode = '22023';
  end if;
  insert into public.quotes(id, customer_id, customer_notes, delivery_method, delivery_address_id, status, submitted_at)
  values(p_request_id, actor, notes, p_delivery_method::public.delivery_method, p_delivery_address_id, 'submitted', now());
  for entry in select value as line, ordinality as pos from jsonb_array_elements(p_lines) with ordinality loop
    select pr.* into p from public.products pr join public.categories c on c.id = pr.category_id
      where pr.id = (entry.line->>'product_id')::uuid and pr.status = 'active' and c.is_active for share of pr, c;
    if not found then raise exception 'Una prenda ya no está publicada' using errcode = '22023'; end if;
    normalized := entry.line->'sizes';
    if jsonb_typeof(normalized) is distinct from 'object' or normalized = '{}'::jsonb then
      raise exception 'Incluye al menos una cantidad' using errcode = '22023';
    end if;
    if (normalized ? 'TALLER' and (normalized - 'TALLER') <> '{}'::jsonb) or exists(
      select 1 from jsonb_each(normalized) where key not in ('XXXS','XXS','XS','S','M','L','XL','XXL','XXXL','UNICA','TALLER')
      or jsonb_typeof(value) <> 'number' or value::text !~ '^[1-9][0-9]{0,5}$' or (value::text)::numeric > 100000
    ) then
      raise exception 'Revisa las tallas y cantidades de cada prenda' using errcode = '22023';
    end if;
    if entry.line->>'color' is not null and length(btrim(entry.line->>'color')) not between 1 and 50 then
      raise exception 'Color inválido' using errcode = '22023';
    end if;
    design_data := private.customer_color_design(entry.line->'design');
    if design_data is not null and (
      not p.allows_customization
      or (
        (design_data ? 'renderer')
        and (
          p.image_path is distinct from design_data->>'image_path'
          or lower(entry.line->>'color') is distinct from design_data->>'color'
        )
      )
    ) then
      raise exception 'Actualiza la foto o el color de la prenda' using errcode = '22023';
    end if;
    insert into public.quote_batches values(p_request_id, entry.pos, p.id, p.name, normalized, entry.line->>'color', design_data);
  end loop;
  if exists(
    with totals as (
      select b.product_id, sum(s.value::integer) as total
      from public.quote_batches b cross join lateral jsonb_each_text(b.sizes) s
      where b.quote_id = p_request_id group by b.product_id
    )
    select 1 from totals t join public.products pr on pr.id = t.product_id
    where t.total < pr.min_order_quantity or t.total > coalesce(pr.max_order_quantity, 100000)
  ) then
    raise exception 'Revisa el mínimo o máximo permitido por prenda' using errcode = '22023';
  end if;
  return p_request_id;
end;
$$;

create or replace function private.send_bulk_offer(
  p_quote_id uuid, p_offers jsonb, p_discount numeric, p_shipping numeric, p_valid_until date
)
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
    if line.design is not null then
      if (line.design ? 'renderer') and btrim(line.color) ~* '^#[0-9a-f]{6}$' then
        offered_design := jsonb_set(line.design, '{color}', to_jsonb(lower(btrim(line.color))));
        insert into public.designs(customer_id, name, design_data)
        values (q.customer_id, left(line.product_name, 120), offered_design) returning id into design_id;
      elsif line.design ? 'attachment' then
        offered_design := line.design;
        insert into public.designs(customer_id, name, design_data)
        values (q.customer_id, left(line.product_name, 120), offered_design) returning id into design_id;
      end if;
    end if;
    insert into public.quote_items(quote_id, product_variant_id, quantity, unit_price_snapshot, design_id)
    values (p_quote_id, variant, line.quantity, line.price, design_id) returning id into item;
    prices := prices || jsonb_build_object('id', item, 'unit_price', line.price);
  end loop;
  perform public.admin_send_quote(p_quote_id, prices, p_discount, p_shipping, p_valid_until);
end;
$$;

-- ============================================================================
-- P1 · SCRUM-37: Quality evidence (private storage + RPC)
-- ============================================================================

alter table public.quality_checks
  add column if not exists evidence_path text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('quality-evidence', 'quality-evidence', false, 5242880, array['image/jpeg','image/png','image/webp']::text[])
on conflict (id) do update set
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists quality_evidence_staff_insert on storage.objects;
create policy quality_evidence_staff_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'quality-evidence'
    and (select private.is_staff())
  );

drop policy if exists quality_evidence_staff_select on storage.objects;
create policy quality_evidence_staff_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'quality-evidence'
    and (select private.is_staff())
  );

drop function if exists public.staff_record_quality(uuid, uuid, public.quality_result, jsonb, text);
create or replace function public.staff_record_quality(
  p_order_id uuid,
  p_operation_id uuid,
  p_result public.quality_result,
  p_checklist jsonb,
  p_notes text default null,
  p_evidence_path text default null
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_order_status public.order_status;
  v_previous public.quality_checks%rowtype;
  v_notes text := nullif(trim(p_notes), '');
  v_evidence text := nullif(trim(p_evidence_path), '');
begin
  if not (select private.is_staff()) then
    raise exception 'Se requiere una cuenta de personal activa' using errcode = '42501';
  end if;
  if p_operation_id is null or p_result is null or p_result not in ('approved', 'rework')
    or jsonb_typeof(p_checklist) is distinct from 'object'
    or jsonb_typeof(p_checklist->'medidas') is distinct from 'boolean'
    or jsonb_typeof(p_checklist->'acabados') is distinct from 'boolean'
    or jsonb_typeof(p_checklist->'personalizacion') is distinct from 'boolean'
    or coalesce(char_length(v_notes), 0) > 500 then
    raise exception 'Revisa el resultado, la lista de control y las observaciones' using errcode = '22023';
  end if;
  if p_result = 'approved' and not p_checklist @>
    '{"medidas":true,"acabados":true,"personalizacion":true}'::jsonb then
    raise exception 'Confirma los tres controles para aprobar' using errcode = '22023';
  end if;
  if p_result = 'rework' and coalesce(char_length(v_notes), 0) < 5 then
    raise exception 'Describe qué necesita corrección' using errcode = '22023';
  end if;
  if v_evidence is not null then
    if v_evidence !~ ('^' || p_order_id::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|jpeg|webp)$') then
      raise exception 'La evidencia de calidad no es válida' using errcode = '22023';
    end if;
    if to_regclass('storage.objects') is not null then
      if not exists (
        select 1 from storage.objects o
        where o.bucket_id = 'quality-evidence' and o.name = v_evidence
      ) then
        raise exception 'Sube nuevamente la evidencia antes de registrar el control' using errcode = '22023';
      end if;
    end if;
  end if;

  select status into v_order_status from public.orders where id = p_order_id for update;
  if not found then raise exception 'Pedido no encontrado' using errcode = '22023'; end if;

  select * into v_previous from public.quality_checks where id = p_operation_id;
  if found then
    if v_previous.order_id = p_order_id and v_previous.performed_by = auth.uid()
      and v_previous.result = p_result and v_previous.checklist = p_checklist
      and v_previous.notes is not distinct from v_notes
      and v_previous.evidence_path is not distinct from v_evidence then return; end if;
    raise exception 'Identificador de control ya utilizado' using errcode = '22023';
  end if;
  if v_order_status <> 'quality_check' then
    raise exception 'El pedido debe estar en control de calidad' using errcode = '22023';
  end if;

  insert into public.quality_checks (id, order_id, performed_by, result, checklist, notes, evidence_path, checked_at)
  values (p_operation_id, p_order_id, auth.uid(), p_result, p_checklist, v_notes, v_evidence, clock_timestamp());
  if p_result = 'approved' then
    perform public.transition_order_status(p_order_id, 'ready', v_notes);
  else
    update public.production_tasks
    set status = 'pending', started_at = null, completed_at = null
    where order_id = p_order_id and status = 'completed';
    perform public.transition_order_status(p_order_id, 'in_production', v_notes);
  end if;
end;
$$;

-- ============================================================================
-- P1 · SCRUM-35 & SCRUM-36: Staff work queue & QR order lookup
-- ============================================================================

create or replace function public.staff_work_orders(p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_orders jsonb;
begin
  if not (select private.is_staff()) then
    raise exception 'Se requiere una cuenta de personal activa' using errcode = '42501';
  end if;
  if p_offset is null or p_offset < 0 then
    raise exception 'Página inválida' using errcode = '22023';
  end if;

  select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at, r.id), '[]'::jsonb)
  into v_orders
  from (
    select o.id, o.order_number, o.status, o.created_at,
      coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', t.id, 'status', t.status, 'priority', t.priority, 'notes', t.notes,
          'can_update', t.assigned_to is null or t.assigned_to = (select auth.uid()) or (select private.is_admin()),
          'name', i.product_name_snapshot, 'size', i.size_snapshot,
          'color', i.color_snapshot, 'quantity', i.quantity
        ) order by t.priority, t.created_at, t.id)
        from public.production_tasks t join public.order_items i on i.id = t.order_item_id
        where t.order_id = o.id
      ), '[]'::jsonb) as tasks,
      (
        select jsonb_build_object(
          'result', q.result, 'notes', q.notes, 'checked_at', q.checked_at,
          'evidence_path', q.evidence_path
        )
        from public.quality_checks q where q.order_id = o.id order by q.checked_at desc, q.id limit 1
      ) as latest_quality
    from public.orders o
    where o.status in ('confirmed', 'in_production', 'quality_check', 'ready')
    order by o.created_at, o.id limit 20 offset p_offset
  ) r;
  return v_orders;
end;
$$;

create or replace function public.staff_order_by_number(p_order_number text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_code text := upper(trim(coalesce(p_order_number, '')));
  v_order jsonb;
begin
  if not (select private.is_staff()) then
    raise exception 'Se requiere una cuenta de personal activa' using errcode = '42501';
  end if;
  if v_code !~ '^ORD-[0-9]{4,12}$' then
    raise exception 'Código de pedido inválido' using errcode = '22023';
  end if;

  select to_jsonb(r)
  into v_order
  from (
    select o.id, o.order_number, o.status, o.created_at,
      coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', t.id, 'status', t.status, 'priority', t.priority, 'notes', t.notes,
          'can_update', t.assigned_to is null or t.assigned_to = (select auth.uid()) or (select private.is_admin()),
          'name', i.product_name_snapshot, 'size', i.size_snapshot,
          'color', i.color_snapshot, 'quantity', i.quantity
        ) order by t.priority, t.created_at, t.id)
        from public.production_tasks t join public.order_items i on i.id = t.order_item_id
        where t.order_id = o.id
      ), '[]'::jsonb) as tasks,
      (
        select jsonb_build_object(
          'result', q.result, 'notes', q.notes, 'checked_at', q.checked_at,
          'evidence_path', q.evidence_path
        )
        from public.quality_checks q where q.order_id = o.id order by q.checked_at desc, q.id limit 1
      ) as latest_quality
    from public.orders o
    where upper(o.order_number) = v_code
      and o.status in ('confirmed', 'in_production', 'quality_check', 'ready')
    limit 1
  ) r;

  if v_order is null then
    raise exception 'No encontramos un pedido operativo con ese código' using errcode = '22023';
  end if;
  return v_order;
end;
$$;

-- ============================================================================
-- P1 · SCRUM-38: Internal operational notifications for staff
-- ============================================================================

alter table public.notifications
  add column if not exists event_key text;

create unique index if not exists notifications_recipient_event_uidx
  on public.notifications (recipient_id, event_key)
  where event_key is not null;

create or replace function private.notify_staff_task_assignment()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_order_number text;
begin
  if new.assigned_to is not null and (tg_op = 'INSERT' or new.assigned_to is distinct from old.assigned_to) then
    if exists (select 1 from public.profiles p where p.id = new.assigned_to and p.is_active and p.role in ('operator', 'admin')) then
      select o.order_number into v_order_number from public.orders o where o.id = new.order_id;
      insert into public.notifications (recipient_id, type, title, message, order_id, event_key)
      values (
        new.assigned_to,
        'production',
        'Tarea asignada',
        'Tienes una tarea asignada en el pedido ' || coalesce(v_order_number, new.order_id::text) || '.',
        new.order_id,
        'task_assigned:' || new.id::text || ':' || new.assigned_to::text
      )
      on conflict (recipient_id, event_key) where event_key is not null do nothing;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists production_tasks_notify_assignment on public.production_tasks;
create trigger production_tasks_notify_assignment
  after insert or update of assigned_to on public.production_tasks
  for each row execute function private.notify_staff_task_assignment();

create or replace function private.notify_staff_quality_rework()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_order_number text;
  v_recipient uuid;
begin
  if new.result = 'rework' then
    select o.order_number into v_order_number from public.orders o where o.id = new.order_id;
    for v_recipient in
      select distinct t.assigned_to
      from public.production_tasks t
      join public.profiles p on p.id = t.assigned_to
      where t.order_id = new.order_id and t.assigned_to is not null and p.is_active and p.role in ('operator', 'admin')
    loop
      insert into public.notifications (recipient_id, type, title, message, order_id, event_key)
      values (
        v_recipient,
        'quality',
        'Corrección requerida',
        'Control de calidad devolvió el pedido ' || coalesce(v_order_number, new.order_id::text) || ' a producción.',
        new.order_id,
        'quality_rework:' || new.id::text || ':' || v_recipient::text
      )
      on conflict (recipient_id, event_key) where event_key is not null do nothing;
    end loop;
  end if;
  return new;
end;
$$;

drop trigger if exists quality_checks_notify_rework on public.quality_checks;
create trigger quality_checks_notify_rework
  after insert on public.quality_checks
  for each row execute function private.notify_staff_quality_rework();

create or replace function public.staff_notifications(p_limit integer default 20, p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_limit integer := greatest(1, least(coalesce(p_limit, 20), 50));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_items jsonb;
  v_unread integer;
  v_has_more boolean;
begin
  if not (select private.is_staff()) then
    raise exception 'Se requiere una cuenta de personal activa' using errcode = '42501';
  end if;

  select count(*)::integer into v_unread
  from public.notifications n
  where n.recipient_id = auth.uid() and n.read_at is null;

  select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at desc, r.id desc), '[]'::jsonb)
  into v_items
  from (
    select n.id, n.type, n.title, n.message, n.order_id, o.order_number, n.read_at, n.created_at
    from public.notifications n
    left join public.orders o on o.id = n.order_id
    where n.recipient_id = auth.uid()
    order by n.created_at desc, n.id desc
    limit v_limit offset v_offset
  ) r;

  select exists (
    select 1 from public.notifications n
    where n.recipient_id = auth.uid()
    offset v_offset + v_limit
  ) into v_has_more;

  return jsonb_build_object(
    'items', v_items,
    'unread_count', v_unread,
    'has_more', v_has_more
  );
end;
$$;

create or replace function public.staff_mark_notification_read(p_notification_id uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_unread integer;
begin
  if not (select private.is_staff()) then
    raise exception 'Se requiere una cuenta de personal activa' using errcode = '42501';
  end if;
  update public.notifications
  set read_at = coalesce(read_at, now())
  where id = p_notification_id and recipient_id = auth.uid();
  if not found then
    raise exception 'Aviso no encontrado' using errcode = '22023';
  end if;
  select count(*)::integer into v_unread
  from public.notifications
  where recipient_id = auth.uid() and read_at is null;
  return v_unread;
end;
$$;

revoke all on function
  public.staff_record_quality(uuid, uuid, public.quality_result, jsonb, text, text),
  public.staff_work_orders(integer),
  public.staff_order_by_number(text),
  public.staff_notifications(integer, integer),
  public.staff_mark_notification_read(uuid)
from public, anon, authenticated;

grant execute on function
  public.staff_record_quality(uuid, uuid, public.quality_result, jsonb, text, text),
  public.staff_work_orders(integer),
  public.staff_order_by_number(text),
  public.staff_notifications(integer, integer),
  public.staff_mark_notification_read(uuid)
to authenticated;

notify pgrst, 'reload schema';

commit;

