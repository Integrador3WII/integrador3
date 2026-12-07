begin;

create index if not exists production_tasks_assignee_order_idx
  on public.production_tasks (assigned_to, order_id);
create index if not exists production_tasks_audit_event_idx
  on public.audit_logs (record_id, id desc) where table_name = 'production_tasks';

create function private.can_work_order(p_order_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select (select private.is_admin()) or (
    (select private.is_staff()) and exists (
      select 1 from public.production_tasks t
      where t.order_id = p_order_id and t.assigned_to = (select auth.uid())
    )
  );
$$;
revoke all on function private.can_work_order(uuid) from public, anon;
grant execute on function private.can_work_order(uuid) to authenticated;

create function private.can_work_order_folder(p_folder text)
returns boolean language sql stable security definer set search_path = '' as $$
  select case when p_folder ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    then private.can_work_order(p_folder::uuid) else false end;
$$;
revoke all on function private.can_work_order_folder(text) from public, anon;
grant execute on function private.can_work_order_folder(text) to authenticated;

create policy workshop_assigned_orders on public.orders as restrictive for select to authenticated
  using (not (select private.is_staff()) or private.can_work_order(id));
create policy workshop_assigned_items on public.order_items as restrictive for select to authenticated
  using (not (select private.is_staff()) or private.can_work_order(order_id));
create policy workshop_assigned_tasks on public.production_tasks as restrictive for select to authenticated
  using (not (select private.is_staff()) or (select private.is_admin()) or assigned_to = (select auth.uid()));
create policy workshop_assigned_quality on public.quality_checks as restrictive for select to authenticated
  using (not (select private.is_staff()) or private.can_work_order(order_id));
create policy workshop_assigned_history on public.order_status_history as restrictive for select to authenticated
  using (not (select private.is_staff()) or private.can_work_order(order_id));
create policy workshop_assigned_materials on public.order_material_requirements as restrictive for select to authenticated
  using (not (select private.is_staff()) or private.can_work_order(order_id));

drop policy quality_evidence_staff_insert on storage.objects;
create policy quality_evidence_staff_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'quality-evidence'
    and private.can_work_order_folder((storage.foldername(name))[1]));
drop policy quality_evidence_staff_select on storage.objects;
create policy quality_evidence_staff_select on storage.objects for select to authenticated
  using (bucket_id = 'quality-evidence'
    and private.can_work_order_folder((storage.foldername(name))[1]));

drop policy customer_designs_owner_insert on storage.objects;
alter table public.quality_checks add column rework_task_id uuid references public.production_tasks(id);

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
              and private.can_work_order(o.id)
              and oi.design_data_snapshot->'attachment'->>'path' = storage.objects.name
          )
          or exists (
            select 1
            from public.quote_items qi
            join public.orders o on o.quote_id = qi.quote_id
            join public.designs d on d.id = qi.design_id
            where o.status in ('confirmed', 'in_production', 'quality_check', 'ready')
              and private.can_work_order(o.id)
              and d.design_data->'attachment'->>'path' = storage.objects.name
          )
        )
      )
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
          and (
            o.user_metadata @> jsonb_build_object('validated_image', true, 'size', v_att_size, 'mime', v_att_mime)
            or exists (select 1 from public.quote_batches b where b.design->'attachment'->>'path' = v_att_path)
            or exists (select 1 from public.designs d where d.design_data->'attachment'->>'path' = v_att_path)
          )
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

