-- Tareas del equipo (del video "crea sistemas"): listas de apertura y cierre por área, con el
-- estándar de cómo se hace cada tarea, quién la marcó y la revisión del encargado.

create table public.tareas (
  id uuid primary key default gen_random_uuid(),
  restaurante_id uuid not null references public.restaurantes (id) on delete cascade,
  momento text not null check (momento in ('apertura', 'cierre')),
  area text not null check (area in ('cocina', 'barra', 'salon', 'banos', 'caja', 'almacen')),
  texto text not null check (length(trim(texto)) between 1 and 120),
  estandar text check (estandar is null or length(estandar) <= 400),
  orden integer not null default 0 check (orden between 0 and 999),
  activo boolean not null default true,
  es_ejemplo boolean not null default false,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  unique (restaurante_id, id)
);
create index tareas_por_momento on public.tareas (restaurante_id, momento, area, orden) where activo;
select private.configurar_tabla('tareas', null, array['admin', 'soporte']);

-- Lo que se marcó cada día. Solo se escribe con las funciones de abajo.
create table public.tareas_registro (
  id uuid primary key default gen_random_uuid(),
  restaurante_id uuid not null references public.restaurantes (id) on delete cascade,
  tarea_id uuid not null,
  dia date not null,
  estado text not null check (estado in ('hecha', 'aprobada', 'rehacer')),
  hecho_por_nombre text not null,
  hecho_en timestamptz not null default now(),
  revisado_por_nombre text,
  revisado_en timestamptz,
  nota text check (nota is null or length(nota) <= 300),
  es_ejemplo boolean not null default false,
  unique (tarea_id, dia),
  foreign key (restaurante_id, tarea_id) references public.tareas (restaurante_id, id) on delete cascade
);
create index tareas_registro_dia on public.tareas_registro (restaurante_id, dia);
alter table public.tareas_registro enable row level security;
revoke all on public.tareas_registro from anon, authenticated;
grant select on public.tareas_registro to authenticated;
create policy tareas_registro_lectura on public.tareas_registro for select to authenticated using (private.es_miembro(restaurante_id));

