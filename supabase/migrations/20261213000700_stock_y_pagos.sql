-- Del video de administración: el stock baja solo con cada venta, y las compras al crédito quedan por pagar
-- con su fecha de vencimiento (recordatorio en el calendario).

-- ---------------------------------------------------------------------
-- 1. Cuánto de cada insumo usa un plato (directo, en sub-recetas a cualquier nivel, en combos y en el empaque del canal).
-- Cantidades en la unidad de uso del insumo, igual que el stock.
create or replace function private.consumo_producto(p_producto uuid, p_cantidad numeric, p_canal uuid)
returns table (insumo_id uuid, cantidad numeric)
language sql
stable
security definer
set search_path = ''
as $$
  with recursive prod as (
    select p_producto as producto_id, p_cantidad::numeric as mult
    union all
    select cc.producto_id, p_cantidad * cc.cantidad from public.combo_componentes cc where cc.combo_id = p_producto and cc.activo
  ),
  directo as (
    select pi.insumo_id, pi.subreceta_id, pi.cantidad * prod.mult as cant, pi.unidad
    from public.producto_items pi join prod on prod.producto_id = pi.producto_id
    where pi.activo
  ),
  sub (subreceta_id, lotes, nivel) as (
    select d.subreceta_id, d.cant * coalesce(public.factor_unidad(d.unidad, s.rendimiento_unidad), 0) / s.rendimiento_cantidad, 1
    from directo d join public.subrecetas s on s.id = d.subreceta_id
    union all
    select si.subreceta_hija_id, sub.lotes * si.cantidad * coalesce(public.factor_unidad(si.unidad, h.rendimiento_unidad), 0) / h.rendimiento_cantidad, sub.nivel + 1
    from sub
    join public.subreceta_items si on si.subreceta_id = sub.subreceta_id and si.activo and si.subreceta_hija_id is not null
    join public.subrecetas h on h.id = si.subreceta_hija_id
    where sub.nivel < 6
  ),
  todo as (
    select d.insumo_id, d.cant, d.unidad from directo d where d.insumo_id is not null
    union all
    select si.insumo_id, sub.lotes * si.cantidad, si.unidad
    from sub join public.subreceta_items si on si.subreceta_id = sub.subreceta_id and si.activo and si.insumo_id is not null
    union all
    select pe.insumo_id, pe.cantidad * p_cantidad, i.unidad_uso
    from public.producto_empaques pe join public.insumos i on i.id = pe.insumo_id
    where pe.producto_id = p_producto and pe.canal_id = p_canal and pe.activo
  )
  select t.insumo_id, sum(t.cant * coalesce(public.factor_unidad(t.unidad, i.unidad_uso), 0))
  from todo t join public.insumos i on i.id = t.insumo_id
  group by t.insumo_id