create function private.transition_work_order(
  p_order_id uuid, p_new_status public.order_status, p_note text, p_rework_check_id uuid
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_order public.orders%rowtype;
  v_latest_quality public.quality_result;
  v_note text := coalesce(trim(p_note), '');
begin
  if not (select private.is_staff()) then
    raise exception 'Solo el personal autorizado puede actualizar pedidos' using errcode = '42501';
  end if;
  select * into v_order from public.orders where id = p_order_id for update;
  if not found or not private.can_work_order(p_order_id) then
    raise exception 'Pedido no disponible' using errcode = '42501';
  end if;
  if v_order.status = p_new_status then return; end if;
  if v_order.status = 'quality_check' and p_new_status = 'in_production' and not exists (
    select 1 from public.quality_checks q where q.id = p_rework_check_id
      and q.order_id = p_order_id and q.result = 'rework' and q.performed_by = auth.uid()
  ) then
    raise exception 'Registra el motivo en el control de calidad para devolver el pedido' using errcode = '22023';
  end if;

  if p_new_status is null or not (
    (v_order.status = 'confirmed' and p_new_status in ('in_production', 'cancelled'))
    or (v_order.status = 'in_production' and p_new_status = 'quality_check')
    or (v_order.status = 'quality_check' and p_new_status in ('in_production', 'ready'))
    or (v_order.status = 'ready' and p_new_status = 'delivered')
  ) then
    raise exception 'Transición no permitida: % -> %', v_order.status, p_new_status using errcode = '22023';
  end if;
  if char_length(v_note) > 500 then
    raise exception 'La observación no puede superar 500 caracteres' using errcode = '22023';
  end if;
  if p_new_status = 'cancelled' and (not private.is_admin() or char_length(v_note) < 5) then
    raise exception 'La cancelación requiere administrador y motivo de al menos 5 caracteres' using errcode = '22023';
  end if;
  if p_new_status = 'quality_check' and exists (
    select 1 from public.production_tasks where order_id = p_order_id and status <> 'completed'
  ) then
    raise exception 'No se puede enviar a calidad mientras existan tareas de producción incompletas';
  end if;
  if p_new_status = 'ready' then
    select result into v_latest_quality from public.quality_checks
    where order_id = p_order_id order by checked_at desc, id limit 1;
    if v_latest_quality is distinct from 'approved'::public.quality_result then
      raise exception 'Se necesita un control de calidad aprobado';
    end if;
  end if;

  perform set_config('app.order_transition_note', v_note, true);
  update public.orders set
    status = p_new_status,
    started_at = case when p_new_status = 'in_production' then coalesce(started_at, now()) else started_at end,
    ready_at = case when p_new_status = 'ready' then now() else ready_at end,
    delivered_at = case when p_new_status = 'delivered' then now() else delivered_at end,
    cancelled_at = case when p_new_status = 'cancelled' then now() else cancelled_at end,
    updated_at = now()
  where id = p_order_id;
  perform set_config('app.order_transition_note', '', true);

  if p_new_status = 'cancelled' and v_order.inventory_released_at is null then
    perform private.restore_finished_order_stock(p_order_id, v_order.quote_id is null);
    update public.orders set inventory_released_at = now() where id = p_order_id;
  end if;
end;
$$;

revoke all on function private.transition_work_order(uuid, public.order_status, text, uuid)
  from public, anon, authenticated;

create or replace function public.transition_order_status(
  p_order_id uuid, p_new_status public.order_status, p_note text default null
)
returns void language sql security definer set search_path = '' as $$
  select private.transition_work_order(p_order_id, p_new_status, p_note, null);
$$;

create or replace function public.staff_update_production_task(
  p_task_id uuid, p_status public.production_task_status
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_task public.production_tasks%rowtype;
  v_order_status public.order_status;
begin
  if not (select private.is_staff()) then
    raise exception 'Se requiere una cuenta de personal activa' using errcode = '42501';
  end if;
  if p_status is null or p_status not in ('in_progress', 'completed') then
    raise exception 'Estado de tarea inválido' using errcode = '22023';
  end if;

  select o.status into v_order_status from public.orders o
  join public.production_tasks t on t.order_id = o.id
  where t.id = p_task_id for update of o;
  if not found then raise exception 'Tarea no encontrada' using errcode = '22023'; end if;

  select * into v_task from public.production_tasks where id = p_task_id for update;
  if not found then raise exception 'Tarea no encontrada' using errcode = '22023'; end if;
  if v_task.assigned_to is distinct from auth.uid() and not private.is_admin() then
    raise exception 'La tarea está asignada a otra persona' using errcode = '42501';
  end if;
  if v_task.status = p_status then return; end if;

  if v_order_status <> 'in_production' or not (
    (p_status = 'in_progress' and v_task.status in ('pending', 'assigned', 'blocked'))
    or (p_status = 'completed' and v_task.status = 'in_progress')
  ) then
    raise exception 'El pedido o la tarea no permiten este cambio' using errcode = '22023';
  end if;

  update public.production_tasks set
    status = p_status, updated_at = now(),
    started_at = coalesce(started_at, now()),
    completed_at = case when p_status = 'completed' then now() end
  where id = p_task_id;
end;
$$;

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
      not exists (
        select 1 from public.production_tasks pending
        where pending.order_id = o.id and pending.status <> 'completed'
      ) as production_complete,
      coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', t.id, 'status', t.status, 'priority', t.priority, 'notes', t.notes,
          'can_update', true,
          'name', i.product_name_snapshot, 'size', i.size_snapshot,
          'color', i.color_snapshot, 'quantity', i.quantity
        ) order by t.priority, t.created_at, t.id)
        from public.production_tasks t join public.order_items i on i.id = t.order_item_id
        where t.order_id = o.id and (private.is_admin() or t.assigned_to = auth.uid())
      ), '[]'::jsonb) as tasks,
      (
        select jsonb_build_object(
          'result', q.result, 'notes', q.notes, 'checked_at', q.checked_at,
          'evidence_path', q.evidence_path
        )
        from public.quality_checks q where q.order_id = o.id order by q.checked_at desc, q.id limit 1
      ) as latest_quality
    from public.orders o
    where private.can_work_order(o.id) and o.status in ('confirmed', 'in_production', 'quality_check', 'ready')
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
      not exists (
        select 1 from public.production_tasks pending
        where pending.order_id = o.id and pending.status <> 'completed'
      ) as production_complete,
      coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', t.id, 'status', t.status, 'priority', t.priority, 'notes', t.notes,
          'can_update', true,
          'name', i.product_name_snapshot, 'size', i.size_snapshot,
          'color', i.color_snapshot, 'quantity', i.quantity
        ) order by t.priority, t.created_at, t.id)
        from public.production_tasks t join public.order_items i on i.id = t.order_item_id
        where t.order_id = o.id and (private.is_admin() or t.assigned_to = auth.uid())
      ), '[]'::jsonb) as tasks,
      (
        select jsonb_build_object(
          'result', q.result, 'notes', q.notes, 'checked_at', q.checked_at,
          'evidence_path', q.evidence_path
        )
        from public.quality_checks q where q.order_id = o.id order by q.checked_at desc, q.id limit 1
      ) as latest_quality
    from public.orders o
    where private.can_work_order(o.id) and upper(o.order_number) = v_code
      and o.status in ('confirmed', 'in_production', 'quality_check', 'ready')
    limit 1
  ) r;

  if v_order is null then
    raise exception 'No encontramos un pedido operativo con ese código' using errcode = '22023';
  end if;
  return v_order;
