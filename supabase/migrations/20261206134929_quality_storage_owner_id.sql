create or replace function public.submit_quality_inspection(p_task_id uuid, p_operation_id uuid, p_notes text, p_paths text[])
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
         and o.name=path and coalesce(to_jsonb(o)->>'owner_id',o.owner::text)=actor::text)) then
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
