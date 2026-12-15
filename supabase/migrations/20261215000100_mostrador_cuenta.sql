-- Mejoras del mostrador (video de un POS): mesa "pidiendo la cuenta", pedidos a nombre de un
-- cliente para cobrar después, y los datos de Yape / Plin / transferencia a la vista al cobrar.

alter table public.pedidos add column if not exists cuenta_pedida_en timestamptz;
alter table public.pedidos add column if not exists para_nombre text check (para_nombre is null or length(trim(para_nombre)) between 1 and 60);
alter table public.medios_pago add column if not exists datos_cobro text check (datos_cobro is null or length(datos_cobro) <= 200);

-- El mozo avisa que la mesa pidió la cuenta (o quita el aviso).
create or replace function public.pedir_cuenta(p_pedido uuid, p_pedir boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_p public.pedidos%rowtype;
begin
  select * into v_p from public.pedidos where id = p_pedido for update;
  if v_p.id is null then raise exception 'Ese pedido no existe.' using errcode = 'P0002'; end if;
  perform private.exigir(v_p.restaurante_id, array['admin', 'cajero', 'mozo'], 'No tienes permiso para atender mesas.');
  if v_p.estado <> 'abierto' then raise exception 'Ese pedido ya está cerrado.' using errcode = 'P0001'; end if;
  update public.pedidos set cuenta_pedida_en = case when p_pedir then now() end where id = p_pedido;
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.pedir_cuenta(uuid, boolean) from public, anon;
grant execute on function public.pedir_cuenta(uuid, boolean) to authenticated;

-- A nombre de quién va el pedido (para ubicarlo al entregar y cobrar después).
create or replace function public.nombrar_pedido(p_pedido uuid, p_nombre text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_p public.pedidos%rowtype;
  v_n text := nullif(trim(coalesce(p_nombre, '')), '');
begin
  select * into v_p from public.pedidos where id = p_pedido for update;
  if v_p.id is null then raise exception 'Ese pedido no existe.' using errcode = 'P0002'; end if;
  perform private.exigir(v_p.restaurante_id, array['admin', 'cajero', 'mozo'], 'No tienes permiso para tomar pedidos.');
  if v_p.estado <> 'abierto' then raise exception 'Ese pedido ya está cerrado.' using errcode = 'P0001'; end if;
  if v_n is not null and length(v_n) > 60 then raise exception 'Usa como máximo 60 letras para el nombre.' using errcode = '22023'; end if;
  update public.pedidos set para_nombre = v_n where id = p_pedido;
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.nombrar_pedido(uuid, text) from public, anon;
grant execute on function public.nombrar_pedido(uuid, text) to authenticated;

-- Datos de cobro de ejemplo (números ficticios) para el local de demostración.
create or replace function private.sembrar_datos_cobro_ejemplo(p_restaurante uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.medios_pago set datos_cobro = case codigo
      when 'yape' then 'Yape al 987 654 321 · a nombre de Restaurante Demo'
      when 'plin' then 'Plin al 987 654 321 · a nombre de Restaurante Demo'
      when 'transferencia' then 'BCP cuenta 191-1234567-0-12 · CCI 002-191-001234567012-55 · Restaurante Demo SAC'
    end
   where restaurante_id = p_restaurante and codigo in ('yape', 'plin', 'transferencia') and datos_cobro is null
$$;
revoke all on function private.sembrar_datos_cobro_ejemplo(uuid) from public, anon, authenticated;

select private.sembrar_datos_cobro_ejemplo(r.id) from public.restaurantes r where r.es_ejemplo;
-- Simular día: una mesa ya pidió la cuenta.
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
  -- La apertura de hoy casi lista: una tarea para rehacer y otras aprobadas.
  perform private.sembrar_tareas_ejemplo(p_restaurante, v_dia);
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

  -- Una de las mesas ocupadas ya pidió la cuenta.
  update public.pedidos set cuenta_pedida_en = now() - interval '4 minutes'
   where id = (select id from public.pedidos where restaurante_id = p_restaurante and estado = 'abierto' and mesa_id is not null
               order by creado_en limit 1);
  perform set_config('app.sin_stock', '', true);
  perform private.escribir_bitacora(p_restaurante, 'simular_dia', 'turnos_caja', v_turno, null,
    jsonb_build_object('pedidos', array_length(v_ids, 1), 'mesas', v_mesas, 'historial', v_hist), false);
  return jsonb_build_object('pedidos', coalesce(array_length(v_ids, 1), 0), 'mesas', v_mesas, 'historial', v_hist,
    'ventas', (select coalesce(sum(total), 0) from public.pedidos where id = any (v_ids)));
end;
$$;
revoke all on function public.simular_dia(uuid) from public, anon;
grant execute on function public.simular_dia(uuid) to authenticated;
