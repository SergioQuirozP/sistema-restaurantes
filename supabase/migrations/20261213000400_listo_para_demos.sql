-- Listo para demos: comprobante en el cobro, compras con stock, simulación de un día en operación
-- y costo de envío asumido en Delivery propio (datos de ejemplo).

-- ---------------------------------------------------------------------
-- 1. Comprobante de la venta (Perú): nota de venta, boleta o factura.
-- ---------------------------------------------------------------------
alter table public.pedidos
  add column comprobante_tipo text not null default 'nota_venta'
    check (comprobante_tipo in ('nota_venta', 'boleta', 'factura')),
  add column cliente_doc text check (cliente_doc is null or cliente_doc ~ '^\d{8}$' or cliente_doc ~ '^\d{11}$'),
  add column cliente_nombre text check (cliente_nombre is null or length(trim(cliente_nombre)) between 1 and 150),
  add constraint pedidos_factura_completa check (
    comprobante_tipo <> 'factura' or (cliente_doc ~ '^\d{11}$' and cliente_nombre is not null)
  );

-- Cobra con comprobante. p_comprobante: {"tipo": "boleta", "doc": "12345678", "nombre": "Ana Pérez"}
create or replace function public.cobrar_con_comprobante(p_pedido uuid, p_pagos jsonb, p_comprobante jsonb default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ped public.pedidos%rowtype;
  v_tipo text := coalesce(nullif(trim(p_comprobante ->> 'tipo'), ''), 'nota_venta');
  v_doc text := nullif(regexp_replace(coalesce(p_comprobante ->> 'doc', ''), '\s', '', 'g'), '');
  v_nombre text := nullif(trim(coalesce(p_comprobante ->> 'nombre', '')), '');
begin
  select * into v_ped from public.pedidos where id = p_pedido for update;
  if v_ped.id is null then raise exception 'No encontramos ese pedido.' using errcode = 'P0002'; end if;
  perform private.exigir(v_ped.restaurante_id, array['admin', 'cajero'], 'Solo el admin o el cajero pueden cobrar.');
  if v_tipo not in ('nota_venta', 'boleta', 'factura') then
    raise exception 'Elige nota de venta, boleta o factura.' using errcode = '22023';
  end if;
  if v_tipo = 'nota_venta' then
    v_doc := null;
    v_nombre := null;
  elsif v_tipo = 'boleta' then
    if v_doc is not null and v_doc !~ '^\d{8}$' then
      raise exception 'El DNI tiene 8 números. Ej.: 45678912' using errcode = '22023';
    end if;
  else
    if v_doc is null or v_doc !~ '^(10|15|16|17|20)\d{9}$' then
      raise exception 'El RUC tiene 11 números y empieza con 10 o 20. Ej.: 20601234567' using errcode = '22023';
    end if;
    if v_nombre is null or length(v_nombre) < 3 then
      raise exception 'Escribe la razón social de la empresa.' using errcode = '22023';
    end if;
  end if;
  if v_nombre is not null and length(v_nombre) > 150 then
    raise exception 'El nombre es muy largo (máximo 150 letras).' using errcode = '22023';
  end if;
  if v_ped.estado = 'abierto' then
    update public.pedidos set comprobante_tipo = v_tipo, cliente_doc = v_doc, cliente_nombre = v_nombre where id = p_pedido;
  end if;
  return public.cobrar_pedido(p_pedido, p_pagos) || jsonb_build_object('comprobante', v_tipo);
end;
$$;
revoke all on function public.cobrar_con_comprobante(uuid, jsonb, jsonb) from public, anon;
grant execute on function public.cobrar_con_comprobante(uuid, jsonb, jsonb) to authenticated;

-- ---------------------------------------------------------------------
-- 2. Compras: suman al stock y, si el precio cambió, actualizan el costo del insumo.
-- Regla tributaria de siempre: con factura el precio incluye IGV (y se descuenta si el local
-- usa crédito fiscal); compra de mercado sin factura: no se descuenta nada.
-- ---------------------------------------------------------------------
create table public.compras (
  id uuid primary key default gen_random_uuid(),
  restaurante_id uuid not null references public.restaurantes (id) on delete cascade,
  insumo_id uuid not null,
  proveedor_id uuid,
  con_factura boolean not null,
  cantidad numeric(12,3) not null check (cantidad > 0 and cantidad <= 999999),
  precio_total numeric(12,2) not null check (precio_total > 0 and precio_total <= 9999999),
  costo_anterior numeric(14,6),
  costo_nuevo numeric(14,6),
  stock_nuevo numeric(12,3),
  registrado_por_nombre text not null,
  es_ejemplo boolean not null default false,
  creado_en timestamptz not null default now(),
  foreign key (restaurante_id, insumo_id) references public.insumos (restaurante_id, id),
  foreign key (restaurante_id, proveedor_id) references public.proveedores (restaurante_id, id)
);
create index compras_insumo_idx on public.compras (insumo_id, creado_en desc);
create index compras_restaurante_idx on public.compras (restaurante_id, creado_en desc);
alter table public.compras enable row level security;
revoke all on public.compras from anon, authenticated;
grant select on public.compras to authenticated;
create policy compras_lectura on public.compras for select to authenticated
  using (private.tiene_rol(restaurante_id, array['admin', 'soporte']));

-- p_cantidad va en la unidad en que se compra (kg, caja, saco…). p_precio es el total pagado.
create or replace function public.registrar_compra(
  p_restaurante uuid, p_insumo uuid, p_proveedor uuid, p_cantidad numeric, p_precio numeric, p_con_factura boolean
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

  return jsonb_build_object(
    'id', v_id, 'insumo', v_ins.nombre, 'stock', v_ins.stock_actual, 'unidad_uso', v_ins.unidad_uso,
    'costo_antes', v_costo_antes, 'costo_despues', v_costo_despues,
    'subio', v_costo_despues > v_costo_antes, 'bajo', v_costo_despues < v_costo_antes,
    'platos', case when v_costo_despues <> v_costo_antes then v_platos else '[]'::jsonb end);
end;
$$;
revoke all on function public.registrar_compra(uuid, uuid, uuid, numeric, numeric, boolean) from public, anon;
grant execute on function public.registrar_compra(uuid, uuid, uuid, numeric, numeric, boolean) to authenticated;

-- ---------------------------------------------------------------------
-- 3. Simular un día en operación (solo con datos de ejemplo). Usa las mismas funciones del
-- mostrador (precios por canal, costo congelado, comandas), y deja todo marcado como ejemplo.
-- ---------------------------------------------------------------------
create or replace function private.borrar_ventas_ejemplo(p_restaurante uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  -- Lo vendido dentro de una caja de ejemplo también es de la demostración.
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
  delete from public.compras where restaurante_id = p_restaurante and es_ejemplo;
$$;
revoke all on function private.borrar_ventas_ejemplo(uuid) from public, anon, authenticated;

create or replace function public.borrar_simulacion(p_restaurante uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.exigir(p_restaurante, array['admin', 'soporte'], 'Solo el admin puede borrar los datos de ejemplo.');
  perform private.borrar_ventas_ejemplo(p_restaurante);
end;
$$;
revoke all on function public.borrar_simulacion(uuid) from public, anon;
grant execute on function public.borrar_simulacion(uuid) to authenticated;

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
    jsonb_build_object('pedidos', array_length(v_ids, 1), 'mesas', v_mesas), false);
  return jsonb_build_object('pedidos', coalesce(array_length(v_ids, 1), 0), 'mesas', v_mesas,
    'ventas', (select coalesce(sum(total), 0) from public.pedidos where id = any (v_ids)));
end;
$$;
revoke all on function public.simular_dia(uuid) from public, anon;
grant execute on function public.simular_dia(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 4. Delivery propio de ejemplo: el motorizado cuesta S/ 4.00 por pedido (costo de envío asumido),
-- así el Salón queda como el canal que más deja, como pasa en la vida real.
-- ---------------------------------------------------------------------
update public.canales ch set comision_fija = 4.00
  from public.restaurantes r
 where r.id = ch.restaurante_id and r.es_ejemplo and ch.codigo = 'delivery_propio' and ch.comision_fija = 0;
