create or replace function public.staff_record_quality(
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
  if not (select private.is_admin()) then
    raise exception 'Solo Administración puede decidir un control de calidad' using errcode = '42501';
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

alter table public.quality_checks
  add column evidence_paths text[] not null default '{}'::text[],
  add column decision_id uuid references public.quality_checks(id);

create function public.submit_quality_inspection(p_task_id uuid, p_operation_id uuid, p_notes text, p_paths text[])
returns void language plpgsql security definer set search_path = '' as $$
declare
  task public.production_tasks%rowtype;
  order_status public.order_status;
  previous public.quality_checks%rowtype;
  notes text := nullif(trim(p_notes), '');
  actor uuid := auth.uid();
begin
  if not coalesce(private.is_staff(), false) or actor is null then
    raise exception 'Se requiere una cuenta de taller activa' using errcode='42501';
  end if;
  select o.status into order_status from public.orders o join public.production_tasks t on t.order_id=o.id
    where t.id=p_task_id for update of o;
  select * into task from public.production_tasks where id=p_task_id for update;
  if not found or task.assigned_to is distinct from actor then
    raise exception 'La tarea debe estar asignada a tu cuenta' using errcode='42501';
  end if;
  select * into previous from public.quality_checks where id=p_operation_id;
  if found then
    if previous.order_id=task.order_id and previous.performed_by=actor and previous.result='pending'
      and previous.notes is not distinct from notes and previous.evidence_paths=p_paths then return; end if;
    raise exception 'Identificador de inspección ya utilizado' using errcode='22023';
  end if;
  if task.status <> 'completed' or order_status not in ('in_production','quality_check') then
    raise exception 'El pedido debe estar en producción terminada o control de calidad' using errcode='22023';
  end if;
  if p_operation_id is null or coalesce(cardinality(p_paths),0) not between 1 and 5
    or coalesce(length(notes),0)>500
    or cardinality(p_paths)<>(select count(distinct path) from unnest(p_paths) path)
    or exists(select 1 from unnest(p_paths) path where
       path !~ ('^'||task.order_id::text||'/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.](png|jpg)$')
       or not exists(select 1 from storage.objects o where o.bucket_id='quality-evidence'
         and o.name=path and o.owner=actor)) then
    raise exception 'Revisa las observaciones y sube entre una y cinco fotografías propias' using errcode='22023';
  end if;
  if exists(select 1 from public.quality_checks q where q.order_id=task.order_id and q.result='pending' and q.decision_id is null) then
    raise exception 'Ya existe una inspección pendiente para el pedido' using errcode='22023';
  end if;
  if order_status='in_production' then
    perform private.transition_work_order(task.order_id,'quality_check',null,null);
  end if;
  insert into public.quality_checks(id,order_id,performed_by,result,checklist,notes,evidence_path,evidence_paths)
  values(p_operation_id, task.order_id, actor,'pending','{}'::jsonb,notes,p_paths[1],p_paths);
end;
$$;

create function public.admin_review_quality_inspection(p_inspection_id uuid, p_decision_id uuid, p_approve boolean, p_notes text)
returns void language plpgsql security definer set search_path = '' as $$
declare inspection public.quality_checks%rowtype;
begin
  if not coalesce(private.is_admin(),false) then
    raise exception 'Solo Administración puede decidir la inspección' using errcode='42501';
  end if;
  perform 1 from public.orders o join public.quality_checks q on q.order_id=o.id
    where q.id=p_inspection_id for update of o;
  select * into inspection from public.quality_checks where id=p_inspection_id for update;
  if not found or inspection.result<>'pending' or p_decision_id is null or p_approve is null then
    raise exception 'Inspección o decisión inválida' using errcode='22023';
  end if;
  if inspection.decision_id is not null then
    if inspection.decision_id=p_decision_id and exists (select 1 from public.quality_checks q
      where q.id=p_decision_id and q.result=(case when p_approve then 'approved' else 'rework' end)::public.quality_result
        and q.notes is not distinct from nullif(trim(p_notes),'')) then return; end if;
    raise exception 'La inspección ya fue resuelta' using errcode='22023';
  end if;
  perform public.staff_record_quality(inspection.order_id,p_decision_id,
    (case when p_approve then 'approved' else 'rework' end)::public.quality_result,
    jsonb_build_object('medidas',p_approve,'acabados',p_approve,'personalizacion',p_approve),
    p_notes,inspection.evidence_path,null);
  update public.quality_checks set decision_id=p_decision_id where id=p_inspection_id;
end;
$$;

revoke all on function public.submit_quality_inspection(uuid,uuid,text,text[]),
  public.admin_review_quality_inspection(uuid,uuid,boolean,text) from public,anon,authenticated;
grant execute on function public.submit_quality_inspection(uuid,uuid,text,text[]),
  public.admin_review_quality_inspection(uuid,uuid,boolean,text) to authenticated;
notify pgrst, 'reload schema';
