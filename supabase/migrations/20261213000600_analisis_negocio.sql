-- Análisis del negocio (estado de resultados, punto de equilibrio, ventas por hora e ingeniería de menú)
-- y 4 semanas de historial de ejemplo en "Simular día en operación", para que esos reportes tengan datos.

-- ---------------------------------------------------------------------
-- Historial de ejemplo: pedidos cobrados de los días anteriores, con su costo real congelado.
-- Se calcula con el costeo de hoy. No crea cajas ni pagos (solo cuenta para los reportes).
create or replace function private.sembrar_historial_ejemplo(p_restaurante uuid, p_hoy date, p_dias integer default 28)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nombre text := private.nombre_operador(p_restaurante);
  v_zona text;
  v_tot_canal integer;
  v_n integer;
begin
  select zona_horaria into v_zona from public.restaurantes where id = p_restaurante;

  drop table if exists pg_temp._hist_cand;
  drop table if exists pg_temp._hist_canal;
  drop table if exists pg_temp._hist_ped;

  -- Platos que se pueden vender en cada canal, con su costo real por unidad y una popularidad fija:
  -- unos se venden mucho y otros poco, como en un local de verdad.
  create temp table _hist_cand on commit drop as
  select c.canal_id, c.producto_id, c.precio, c.impuesto, c.costo_receta, c.costo_empaque,
         coalesce(c.comision_canal, 0) + coalesce(c.comision_medio, 0) as comision, c.ganancia,
         (1 + abs(hashtext('pop-' || p.nombre)) % 8) ^ 2 as peso
  from public.costeo_real(p_restaurante, p_hoy) c
  join public.productos p on p.id = c.producto_id
  where p.es_ejemplo and p.activo and c.precio is not null and c.precio > 0 and c.ganancia is not null
    and (p.canales_visibles is null or c.canal_codigo = any (p.canales_visibles));
  alter table _hist_cand add column lo numeric, add column hi numeric, add column tot numeric;
  update _hist_cand h set lo = w.lo, hi = w.hi, tot = w.tot
  from (select canal_id, producto_id,
               sum(peso) over (partition by canal_id order by producto_id) - peso as lo,
               sum(peso) over (partition by canal_id order by producto_id) as hi,
               sum(peso) over (partition by canal_id) as tot
        from _hist_cand) w
  where w.canal_id = h.canal_id and w.producto_id = h.producto_id;

  -- Canales con su peso: el salón vende más; las apps y el delivery, menos.
  create temp table _hist_canal on commit drop as
  select ch.id, ch.codigo, w.peso,
         sum(w.peso) over (order by ch.codigo) - w.peso as lo,
         sum(w.peso) over (order by ch.codigo) as hi
  from public.canales ch
  join (values ('salon', 9), ('mostrador', 3), ('para_llevar', 3), ('delivery_propio', 2), ('rappi', 3), ('pedidosya', 2)) w (codigo, peso)
    on w.codigo = ch.codigo
  where ch.restaurante_id = p_restaurante and ch.activo and exists (select 1 from _hist_cand c where c.canal_id = ch.id);
  select max(hi) into v_tot_canal from _hist_canal;
  if v_tot_canal is null then return 0; end if;

  -- Pedidos por día: pocos el lunes y el martes, muchos el viernes y el sábado.
  -- Horas: almuerzo de 12 a 3 p. m. y cena de 7 a 10 p. m. (más tarde el fin de semana).
  create temp table _hist_ped on commit drop as
  with dias as (
    select (p_hoy - d) as fecha, extract(isodow from p_hoy - d)::int as dow from generate_series(1, p_dias) d
  ),
  base as (
    select d.fecha, d.dow, g as numero,
           abs(hashtext('c-' || d.fecha::text || '-' || g)) as hc,
           abs(hashtext('h-' || d.fecha::text || '-' || g)) as hh,
           abs(hashtext('m-' || d.fecha::text || '-' || g)) as hm,
           abs(hashtext('l-' || d.fecha::text || '-' || g)) as hl
    from dias d
    cross join lateral generate_series(1,
      (case d.dow when 1 then 20 when 2 then 17 when 3 then 23 when 4 then 27 when 5 then 38 when 6 then 44 else 33 end)
      + abs(hashtext('n-' || d.fecha::text)) % 6) g
  )
  select gen_random_uuid() as id, b.fecha,
         -- Si ese día ya hay pedidos (reales o de prueba), los números siguen después.
         b.numero + coalesce((select max(x.numero) from public.pedidos x where x.restaurante_id = p_restaurante and x.dia_operacion = b.fecha), 0) as numero,
         ca.id as canal_id, ca.codigo as canal_codigo,
         1 + b.hl % 3 as lineas, b.hl,
         (((b.fecha::timestamp
            + make_interval(hours => case when b.dow >= 5
                then (array[12,13,13,13,14,14,15,16,18,19,19,20,20,20,21,21,21,22,22,23])[1 + b.hh % 20]
                else (array[12,12,13,13,13,13,14,14,14,15,16,17,19,19,20,20,20,21,21,22])[1 + b.hh % 20] end,
                            mins => (b.hm % 60)::int))
           at time zone v_zona)) as cobrado_en
  from base b
  join _hist_canal ca on (b.hc % v_tot_canal) >= ca.lo and (b.hc % v_tot_canal) < ca.hi;

  insert into public.pedidos (id, restaurante_id, dia_operacion, numero, canal_id, canal_codigo, estado, total, creado_por_nombre,
                              creado_en, cobrado_por_nombre, cobrado_en, es_ejemplo, comprobante_tipo)
  select p.id, p_restaurante, p.fecha, p.numero, p.canal_id, p.canal_codigo, 'cobrado', 0, v_nombre,
         p.cobrado_en - interval '14 minutes', v_nombre, p.cobrado_en, true,
         case when p.hl % 11 = 0 then 'boleta' else 'nota_venta' end
  from _hist_ped p;

  insert into public.pedido_items (restaurante_id, pedido_id, producto_id, nombre, cantidad, precio_unitario, subtotal,
                                   snap_impuesto, snap_costo_receta, snap_costo_empaque, snap_comision, snap_ganancia, creado_en, es_ejemplo)
  select p_restaurante, p.id, c.producto_id, pr.nombre, q.cant, c.precio, round(c.precio * q.cant, 2),
         round(c.impuesto * q.cant, 6), round(c.costo_receta * q.cant, 6), round(c.costo_empaque * q.cant, 6),
         round(c.comision * q.cant, 6), round(c.ganancia * q.cant, 6), p.cobrado_en - interval '14 minutes', true
  from _hist_ped p
  cross join lateral generate_series(1, p.lineas) l
  cross join lateral (
    select abs(hashtext('p-' || p.id::text || '-' || l)) as hp,
           case when abs(hashtext('q-' || p.id::text || '-' || l)) % 10 = 0 then 2 else 1 end as cant
  ) q
  join _hist_cand c on c.canal_id = p.canal_id and (q.hp % c.tot) >= c.lo and (q.hp % c.tot) < c.hi
  join public.productos pr on pr.id = c.producto_id;

  update public.pedidos pe set total = s.total
  from (select pedido_id, sum(subtotal) as total from public.pedido_items
        where pedido_id in (select id from _hist_ped) group by pedido_id) s
  where pe.id = s.pedido_id;
  delete from public.pedidos where id in (select id from _hist_ped) and total = 0;

  select count(*) into v_n from public.pedidos where id in (select id from _hist_ped);
  return v_n;