-- ---------------------------------------------------------------------
-- La lista del día (apertura o cierre) con lo que ya se marcó.
create or replace function public.checklist_dia(p_restaurante uuid, p_momento text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with d as (select private.dia_operacion(p_restaurante) as dia)
  select jsonb_build_object(
    'dia', (select dia from d),
    'tareas', coalesce(jsonb_agg(jsonb_build_object(
      'id', t.id, 'area', t.area, 'texto', t.texto, 'estandar', t.estandar,
      'registro', r.id, 'estado', r.estado, 'hecho_por', r.hecho_por_nombre, 'hecho_en', r.hecho_en,
      'revisado_por', r.revisado_por_nombre, 'nota', r.nota)
      order by array_position(array['cocina', 'barra', 'salon', 'banos', 'caja', 'almacen'], t.area), t.orden, t.texto), '[]'::jsonb))
  from public.tareas t
  left join public.tareas_registro r on r.tarea_id = t.id and r.dia = (select dia from d)
  where t.restaurante_id = p_restaurante and t.activo and t.momento = p_momento
    and private.es_miembro(p_restaurante)
$$;
revoke all on function public.checklist_dia(uuid, text) from public, anon;
grant execute on function public.checklist_dia(uuid, text) to authenticated;

-- Resumen para Inicio y Caja: cuántas tareas de cada momento van listas hoy.
create or replace function public.avance_tareas(p_restaurante uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with d as (select private.dia_operacion(p_restaurante) as dia)
  select coalesce(jsonb_object_agg(x.momento, jsonb_build_object('total', x.total, 'listas', x.listas, 'rehacer', x.rehacer)), '{}'::jsonb)
  from (
    select t.momento, count(*)::int as total,
           count(r.id) filter (where r.estado in ('hecha', 'aprobada'))::int as listas,
           count(r.id) filter (where r.estado = 'rehacer')::int as rehacer
    from public.tareas t
    left join public.tareas_registro r on r.tarea_id = t.id and r.dia = (select dia from d)
    where t.restaurante_id = p_restaurante and t.activo and private.es_miembro(p_restaurante)
    group by t.momento
  ) x
$$;
revoke all on function public.avance_tareas(uuid) from public, anon;
grant execute on function public.avance_tareas(uuid) to authenticated;

-- Marcar o desmarcar una tarea (cualquier persona del equipo).
create or replace function public.marcar_tarea(p_restaurante uuid, p_tarea uuid, p_hecha boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dia date;
  v_estado text;
begin
  perform private.exigir(p_restaurante, array['admin', 'soporte', 'cajero', 'mozo', 'cocina'], 'No tienes acceso a las tareas de este local.');
  if not exists (select 1 from public.tareas where id = p_tarea and restaurante_id = p_restaurante and activo) then
    raise exception 'Esa tarea no existe.' using errcode = 'P0002';
  end if;
  v_dia := private.dia_operacion(p_restaurante);
  select estado into v_estado from public.tareas_registro where tarea_id = p_tarea and dia = v_dia for update;
  if p_hecha then
    insert into public.tareas_registro (restaurante_id, tarea_id, dia, estado, hecho_por_nombre)
    values (p_restaurante, p_tarea, v_dia, 'hecha', private.nombre_operador(p_restaurante))
    on conflict (tarea_id, dia) do update
      set estado = 'hecha', hecho_por_nombre = excluded.hecho_por_nombre, hecho_en = now(),
          revisado_por_nombre = null, revisado_en = null
      where public.tareas_registro.estado <> 'aprobada';
  else
    if v_estado = 'aprobada' then
      raise exception 'Esa tarea ya fue aprobada por el encargado.' using errcode = 'P0001';
    end if;
    delete from public.tareas_registro where tarea_id = p_tarea and dia = v_dia;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.marcar_tarea(uuid, uuid, boolean) from public, anon;
grant execute on function public.marcar_tarea(uuid, uuid, boolean) to authenticated;

-- El encargado revisa: aprueba o manda a rehacer con una nota (queda en la bitácora).
create or replace function public.revisar_tarea(p_restaurante uuid, p_registro uuid, p_aprobar boolean, p_nota text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_r public.tareas_registro%rowtype;
  v_t public.tareas%rowtype;
  v_nota text := nullif(trim(coalesce(p_nota, '')), '');
begin
  perform private.exigir(p_restaurante, array['admin', 'soporte'], 'Solo el encargado (admin) revisa las tareas.');
  select * into v_r from public.tareas_registro where id = p_registro and restaurante_id = p_restaurante for update;
  if v_r.id is null then raise exception 'Esa tarea todavía no está marcada.' using errcode = 'P0002'; end if;
  if not p_aprobar and (v_nota is null or length(v_nota) < 3) then
    raise exception 'Escribe qué falta para que quede bien. Ej.: Falta limpiar los espejos' using errcode = '22023';
  end if;
  select * into v_t from public.tareas where id = v_r.tarea_id;
  update public.tareas_registro
     set estado = case when p_aprobar then 'aprobada' else 'rehacer' end,
         revisado_por_nombre = private.nombre_operador(p_restaurante), revisado_en = now(),
         nota = case when p_aprobar then null else left(v_nota, 300) end
   where id = p_registro;
  perform private.escribir_bitacora(p_restaurante, 'revisar_tarea', 'tareas', v_t.id, null,
    jsonb_build_object('tarea', v_t.texto, 'area', v_t.area, 'hecho_por', v_r.hecho_por_nombre,
      'aprobada', p_aprobar, 'nota', case when p_aprobar then null else v_nota end), false);
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.revisar_tarea(uuid, uuid, boolean, text) from public, anon;
grant execute on function public.revisar_tarea(uuid, uuid, boolean, text) to authenticated;

-- ---------------------------------------------------------------------
-- Lista inicial (cada local la edita a su gusto). No es "dato de ejemplo": es un punto de partida.
create or replace function private.sembrar_tareas_base(p_restaurante uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.tareas (restaurante_id, momento, area, texto, estandar, orden)
  select p_restaurante, x.momento, x.area, x.texto, x.estandar, x.orden
  from (values
    ('apertura', 'cocina', 'Encender campana y revisar gas', 'Prender la campana antes que las hornillas. Si huele a gas, cerrar la llave y avisar al encargado.', 1),
    ('apertura', 'cocina', 'Revisar temperatura de refrigeradoras', 'Refrigeradora entre 1 °C y 4 °C; congeladora a −18 °C o menos. Anotar si algo está fuera de rango.', 2),
    ('apertura', 'cocina', 'Lista de preparación lista', 'Salsas, cremas y cortes del día preparados y rotulados con fecha. Todo lo que toma más de un minuto se deja listo antes de abrir.', 3),
    ('apertura', 'barra', 'Hielo, limones y bebidas frías', 'Hielera llena, limones cortados del día y la refrigeradora de bebidas completa por marca.', 1),
    ('apertura', 'salon', 'Mesas limpias y montadas', 'Mesa seca, servilletero lleno, salsas tapadas y sin chorreados. Sillas alineadas.', 1),
    ('apertura', 'salon', 'Cubiertos y vasos repasados', 'Repasar con paño seco hasta que no queden manchas de agua ni de abrillantador.', 2),
    ('apertura', 'banos', 'Baños limpios y con insumos', 'Inodoro, lavatorio y espejo sin manchas; piso seco; papel higiénico, papel toalla y jabón llenos; tacho vacío.', 1),
    ('apertura', 'caja', 'Sencillo y ticketera listos', 'Contar el sencillo inicial, probar la ticketera con un ticket de prueba y revisar el POS de tarjetas.', 1),
    ('cierre', 'cocina', 'Apagar equipos y cerrar gas', 'Apagar hornillas, freidora y campana. Cerrar la llave general del gas.', 1),
    ('cierre', 'cocina', 'Guardar y rotular lo que sobró', 'Todo lo que se guarda va tapado, con nombre y fecha. Lo que pasó su tiempo se registra como merma.', 2),
    ('cierre', 'cocina', 'Limpiar planchas y filtros', 'Raspar la plancha en caliente y lavar los filtros de la campana los viernes.', 3),
    ('cierre', 'salon', 'Salón barrido y trapeado', 'Sillas sobre las mesas, barrer, trapear y sacar la basura.', 1),
    ('cierre', 'banos', 'Baños lavados para mañana', 'Lavar con desinfectante, reponer papel y dejar la puerta abierta para que ventile.', 1),
    ('cierre', 'caja', 'Cerrar caja y enviar el resumen', 'Contar el efectivo, cerrar el turno en el sistema y enviar el resumen por WhatsApp al dueño.', 1)
  ) as x(momento, area, texto, estandar, orden)
  where not exists (select 1 from public.tareas t where t.restaurante_id = p_restaurante)
$$;
revoke all on function private.sembrar_tareas_base(uuid) from public, anon, authenticated;

select private.sembrar_tareas_base(r.id) from public.restaurantes r;

-- Para "Simular día": casi toda la apertura marcada; baños para rehacer y dos aprobadas.
create or replace function private.sembrar_tareas_ejemplo(p_restaurante uuid, p_dia date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_n integer := 0;
begin
  perform private.sembrar_tareas_base(p_restaurante);
  for r in
    select t.id, t.area from public.tareas t
    where t.restaurante_id = p_restaurante and t.activo and t.momento = 'apertura'
      and not exists (select 1 from public.tareas_registro x where x.tarea_id = t.id and x.dia = p_dia)
    order by array_position(array['cocina', 'barra', 'salon', 'banos', 'caja', 'almacen'], t.area), t.orden
  loop
    v_n := v_n + 1;
    continue when r.area = 'caja';
    insert into public.tareas_registro (restaurante_id, tarea_id, dia, estado, hecho_por_nombre, hecho_en, revisado_por_nombre, revisado_en, nota, es_ejemplo)
    values (p_restaurante, r.id, p_dia,
            case when r.area = 'banos' then 'rehacer' when v_n <= 2 then 'aprobada' else 'hecha' end,
            case when r.area in ('cocina', 'barra') then 'Luis (cocina)' else 'Carla (salón)' end,
            now() - interval '3 hours' + v_n * interval '6 minutes',
            case when r.area = 'banos' or v_n <= 2 then private.nombre_operador(p_restaurante) end,
            case when r.area = 'banos' or v_n <= 2 then now() - interval '2 hours' end,
            case when r.area = 'banos' then 'Falta reponer el papel toalla y secar el piso.' end,
            true);
  end loop;
end;
$$;
revoke all on function private.sembrar_tareas_ejemplo(uuid, date) from public, anon, authenticated;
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
  delete from public.tareas_registro where restaurante_id = p_restaurante and es_ejemplo;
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

  perform set_config('app.sin_stock', '', true);
  perform private.escribir_bitacora(p_restaurante, 'simular_dia', 'turnos_caja', v_turno, null,
    jsonb_build_object('pedidos', array_length(v_ids, 1), 'mesas', v_mesas, 'historial', v_hist), false);
  return jsonb_build_object('pedidos', coalesce(array_length(v_ids, 1), 0), 'mesas', v_mesas, 'historial', v_hist,
    'ventas', (select coalesce(sum(total), 0) from public.pedidos where id = any (v_ids)));
end;
$$;
revoke all on function public.simular_dia(uuid) from public, anon;
grant execute on function public.simular_dia(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Ficha de receta para la cocina: los pasos de preparación, escritos una vez y bien legibles.
alter table public.productos add column if not exists preparacion text check (preparacion is null or length(preparacion) <= 2000);
alter table public.subrecetas add column if not exists preparacion text check (preparacion is null or length(preparacion) <= 2000);