end;
$$;

drop function public.staff_record_quality(uuid, uuid, public.quality_result, jsonb, text, text);

create function public.staff_record_quality(
  p_order_id uuid,
  p_operation_id uuid,
  p_result public.quality_result,
  p_checklist jsonb,
  p_notes text default null,
  p_evidence_path text default null,
  p_rework_task_id uuid default null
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
  select status into v_order_status from public.orders where id = p_order_id for update;
  if not found or not private.can_work_order(p_order_id) then
    raise exception 'Pedido no disponible' using errcode = '42501';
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
          and (o.owner = auth.uid() or private.is_admin())
      ) then
        raise exception 'Sube nuevamente la evidencia antes de registrar el control' using errcode = '22023';
      end if;
    end if;
  end if;

  select * into v_previous from public.quality_checks where id = p_operation_id;
  if found then
    if v_previous.order_id = p_order_id and v_previous.performed_by = auth.uid()
      and v_previous.result = p_result and v_previous.checklist = p_checklist
      and v_previous.notes is not distinct from v_notes
      and v_previous.evidence_path is not distinct from v_evidence
      and v_previous.rework_task_id is not distinct from p_rework_task_id then return; end if;
    raise exception 'Identificador de control ya utilizado' using errcode = '22023';
  end if;
  if v_order_status <> 'quality_check' then
    raise exception 'El pedido debe estar en control de calidad' using errcode = '22023';
  end if;

  if p_rework_task_id is not null and (p_result <> 'rework' or not exists (
    select 1 from public.production_tasks t where t.id = p_rework_task_id
      and t.order_id = p_order_id and t.status = 'completed'
      and (private.is_admin() or t.assigned_to = auth.uid())
  )) then
    raise exception 'Selecciona una tarea completada y autorizada para corregir' using errcode = '22023';
  end if;
  if p_result = 'rework' and p_rework_task_id is null and not private.is_admin() and exists (
    select 1 from public.production_tasks t where t.order_id = p_order_id
      and t.assigned_to is distinct from auth.uid()
  ) then
    raise exception 'Selecciona la tarea que necesita correccion' using errcode = '22023';
  end if;

  insert into public.quality_checks (id, order_id, performed_by, result, checklist, notes, evidence_path, checked_at, rework_task_id)
  values (p_operation_id, p_order_id, auth.uid(), p_result, p_checklist, v_notes, v_evidence, clock_timestamp(), p_rework_task_id);
  if p_result = 'approved' then
    perform public.transition_order_status(p_order_id, 'ready', v_notes);
  else
    update public.production_tasks
    set status = 'pending', started_at = null, completed_at = null, updated_at = now()
    where order_id = p_order_id and status = 'completed'
      and (p_rework_task_id is null or id = p_rework_task_id);
    perform private.transition_work_order(p_order_id, 'in_production', v_notes, p_operation_id);
  end if;