end;
$$;
revoke all on function private.sembrar_historial_ejemplo(uuid, date, integer) from public, anon, authenticated;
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

  perform private.escribir_bitacora(p_restaurante, 'simular_dia', 'turnos_caja', v_turno, null,
    jsonb_build_object('pedidos', array_length(v_ids, 1), 'mesas', v_mesas, 'historial', v_hist), false);
  return jsonb_build_object('pedidos', coalesce(array_length(v_ids, 1), 0), 'mesas', v_mesas, 'historial', v_hist,
    'ventas', (select coalesce(sum(total), 0) from public.pedidos where id = any (v_ids)));
end;
$$;
revoke all on function public.simular_dia(uuid) from public, anon;
grant execute on function public.simular_dia(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Datos del análisis del negocio. Solo admin y soporte.
-- p_mes_desde..p_hasta: estado de resultados del mes. p_desde..p_hasta_ventana: ventas por hora e ingeniería de menú.
create or replace function public.analisis_negocio(p_restaurante uuid, p_mes_desde date, p_hasta date, p_desde date, p_hasta_ventana date)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with ok as (select private.tiene_rol(p_restaurante, array['admin', 'soporte']) as si),
  zona as (select zona_horaria as z from public.restaurantes where id = p_restaurante),
  mes as (
    select * from public.pedidos
    where restaurante_id = p_restaurante and estado = 'cobrado' and dia_operacion between p_mes_desde and p_hasta and (select si from ok)
  ),
  mes_it as (select i.* from public.pedido_items i join mes on mes.id = i.pedido_id where i.estado = 'activo'),
  ven as (
    select * from public.pedidos
    where restaurante_id = p_restaurante and estado = 'cobrado' and dia_operacion between p_desde and p_hasta_ventana and (select si from ok)
  ),
  ven_it as (select i.* from public.pedido_items i join ven on ven.id = i.pedido_id where i.estado = 'activo')
  select jsonb_build_object(
    'resultados', jsonb_build_object(
      'ventas', coalesce((select sum(total) from mes), 0),
      'impuestos', coalesce((select sum(snap_impuesto) from mes_it), 0),
      'insumos', coalesce((select sum(snap_costo_receta) from mes_it), 0),
      'empaques', coalesce((select sum(snap_costo_empaque) from mes_it), 0),
      'comisiones', coalesce((select sum(snap_comision) from mes_it), 0),
      'ganancia', coalesce((select sum(snap_ganancia) from mes_it), 0),
      'pedidos', (select count(*) from mes),
      'dias_con_venta', (select count(distinct dia_operacion) from mes)),
    'gastos_fijos', (
      select coalesce(jsonb_agg(jsonb_build_object('categoria', g.categoria, 'descripcion', g.descripcion, 'monto', g.monto_mensual)
                                order by g.monto_mensual desc), '[]'::jsonb)
      from public.gastos_fijos g
      where g.restaurante_id = p_restaurante and g.activo and g.vigente_desde <= p_hasta and (select si from ok)),
    'calor', (
      select coalesce(jsonb_agg(jsonb_build_object('dow', x.dow, 'hora', x.hora, 'ventas', x.ventas, 'pedidos', x.pedidos)), '[]'::jsonb)
      from (
        select extract(isodow from l.t)::int as dow, extract(hour from l.t)::int as hora, sum(l.total) as ventas, count(*) as pedidos
        from (select ven.total, (coalesce(ven.cobrado_en, ven.creado_en) at time zone (select z from zona)) as t from ven) l
        group by 1, 2) x),
    'platos', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'producto_id', p.id, 'nombre', p.nombre, 'categoria', cc.nombre,
               'cantidad', coalesce(s.cantidad, 0), 'ingresos', coalesce(s.ingresos, 0), 'ganancia', coalesce(s.ganancia, 0))
             order by coalesce(s.cantidad, 0) desc, p.nombre), '[]'::jsonb)
      from public.productos p
      join public.categorias_carta cc on cc.id = p.categoria_id
      left join (select producto_id, sum(cantidad) as cantidad, sum(subtotal) as ingresos, sum(snap_ganancia) as ganancia
                 from ven_it group by producto_id) s on s.producto_id = p.id
      where p.restaurante_id = p_restaurante and (p.activo or s.cantidad > 0) and (select si from ok))
  )
  where (select si from ok)
$$;
revoke all on function public.analisis_negocio(uuid, date, date, date, date) from public, anon;
grant execute on function public.analisis_negocio(uuid, date, date, date, date) to authenticated;