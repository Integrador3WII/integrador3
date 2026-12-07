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

  if v_order_status = 'confirmed' and p_status = 'in_progress'
    and v_task.status in ('pending', 'assigned', 'blocked') then
    perform private.transition_work_order(v_task.order_id, 'in_production', null, null);
    v_order_status := 'in_production';
  end if;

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