end;
$$;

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
      where t.order_id = new.order_id
        and (new.rework_task_id is null or t.id = new.rework_task_id) and t.assigned_to is not null and p.is_active and p.role in ('operator', 'admin')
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

create or replace function private.notify_staff_task_assignment()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_order_number text;
begin
  if new.assigned_to is not null and (tg_op = 'INSERT' or new.assigned_to is distinct from old.assigned_to) and exists (
    select 1 from public.profiles p where p.id = new.assigned_to and p.is_active and p.role in ('operator', 'admin')
  ) then
    select o.order_number into v_order_number from public.orders o where o.id = new.order_id;
    insert into public.notifications (recipient_id, type, title, message, order_id, event_key)
    values (
      new.assigned_to, 'production', 'Tarea asignada',
      'Tienes una tarea asignada en el pedido ' || coalesce(v_order_number, new.order_id::text) || '.',
      new.order_id, 'task_assigned:' || new.id::text || ':' || gen_random_uuid()::text
    );
  end if;
  return new;
end;
$$;

create function public.admin_order_work(p_order_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_status public.order_status;
begin
  if not (select private.is_admin()) then
    raise exception 'Se requiere una cuenta de administración activa' using errcode = '42501';
  end if;
  select status into v_status from public.orders where id = p_order_id;
  if not found then raise exception 'Pedido no disponible' using errcode = '22023'; end if;
  return jsonb_build_object(
    'can_assign', v_status in ('confirmed', 'in_production'),
    'operators', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.full_name) order by p.full_name, p.id)
      from public.profiles p where p.role = 'operator' and p.is_active
    ), '[]'::jsonb),
    'tasks', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', t.id, 'name', i.product_name_snapshot, 'size', i.size_snapshot,
        'color', i.color_snapshot, 'quantity', i.quantity, 'status', t.status,
        'assigned_to', t.assigned_to, 'assignee', p.full_name, 'started_at', t.started_at,
        'completed_at', t.completed_at, 'actor', actor.full_name, 'changed_at', event.created_at
      ) order by t.created_at, t.id)
      from public.production_tasks t join public.order_items i on i.id = t.order_item_id
      left join public.profiles p on p.id = t.assigned_to
      left join lateral (
        select a.actor_id, a.created_at from public.audit_logs a
        where a.table_name = 'production_tasks' and a.record_id = t.id
        order by a.id desc limit 1
      ) event on true
      left join public.profiles actor on actor.id = event.actor_id
      where t.order_id = p_order_id
    ), '[]'::jsonb)
  );
