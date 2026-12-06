create table private.order_direct_costs (
  order_id uuid primary key references public.orders(id) on delete cascade,
  amount numeric(12,2) not null check (amount >= 0),
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default clock_timestamp()
);

alter table private.order_direct_costs enable row level security;
revoke all on private.order_direct_costs from public, anon, authenticated;

create function private.admin_report_range(p_from date, p_to date, p_offset integer)
returns tstzrange language plpgsql stable set search_path = '' as $$
begin
  if not coalesce(private.is_admin(), false) then
    raise exception 'Se requiere acceso de administrador.' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or not isfinite(p_from) or not isfinite(p_to)
    or p_to < p_from or p_to - p_from > 365 or p_offset is null or p_offset < 0 then
    raise exception 'Selecciona un periodo válido de hasta 366 días.' using errcode = '22023';
  end if;
  return tstzrange(p_from::timestamp at time zone 'America/La_Paz',
    (p_to + 1)::timestamp at time zone 'America/La_Paz', '[)');
end;
$$;

create function public.admin_report_overview(p_from date, p_to date, p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  period tstzrange := private.admin_report_range(p_from, p_to, p_offset);
begin
  return (
    with delivered as materialized (
      select o.id, o.order_number, o.total, o.delivered_at, p.full_name as customer,
        c.amount as cost, c.updated_at as cost_updated_at
      from public.orders o
      left join private.order_direct_costs c on c.order_id = o.id
      left join public.profiles p on p.id = o.customer_id
      where o.status = 'delivered' and o.delivered_at >= lower(period) and o.delivered_at < upper(period)
    ),
    order_statuses as (
      select status, count(*) as count from public.orders
      where created_at >= lower(period) and created_at < upper(period) group by status
    ),
    quote_statuses as (
      select case when status = 'sent' and valid_until < (now() at time zone 'America/La_Paz')::date
        then 'expired' else status::text end as status, count(*) as count
      from public.quotes where created_at >= lower(period) and created_at < upper(period) group by 1
    )
    select jsonb_build_object(
      'orders', coalesce((select jsonb_object_agg(status, count) from order_statuses), '{}'::jsonb),
      'quotes', coalesce((select jsonb_object_agg(status, count) from quote_statuses), '{}'::jsonb),
      'delivered', count(*), 'costed', count(cost), 'delivered_total', coalesce(sum(total), 0),
      'costed_total', coalesce(sum(total) filter (where cost is not null), 0),
      'direct_costs', coalesce(sum(cost), 0), 'estimated_margin', sum(total - cost),
      'rows', coalesce((select jsonb_agg(page order by delivered_at desc, id) from
        (select * from delivered order by delivered_at desc, id limit 20 offset p_offset) page), '[]'::jsonb)
    ) from delivered
  );
end;
$$;

create function public.admin_report_movements(p_from date, p_to date, p_kind text, p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  period tstzrange := private.admin_report_range(p_from, p_to, p_offset);
begin
  if p_kind is null or p_kind not in ('stock', 'materials') then
    raise exception 'Selecciona un tipo de movimiento válido.' using errcode = '22023';
  end if;
  return (
    with movements as materialized (
      select m.id, m.created_at, m.movement_type::text, m.quantity_delta::numeric, m.quantity_after::numeric,
        m.reason, m.order_id, m.created_by,
        concat_ws(' · ', p.name, v.sku) as item, 'unid.'::text as unit
      from public.inventory_movements m
      join public.product_variants v on v.id = m.product_variant_id
      join public.products p on p.id = v.product_id
      where p_kind = 'stock' and m.created_at >= lower(period) and m.created_at < upper(period)
      union all
      select m.id, m.created_at, m.movement_type::text, m.quantity_delta::numeric, m.quantity_after::numeric,
        m.reason, m.order_id, m.created_by, concat_ws(' · ', i.name, i.code), i.unit::text
      from public.material_movements m
      join public.materials i on i.id = m.material_id
      where p_kind = 'materials' and m.created_at >= lower(period) and m.created_at < upper(period)
    ), page as (
      select m.*, o.order_number, p.full_name as actor
      from (select * from movements order by created_at desc, id limit 20 offset p_offset) m
      left join public.orders o on o.id = m.order_id
      left join public.profiles p on p.id = m.created_by
    )
    select jsonb_build_object('total', count(*),
      'types', coalesce((select jsonb_object_agg(movement_type, count) from
        (select movement_type, count(*) from movements group by 1) counts), '{}'::jsonb),
      'rows', coalesce((select jsonb_agg(page order by created_at desc, id) from page), '[]'::jsonb)
    ) from movements
  );
end;
$$;

create function public.admin_record_order_cost(p_order_id uuid, p_amount numeric, p_expected_at timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
declare
  current_version timestamptz;
begin
  if not coalesce(private.is_admin(), false) then
    raise exception 'Se requiere acceso de administrador.' using errcode = '42501';
  end if;
  if p_amount is null or p_amount::text in ('NaN', 'Infinity', '-Infinity')
     or p_amount < 0 or p_amount > 9999999999.99 or round(p_amount, 2) <> p_amount then
    raise exception 'Introduce un costo válido con hasta dos decimales.' using errcode = '22023';
  end if;
  perform 1 from public.orders
    where id = p_order_id and status = 'delivered' and delivered_at is not null for update;
  if not found then
    raise exception 'Solo se puede registrar el costo de un pedido entregado.' using errcode = '22023';
  end if;
  select updated_at into current_version from private.order_direct_costs where order_id = p_order_id;
  if current_version is distinct from p_expected_at then
    raise exception 'El costo cambió en otra sesión. Actualiza el reporte antes de guardar.' using errcode = '40001';
  end if;
  insert into private.order_direct_costs (order_id, amount, updated_by)
  values (p_order_id, p_amount, auth.uid())
  on conflict (order_id) do update set amount = excluded.amount, updated_by = excluded.updated_by,
    updated_at = excluded.updated_at;
end;
$$;

revoke all on function private.admin_report_range(date, date, integer) from public, anon, authenticated;
revoke all on function public.admin_report_overview(date, date, integer) from public, anon, authenticated;
revoke all on function public.admin_report_movements(date, date, text, integer) from public, anon, authenticated;
revoke all on function public.admin_record_order_cost(uuid, numeric, timestamptz) from public, anon, authenticated;
grant execute on function public.admin_report_overview(date, date, integer) to authenticated;
grant execute on function public.admin_report_movements(date, date, text, integer) to authenticated;
grant execute on function public.admin_record_order_cost(uuid, numeric, timestamptz) to authenticated;