$$;
revoke all on function private.consumo_producto(uuid, numeric, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 2. Al cobrar, el stock baja; si se anula un pedido ya cobrado, vuelve.
create or replace function private.mover_stock_pedido()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_signo numeric;
begin
  if coalesce(current_setting('app.sin_stock', true), '') = '1' then return new; end if;
  if new.estado = 'cobrado' and old.estado is distinct from 'cobrado' then
    v_signo := -1;
  elsif old.estado = 'cobrado' and new.estado = 'anulado' then
    v_signo := 1;
  else
    return new;
  end if;
  update public.insumos i
     set stock_actual = greatest(0, round(i.stock_actual + v_signo * c.cantidad, 3))
  from (
    select x.insumo_id, sum(x.cantidad) as cantidad
    from public.pedido_items it
    cross join lateral private.consumo_producto(it.producto_id, it.cantidad, new.canal_id) x
    where it.pedido_id = new.id and it.estado = 'activo'
    group by x.insumo_id
  ) c
  where i.id = c.insumo_id and i.restaurante_id = new.restaurante_id;
  return new;
end;
$$;
revoke all on function private.mover_stock_pedido() from public, anon, authenticated;

drop trigger if exists pedidos_mover_stock on public.pedidos;
create trigger pedidos_mover_stock
  after update of estado on public.pedidos
  for each row execute function private.mover_stock_pedido();

-- ---------------------------------------------------------------------
-- 3. Compras al crédito.
alter table public.compras add column if not exists paga_el date;
alter table public.compras add column if not exists pagado_en timestamptz;
alter table public.compras add column if not exists pagado_por_nombre text;
alter table public.compras add column if not exists evento_id uuid references public.eventos (id) on delete set null;
create index if not exists compras_por_pagar_idx on public.compras (restaurante_id, paga_el) where paga_el is not null and pagado_en is null;

drop function if exists public.registrar_compra(uuid, uuid, uuid, numeric, numeric, boolean);
create or replace function public.registrar_compra(
  p_restaurante uuid, p_insumo uuid, p_proveedor uuid, p_cantidad numeric, p_precio numeric, p_con_factura boolean,
  p_paga_el date default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ins public.insumos%rowtype;
  v_prov text;
  v_precio_ref numeric;
  v_costo_antes numeric;
  v_costo_despues numeric;
  v_id uuid;
  v_platos jsonb;
  v_cambio boolean;
  v_evento uuid;
begin
  perform private.exigir(p_restaurante, array['admin', 'soporte'], 'Solo el admin registra compras.');
  select * into v_ins from public.insumos where id = p_insumo and restaurante_id = p_restaurante for update;
  if v_ins.id is null then raise exception 'Ese insumo no existe.' using errcode = 'P0002'; end if;
  if p_cantidad is null or p_cantidad <= 0 or p_cantidad > 999999 then
    raise exception 'La cantidad debe ser mayor que cero. Ej.: 5' using errcode = '22023';
  end if;
  if p_precio is null or p_precio <= 0 or p_precio > 9999999 then
    raise exception 'Escribe cuánto pagaste en total. Ej.: 62.50' using errcode = '22023';
  end if;
  if p_proveedor is not null then
    select nombre into v_prov from public.proveedores where id = p_proveedor and restaurante_id = p_restaurante;
    if v_prov is null then raise exception 'Ese proveedor no existe.' using errcode = 'P0002'; end if;
  end if;

  v_costo_antes := v_ins.costo_actual;
  -- Precio por la misma cantidad de referencia del insumo (ej.: por 1 kg), con 2 decimales.
  v_precio_ref := round(p_precio / p_cantidad * v_ins.cantidad_compra, 2);
  v_cambio := v_precio_ref is distinct from v_ins.precio_compra or coalesce(p_con_factura, false) is distinct from v_ins.precio_incluye_igv;
  perform set_config('app.origen_costo', 'compra', true);
  update public.insumos
     set stock_actual = stock_actual + round(p_cantidad * factor_conversion, 3),
         precio_compra = case when v_cambio then v_precio_ref else precio_compra end,
         precio_incluye_igv = case when v_cambio then coalesce(p_con_factura, false) else precio_incluye_igv end
   where id = p_insumo
  returning * into v_ins;
  perform set_config('app.origen_costo', '', true);
  v_costo_despues := v_ins.costo_actual;

  insert into public.compras (restaurante_id, insumo_id, proveedor_id, con_factura, cantidad, precio_total, costo_anterior, costo_nuevo, stock_nuevo, registrado_por_nombre)
  values (p_restaurante, p_insumo, p_proveedor, coalesce(p_con_factura, false), round(p_cantidad, 3), round(p_precio, 2),
          v_costo_antes, v_costo_despues, v_ins.stock_actual, private.nombre_operador(p_restaurante))
  returning id into v_id;
  update public.historial_costos set compra_id = v_id
   where insumo_id = p_insumo and origen = 'compra' and compra_id is null and fecha >= now() - interval '1 minute';

  -- Platos que usan el insumo (directo o dentro de una sub-receta, a cualquier nivel).
  with recursive subs as (
    select si.subreceta_id from public.subreceta_items si where si.insumo_id = p_insumo and si.activo
    union
    select si.subreceta_id from public.subreceta_items si join subs on si.subreceta_hija_id = subs.subreceta_id where si.activo
  )
  select coalesce(jsonb_agg(distinct p.nombre), '[]'::jsonb) into v_platos
  from public.productos p
  where p.restaurante_id = p_restaurante and p.activo and exists (
    select 1 from public.producto_items pi
    where pi.producto_id = p.id and pi.activo
      and (pi.insumo_id = p_insumo or pi.subreceta_id in (select subreceta_id from subs)));

  perform private.escribir_bitacora(p_restaurante, 'registrar_compra', 'compras', v_id, null,
    jsonb_build_object('insumo', v_ins.nombre, 'cantidad', round(p_cantidad, 3), 'unidad', v_ins.unidad_compra,
      'precio', round(p_precio, 2), 'proveedor', coalesce(v_prov, 'Mercado'), 'con_factura', coalesce(p_con_factura, false),
      'costo_antes', v_costo_antes, 'costo_despues', v_costo_despues), false);

  -- Compra al crédito: queda por pagar y el pago se agenda en el calendario.
  if p_paga_el is not null then
    if p_paga_el < private.dia_operacion(p_restaurante) then
      raise exception 'La fecha de pago no puede ser anterior a hoy.' using errcode = '22023';
    end if;
    insert into public.eventos (restaurante_id, titulo, tipo, inicio, todo_el_dia, proveedor_id, notas)
    values (p_restaurante, left('Pagar a ' || coalesce(v_prov, 'proveedor') || ': S/ ' || to_char(round(p_precio, 2), 'FM999,990.00'), 120), 'proveedor',
            (p_paga_el::timestamp + interval '10 hours') at time zone (select zona_horaria from public.restaurantes where id = p_restaurante), true, p_proveedor,
            left('Compra de ' || v_ins.nombre || '. Se marca como pagada en Despensa → Proveedores.', 500))
    returning id into v_evento;
    update public.compras set paga_el = p_paga_el, evento_id = v_evento where id = v_id;
  end if;

  return jsonb_build_object(
    'id', v_id, 'paga_el', p_paga_el, 'insumo', v_ins.nombre, 'stock', v_ins.stock_actual, 'unidad_uso', v_ins.unidad_uso,
    'costo_antes', v_costo_antes, 'costo_despues', v_costo_despues,
    'subio', v_costo_despues > v_costo_antes, 'bajo', v_costo_despues < v_costo_antes,
    'platos', case when v_costo_despues <> v_costo_antes then v_platos else '[]'::jsonb end);
end;
$$;
revoke all on function public.registrar_compra(uuid, uuid, uuid, numeric, numeric, boolean, date) from public, anon;
grant execute on function public.registrar_compra(uuid, uuid, uuid, numeric, numeric, boolean, date) to authenticated;

create or replace function public.marcar_compra_pagada(p_restaurante uuid, p_compra uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_c public.compras%rowtype;
begin
  perform private.exigir(p_restaurante, array['admin', 'soporte'], 'Solo el admin marca pagos a proveedores.');
  select * into v_c from public.compras where id = p_compra and restaurante_id = p_restaurante for update;
  if v_c.id is null then raise exception 'Esa compra no existe.' using errcode = 'P0002'; end if;
  if v_c.paga_el is null or v_c.pagado_en is not null then
    raise exception 'Esa compra ya está pagada.' using errcode = 'P0001';
  end if;
  update public.compras set pagado_en = now(), pagado_por_nombre = private.nombre_operador(p_restaurante) where id = p_compra;
  if v_c.evento_id is not null then update public.eventos set activo = false where id = v_c.evento_id; end if;
  perform private.escribir_bitacora(p_restaurante, 'pagar_compra', 'compras', p_compra, null,
    jsonb_build_object('insumo', (select nombre from public.insumos where id = v_c.insumo_id),
      'proveedor', coalesce((select nombre from public.proveedores where id = v_c.proveedor_id), 'Mercado'),
      'monto', v_c.precio_total), false);
  return jsonb_build_object('id', p_compra, 'monto', v_c.precio_total);
end;
$$;
revoke all on function public.marcar_compra_pagada(uuid, uuid) from public, anon;
grant execute on function public.marcar_compra_pagada(uuid, uuid) to authenticated;

-- Pagos pendientes a proveedores (para Despensa → Proveedores e Inicio).
create or replace function public.pagos_pendientes(p_restaurante uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', c.id, 'proveedor', coalesce(p.nombre, 'Mercado'), 'proveedor_id', c.proveedor_id, 'telefono', p.telefono,
           'insumo', i.nombre, 'monto', c.precio_total, 'paga_el', c.paga_el, 'comprado', c.creado_en)
         order by c.paga_el, c.creado_en), '[]'::jsonb)
  from public.compras c
  join public.insumos i on i.id = c.insumo_id
  left join public.proveedores p on p.id = c.proveedor_id
  where c.restaurante_id = p_restaurante and c.paga_el is not null and c.pagado_en is null
    and private.tiene_rol(p_restaurante, array['admin', 'soporte'])
$$;
revoke all on function public.pagos_pendientes(uuid) from public, anon;
grant execute on function public.pagos_pendientes(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 4. Ejemplo: dos compras al crédito por pagar (una vencida y otra que vence en 3 días).
create or replace function private.sembrar_pagos_ejemplo(p_restaurante uuid, p_hoy date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_ev uuid;
  v_zona text;
begin
  select zona_horaria into v_zona from public.restaurantes where id = p_restaurante;
  for r in
    select x.n, i.id as insumo_id, i.nombre as insumo, i.cantidad_compra, i.precio_compra, i.precio_incluye_igv,
           p.id as proveedor_id, p.nombre as proveedor
    from (
      select row_number() over (order by i.nombre) as n, i.id, i.proveedor_id
      from public.insumos i
      join public.proveedores p on p.id = i.proveedor_id and p.activo
      where i.restaurante_id = p_restaurante and i.es_ejemplo and i.activo and i.precio_compra > 0
    ) x
    join public.insumos i on i.id = x.id
    join public.proveedores p on p.id = x.proveedor_id
    where x.n in (1, 3)
  loop
    insert into public.eventos (restaurante_id, titulo, tipo, inicio, todo_el_dia, proveedor_id, notas, es_ejemplo)
    values (p_restaurante,
            left('Pagar a ' || r.proveedor || ': S/ ' || to_char(round(r.precio_compra * 6, 2), 'FM999,990.00'), 120), 'proveedor',
            ((p_hoy + case when r.n = 1 then -2 else 3 end)::timestamp + interval '10 hours') at time zone v_zona, true, r.proveedor_id,
            left('Compra de ' || r.insumo || '. Se marca como pagada en Despensa → Proveedores.', 500), true)
    returning id into v_ev;
    insert into public.compras (restaurante_id, insumo_id, proveedor_id, con_factura, cantidad, precio_total, costo_anterior, costo_nuevo,
                                stock_nuevo, registrado_por_nombre, es_ejemplo, creado_en, paga_el, evento_id)
    values (p_restaurante, r.insumo_id, r.proveedor_id, r.precio_incluye_igv, r.cantidad_compra * 6, round(r.precio_compra * 6, 2), null, null,
            null, private.nombre_operador(p_restaurante), true, now() - interval '9 days',
            p_hoy + case when r.n = 1 then -2 else 3 end, v_ev);
  end loop;
end;
$$;
revoke all on function private.sembrar_pagos_ejemplo(uuid, date) from public, anon, authenticated;

-- Borrar la simulación también quita los recordatorios de pago de ejemplo.
create or replace function private.borrar_ventas_ejemplo(p_restaurante uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  with t as (select id from public.turnos_caja where restaurante_id = p_restaurante and es_ejemplo),
  pe as (select id from public.pedidos where restaurante_id = p_restaurante and (es_ejemplo or turno_id in (select id from t)))
  delete from public.pagos where restaurante_id = p_restaurante and (pedido_id in (select id from pe) or turno_id in (select id from t));
  with t as (select id from public.turnos_caja where restaurante_id = p_restaurante and es_ejemplo),
  pe as (select id from public.pedidos where restaurante_id = p_restaurante and (es_ejemplo or turno_id in (select id from t)))
  delete from public.pedido_items where restaurante_id = p_restaurante and pedido_id in (select id from pe);
  with t as (select id from public.turnos_caja where restaurante_id = p_restaurante and es_ejemplo),
  pe as (select id from public.pedidos where restaurante_id = p_restaurante and (es_ejemplo or turno_id in (select id from t)))
  delete from public.comandas where restaurante_id = p_restaurante and pedido_id in (select id from pe);
  delete from public.pedidos where restaurante_id = p_restaurante
    and (es_ejemplo or turno_id in (select id from public.turnos_caja where restaurante_id = p_restaurante and es_ejemplo));
  delete from public.movimientos_caja where restaurante_id = p_restaurante
    and (es_ejemplo or turno_id in (select id from public.turnos_caja where restaurante_id = p_restaurante and es_ejemplo));
  delete from public.turnos_caja where restaurante_id = p_restaurante and es_ejemplo;
  delete from public.eventos where restaurante_id = p_restaurante
    and id in (select evento_id from public.compras where restaurante_id = p_restaurante and es_ejemplo and evento_id is not null);
  delete from public.compras where restaurante_id = p_restaurante and es_ejemplo;
$$;
revoke all on function private.borrar_ventas_ejemplo(uuid) from public, anon, authenticated;
create or replace function public.simular_dia(p_restaurante uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dia date;
  v_turno uuid;
  v_inicio timestamptz := now();
  v_canales text[] := array[
    'salon', 'mostrador', 'salon', 'rappi', 'para_llevar', 'salon', 'delivery_propio', 'pedidosya', 'salon', 'mostrador',
    'salon', 'rappi', 'para_llevar', 'salon', 'salon', 'pedidosya', 'mostrador', 'delivery_propio', 'salon', 'rappi',
    'salon', 'para_llevar', 'salon', 'pedidosya', 'salon', 'delivery_propio', 'para_llevar', 'mostrador'];
  v_medios text[] := array['efectivo', 'yape', 'tarjeta', 'plin'];
  v_k integer;
  v_canal public.canales%rowtype;
  v_ped jsonb;
  v_pid uuid;
  v_ids uuid[] := '{}';
  v_total numeric;
  v_medio text;
  v_recibido numeric;
  v_items integer;
  r record;
  m record;
  v_mesas integer := 0;
  v_est uuid[];
  v_com uuid;
  v_ultimos uuid[] := '{}';
  v_minutos integer;
  v_hist integer := 0;
begin
  perform private.exigir(p_restaurante, array['admin', 'soporte'], 'Solo el admin puede simular un día.');
  if not exists (select 1 from public.productos where restaurante_id = p_restaurante and es_ejemplo and activo) then
    raise exception 'La simulación usa la carta de ejemplo, y ya la borraste.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.turnos_caja where restaurante_id = p_restaurante and estado = 'abierto' and not es_ejemplo) then
    raise exception 'Hay una caja real abierta. Ciérrala antes de simular el día.' using errcode = 'P0001';
  end if;

  -- Empieza de cero: lo que dejó una simulación anterior se va.
  perform private.borrar_ventas_ejemplo(p_restaurante);
  v_dia := private.dia_operacion(p_restaurante);
  -- 4 semanas de ventas anteriores, para que el análisis del negocio tenga datos.
  v_hist := private.sembrar_historial_ejemplo(p_restaurante, v_dia, 28);
  -- Las ventas simuladas no gastan el stock de la despensa (para poder simular muchas veces).
  perform set_config('app.sin_stock', '1', true);
  -- Dos compras al crédito por pagar (una vencida), con su recordatorio en el calendario.
  perform private.sembrar_pagos_ejemplo(p_restaurante, v_dia);
  insert into public.turnos_caja (restaurante_id, dia_operacion, monto_inicial, abierto_por, abierto_por_nombre, abierto_en, es_ejemplo)
  values (p_restaurante, v_dia, 150, auth.uid(), private.nombre_operador(p_restaurante), v_inicio - interval '6 hours', true)
  returning id into v_turno;

  -- 28 pedidos cobrados, repartidos en las últimas horas.
  for v_k in 1 .. 28 loop
    select * into v_canal from public.canales where restaurante_id = p_restaurante and codigo = v_canales[v_k] and activo;
    continue when v_canal.id is null;
    v_ped := public.crear_pedido(p_restaurante, v_canal.id, null, null);
    v_pid := (v_ped ->> 'id')::uuid;
    v_items := 0;
    for r in
      select p.id
      from public.productos p
      where p.restaurante_id = p_restaurante and p.es_ejemplo and p.activo and not p.agotado
        and (p.canales_visibles is null or v_canal.codigo = any (p.canales_visibles))
        and public.precio_vigente(p.id, v_canal.id, v_dia) is not null
        and not exists (
          select 1 from public.producto_modificadores pm join public.grupos_modificadores g on g.id = pm.grupo_id
          where pm.producto_id = p.id and pm.activo and g.activo and g.minimo > 0)
      order by md5(p.id::text || v_k::text)
      limit 1 + (v_k % 3)
    loop
      perform public.agregar_item(v_pid, r.id, 1 + ((v_k + v_items) % 4 = 0)::int, '{}', null);
      v_items := v_items + 1;
    end loop;
    if v_items = 0 then
      delete from public.pedidos where id = v_pid;
      continue;
    end if;
    v_total := private.recalcular_total(v_pid);
    if v_canal.codigo in ('rappi', 'pedidosya') and exists (
         select 1 from public.medios_pago where restaurante_id = p_restaurante and codigo = 'liquidacion_app' and activo) then
      v_medio := 'liquidacion_app';
    else
      v_medio := v_medios[1 + (v_k % 4)];
      if not exists (select 1 from public.medios_pago where restaurante_id = p_restaurante and codigo = v_medio and activo) then
        v_medio := 'efectivo';
      end if;
    end if;
    v_recibido := case when v_medio = 'efectivo' then ceil(v_total / 10) * 10 + case when v_k % 2 = 0 then 10 else 0 end end;
    perform public.cobrar_pedido(v_pid, jsonb_build_array(jsonb_build_object(
      'medio', v_medio, 'monto', v_total, 'recibido', v_recibido,
      'codigo', case when v_medio in ('yape', 'plin') then lpad(((v_k * 7919) % 1000000)::text, 6, '0') end)));
    v_minutos := (29 - v_k) * 12 + 6;
    update public.pedidos
       set creado_en = v_inicio - make_interval(mins => v_minutos + 9), cobrado_en = v_inicio - make_interval(mins => v_minutos),
           comprobante_tipo = case when v_k % 9 = 0 then 'boleta' else 'nota_venta' end, es_ejemplo = true
     where id = v_pid;
    update public.pagos set creado_en = v_inicio - make_interval(mins => v_minutos), es_ejemplo = true where pedido_id = v_pid;
    update public.pedido_items set creado_en = v_inicio - make_interval(mins => v_minutos + 9), es_ejemplo = true where pedido_id = v_pid;
    update public.comandas
       set estado = 'listo', creado_en = v_inicio - make_interval(mins => v_minutos),
           preparacion_en = v_inicio - make_interval(mins => v_minutos - 2), listo_en = v_inicio - make_interval(mins => greatest(v_minutos - 11, 0)),
           es_ejemplo = true
     where pedido_id = v_pid;
    v_ids := v_ids || v_pid;
  end loop;

  -- Los dos últimos pedidos siguen en cocina: uno pendiente y otro en preparación, en estaciones distintas.
  select array_agg(id order by orden, nombre) into v_est from public.estaciones where restaurante_id = p_restaurante and activo;
  select array_agg(id order by cobrado_en desc) into v_ultimos from (
    select id, cobrado_en from public.pedidos where id = any (v_ids) order by cobrado_en desc limit 2) x;
  if array_length(v_ultimos, 1) >= 1 then
    update public.pedidos set cobrado_en = v_inicio - interval '3 minutes', creado_en = v_inicio - interval '5 minutes' where id = v_ultimos[1];
    select id into v_com from public.comandas where pedido_id = v_ultimos[1] order by creado_en limit 1;
    update public.comandas set estado = 'pendiente', creado_en = v_inicio - interval '3 minutes', preparacion_en = null, listo_en = null,
           estacion_id = coalesce(v_est[1], estacion_id)
     where id = v_com;
  end if;
  if array_length(v_ultimos, 1) >= 2 then
    update public.pedidos set cobrado_en = v_inicio - interval '12 minutes', creado_en = v_inicio - interval '15 minutes' where id = v_ultimos[2];
    select id into v_com from public.comandas where pedido_id = v_ultimos[2] order by creado_en limit 1;
    update public.comandas set estado = 'preparacion', creado_en = v_inicio - interval '12 minutes', preparacion_en = v_inicio - interval '7 minutes',
           listo_en = null, estacion_id = coalesce(v_est[2], v_est[1], estacion_id)
     where id = v_com;
  end if;

  -- 3 mesas ocupadas con su pedido, ya servido, y el tiempo corriendo.
  for m in
    select me.id, row_number() over (order by z.orden, z.nombre, length(me.numero), me.numero) as n
    from public.mesas me join public.zonas z on z.id = me.zona_id
    where me.restaurante_id = p_restaurante and me.activo
      and not exists (select 1 from public.pedidos pe where pe.mesa_id = me.id and pe.estado = 'abierto')
    order by z.orden, z.nombre, length(me.numero), me.numero
    limit 3
  loop
    select * into v_canal from public.canales where restaurante_id = p_restaurante and codigo = 'salon' and activo;
    exit when v_canal.id is null;
    v_ped := public.crear_pedido(p_restaurante, v_canal.id, m.id, null);
    v_pid := (v_ped ->> 'id')::uuid;
    for r in
      select p.id from public.productos p
      where p.restaurante_id = p_restaurante and p.es_ejemplo and p.activo and not p.agotado
        and (p.canales_visibles is null or 'salon' = any (p.canales_visibles))
        and public.precio_vigente(p.id, v_canal.id, v_dia) is not null
        and not exists (
          select 1 from public.producto_modificadores pm join public.grupos_modificadores g on g.id = pm.grupo_id
          where pm.producto_id = p.id and pm.activo and g.activo and g.minimo > 0)
      order by md5(p.id::text || 'mesa' || m.n::text)
      limit 2 + m.n::int
    loop
      perform public.agregar_item(v_pid, r.id, 1, '{}', null);
    end loop;
    perform public.enviar_cocina(v_pid);
    v_minutos := case m.n when 1 then 18 when 2 then 41 else 67 end;
    update public.pedidos set creado_en = v_inicio - make_interval(mins => v_minutos), es_ejemplo = true where id = v_pid;
    update public.pedido_items set creado_en = v_inicio - make_interval(mins => v_minutos), es_ejemplo = true where pedido_id = v_pid;
    update public.comandas
       set estado = 'listo', creado_en = v_inicio - make_interval(mins => v_minutos), preparacion_en = v_inicio - make_interval(mins => v_minutos - 2),
           listo_en = v_inicio - make_interval(mins => v_minutos - 12), es_ejemplo = true
     where pedido_id = v_pid;
    v_mesas := v_mesas + 1;
  end loop;

  -- Caja chica: una compra de gas y un sencillo extra.
  insert into public.movimientos_caja (restaurante_id, turno_id, tipo, monto, motivo, registrado_por_nombre, es_ejemplo, creado_en) values
    (p_restaurante, v_turno, 'egreso', 45, 'Compra de balón de gas', private.nombre_operador(p_restaurante), true, v_inicio - interval '4 hours'),
    (p_restaurante, v_turno, 'ingreso', 50, 'Sencillo adicional del dueño', private.nombre_operador(p_restaurante), true, v_inicio - interval '3 hours');

  perform set_config('app.sin_stock', '', true);
  perform private.escribir_bitacora(p_restaurante, 'simular_dia', 'turnos_caja', v_turno, null,
    jsonb_build_object('pedidos', array_length(v_ids, 1), 'mesas', v_mesas, 'historial', v_hist), false);
  return jsonb_build_object('pedidos', coalesce(array_length(v_ids, 1), 0), 'mesas', v_mesas, 'historial', v_hist,
    'ventas', (select coalesce(sum(total), 0) from public.pedidos where id = any (v_ids)));
end;
$$;
revoke all on function public.simular_dia(uuid) from public, anon;
grant execute on function public.simular_dia(uuid) to authenticated;