end;
$$;

create function public.admin_assign_production_task(
  p_order_id uuid, p_task_id uuid, p_operator_id uuid, p_expected_assignee uuid
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_order_status public.order_status;
  v_task public.production_tasks%rowtype;
begin
  if not (select private.is_admin()) then
    raise exception 'Se requiere una cuenta de administración activa' using errcode = '42501';
  end if;
  select status into v_order_status from public.orders where id = p_order_id for update;
  if not found or v_order_status not in ('confirmed', 'in_production') then
    raise exception 'El pedido no admite cambios de asignación' using errcode = '22023';
  end if;
  select * into v_task from public.production_tasks
  where id = p_task_id and order_id = p_order_id for update;
  if not found or v_task.status = 'completed' then
    raise exception 'La tarea no admite cambios de asignación' using errcode = '22023';
  end if;
  if v_task.assigned_to = p_operator_id then return; end if;
  if v_task.assigned_to is distinct from p_expected_assignee then
    raise exception 'Otra persona cambió la asignación. Actualiza las tareas.' using errcode = '22023';
  end if;
  perform 1 from public.profiles p
  where p.id = p_operator_id and p.role = 'operator' and p.is_active for share;
  if not found then
    raise exception 'Selecciona un operador activo' using errcode = '22023';
  end if;
  update public.production_tasks set assigned_to = p_operator_id,
    status = case when status = 'pending' then 'assigned'::public.production_task_status else status end,
    updated_at = now()
  where id = p_task_id;
end;
$$;

create function private.customer_order_row(p_order_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select to_jsonb(r) from (
    select o.id, o.order_number, o.quote_id, o.status, o.total, o.subtotal,
      o.discount_amount, o.shipping_amount, o.created_at, o.delivery_method,
      o.shipping_recipient_name, o.shipping_phone, o.shipping_address, o.shipping_neighborhood,
      o.shipping_city, o.shipping_department, o.shipping_reference, o.customer_notes,
      (select jsonb_agg(jsonb_build_object('name', i.product_name_snapshot, 'color', i.color_snapshot,
        'size', i.size_snapshot, 'quantity', i.quantity, 'customization', i.design_data_snapshot) order by i.id)
       from public.order_items i where i.order_id = o.id) as items,
      (select jsonb_agg(jsonb_build_object('status', h.to_status, 'created_at', h.created_at) order by h.created_at, h.id)
       from public.order_status_history h where h.order_id = o.id) as history
    from public.orders o where o.id = p_order_id and o.customer_id = (select auth.uid())
  ) r;
$$;
revoke all on function private.customer_order_row(uuid) from public, anon, authenticated;

create function public.customer_order_detail(p_order_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_order jsonb;
begin
  if (select private.is_customer()) then
    v_order := private.customer_order_row(p_order_id);
  end if;
  if v_order is null then
    raise exception 'Pedido no disponible' using errcode = '42501';
  end if;
  return v_order;
end;
$$;

revoke all on function public.admin_order_work(uuid),
  public.admin_assign_production_task(uuid, uuid, uuid, uuid), public.customer_order_detail(uuid),
  public.staff_record_quality(uuid, uuid, public.quality_result, jsonb, text, text, uuid)
from public, anon, authenticated;
grant execute on function public.admin_order_work(uuid),
  public.admin_assign_production_task(uuid, uuid, uuid, uuid), public.customer_order_detail(uuid),
  public.staff_record_quality(uuid, uuid, public.quality_result, jsonb, text, text, uuid)
to authenticated;

notify pgrst, 'reload schema';
commit;
