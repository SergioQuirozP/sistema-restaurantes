-- Sistema unificado · Parte 2: Mostrador (pedidos, cocina y caja).
-- Toda escritura de dinero pasa por funciones de esta migración: revisan el rol, dejan bitácora
-- y guardan el costo real de cada venta en el momento de cobrar (no cambia si mañana sube un insumo).
-- Los impuestos usan la misma tasa de siempre (tasas_impuesto: IGV + IPM del régimen restaurante).

-- ---------------------------------------------------------------------
-- Día de operación: con hora de cierre 04:00, una venta a la 1:00 a. m. cuenta para el día anterior.
-- ---------------------------------------------------------------------
create or replace function private.dia_operacion(p_restaurante uuid, p_momento timestamptz default now())
returns date
language sql
stable
security definer
set search_path = ''
as $$
  select ((p_momento at time zone r.zona_horaria) - r.hora_cierre_dia::interval)::date
  from public.restaurantes r where r.id = p_restaurante
$$;
revoke all on function private.dia_operacion(uuid, timestamptz) from public, anon;
grant execute on function private.dia_operacion(uuid, timestamptz) to authenticated, service_role;

create or replace function public.dia_operacion_actual(p_restaurante uuid)
returns date
language sql
stable
security definer
set search_path = ''
as $$
  select case when private.es_miembro(p_restaurante) then private.dia_operacion(p_restaurante) end
$$;
revoke all on function public.dia_operacion_actual(uuid) from public, anon;
grant execute on function public.dia_operacion_actual(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------
create table public.turnos_caja (
  id uuid primary key default gen_random_uuid(),
  restaurante_id uuid not null references public.restaurantes (id) on delete cascade,
  dia_operacion date not null,
  estado text not null default 'abierto' check (estado in ('abierto', 'cerrado')),
  monto_inicial numeric(12,2) not null check (monto_inicial >= 0 and monto_inicial <= 999999),
  abierto_por uuid,
  abierto_por_nombre text not null,
  abierto_en timestamptz not null default now(),
  cerrado_por_nombre text,
  cerrado_en timestamptz,
  cuadre jsonb,
  notas text check (notas is null or length(notas) <= 300),
  es_ejemplo boolean not null default false,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  unique (restaurante_id, id)
);
create unique index turnos_caja_uno_abierto on public.turnos_caja (restaurante_id) where estado = 'abierto';
create index turnos_caja_dia_idx on public.turnos_caja (restaurante_id, dia_operacion desc);

create table public.movimientos_caja (
  id uuid primary key default gen_random_uuid(),
  restaurante_id uuid not null references public.restaurantes (id) on delete cascade,
  turno_id uuid not null,
  tipo text not null check (tipo in ('ingreso', 'egreso')),
  monto numeric(12,2) not null check (monto > 0 and monto <= 999999),
  motivo text not null check (length(trim(motivo)) between 3 and 200),
  registrado_por_nombre text not null,
  es_ejemplo boolean not null default false,
  creado_en timestamptz not null default now(),
  foreign key (restaurante_id, turno_id) references public.turnos_caja (restaurante_id, id)
);
create index movimientos_caja_turno_idx on public.movimientos_caja (turno_id);

create table public.pedidos (
  id uuid primary key default gen_random_uuid(),
  restaurante_id uuid not null references public.restaurantes (id) on delete cascade,
  dia_operacion date not null,
  numero integer not null check (numero > 0),
  canal_id uuid not null,
  canal_codigo text not null,
  mesa_id uuid,
  estado text not null default 'abierto' check (estado in ('abierto', 'cobrado', 'anulado')),
  nota text check (nota is null or length(nota) <= 200),
  total numeric(12,2) not null default 0,
  turno_id uuid,
  creado_por_nombre text not null,
  creado_en timestamptz not null default now(),
  cobrado_por_nombre text,
  cobrado_en timestamptz,
  anulado_motivo text,
  anulado_por_nombre text,
  anulado_en timestamptz,
  es_ejemplo boolean not null default false,
  actualizado_en timestamptz not null default now(),
  unique (restaurante_id, id),
  unique (restaurante_id, dia_operacion, numero),
  foreign key (restaurante_id, canal_id) references public.canales (restaurante_id, id),
  foreign key (restaurante_id, mesa_id) references public.mesas (restaurante_id, id),
  foreign key (restaurante_id, turno_id) references public.turnos_caja (restaurante_id, id)
);
create index pedidos_abiertos_idx on public.pedidos (restaurante_id, estado) where estado = 'abierto';
create unique index pedidos_mesa_abierta on public.pedidos (mesa_id) where estado = 'abierto' and mesa_id is not null;
create index pedidos_dia_idx on public.pedidos (restaurante_id, dia_operacion);
create index pedidos_turno_idx on public.pedidos (turno_id);

create table public.comandas (
  id uuid primary key default gen_random_uuid(),
  restaurante_id uuid not null references public.restaurantes (id) on delete cascade,
  pedido_id uuid not null,
  estacion_id uuid,
  estado text not null default 'pendiente' check (estado in ('pendiente', 'preparacion', 'listo')),
  creado_en timestamptz not null default now(),
  preparacion_en timestamptz,
  listo_en timestamptz,
  es_ejemplo boolean not null default false,
  unique (restaurante_id, id),
  foreign key (restaurante_id, pedido_id) references public.pedidos (restaurante_id, id),
  foreign key (restaurante_id, estacion_id) references public.estaciones (restaurante_id, id)
);
create index comandas_activas_idx on public.comandas (restaurante_id, estado) where estado <> 'listo';
create index comandas_pedido_idx on public.comandas (pedido_id);

create table public.pedido_items (
  id uuid primary key default gen_random_uuid(),
  restaurante_id uuid not null references public.restaurantes (id) on delete cascade,
  pedido_id uuid not null,
  producto_id uuid not null,
  nombre text not null,
  cantidad integer not null check (cantidad between 1 and 999),
  precio_unitario numeric(12,2) not null check (precio_unitario >= 0),
  subtotal numeric(12,2) not null,
  modificadores jsonb not null default '[]'::jsonb,
  nota text check (nota is null or length(nota) <= 120),
  comanda_id uuid,
  estado text not null default 'activo' check (estado in ('activo', 'anulado')),
  anulado_motivo text,
  anulado_por_nombre text,
  -- Costo real congelado al cobrar (totales de la línea, en soles).
  snap_impuesto numeric(14,6),
  snap_costo_receta numeric(14,6),
  snap_costo_empaque numeric(14,6),
  snap_comision numeric(14,6),
  snap_ganancia numeric(14,6),
  creado_en timestamptz not null default now(),
  es_ejemplo boolean not null default false,
  foreign key (restaurante_id, pedido_id) references public.pedidos (restaurante_id, id),
  foreign key (restaurante_id, producto_id) references public.productos (restaurante_id, id),
  foreign key (restaurante_id, comanda_id) references public.comandas (restaurante_id, id)
);
create index pedido_items_pedido_idx on public.pedido_items (pedido_id);
create index pedido_items_comanda_idx on public.pedido_items (comanda_id);
create index pedido_items_producto_idx on public.pedido_items (producto_id);

create table public.pagos (
  id uuid primary key default gen_random_uuid(),
  restaurante_id uuid not null references public.restaurantes (id) on delete cascade,
  pedido_id uuid not null,
  turno_id uuid not null,
  medio_pago_id uuid not null,
  medio_codigo text not null,
  monto numeric(12,2) not null check (monto > 0),
  recibido numeric(12,2),
  vuelto numeric(12,2) not null default 0,
  codigo_operacion text check (codigo_operacion is null or length(codigo_operacion) <= 40),
  creado_en timestamptz not null default now(),
  es_ejemplo boolean not null default false,
  foreign key (restaurante_id, pedido_id) references public.pedidos (restaurante_id, id),
  foreign key (restaurante_id, turno_id) references public.turnos_caja (restaurante_id, id),
  foreign key (restaurante_id, medio_pago_id) references public.medios_pago (restaurante_id, id)
);
create index pagos_turno_idx on public.pagos (turno_id);
create index pagos_pedido_idx on public.pagos (pedido_id);

-- Lectura: cualquier miembro del local (la cocina y el mozo ven pedidos). Escritura: solo por funciones.
do $$
declare t text;
begin
  foreach t in array array['turnos_caja', 'movimientos_caja', 'pedidos', 'comandas', 'pedido_items', 'pagos'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy %I on public.%I for select to authenticated using (private.es_miembro(restaurante_id))', t || '_lectura', t);
  end loop;
end;
$$;
create trigger actualizado before update on public.turnos_caja for each row execute function private.tocar_actualizado();
create trigger actualizado before update on public.pedidos for each row execute function private.tocar_actualizado();

-- ---------------------------------------------------------------------
-- Ayudantes
-- ---------------------------------------------------------------------
create or replace function private.nombre_operador(p_restaurante uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select ur.nombre_visible from public.usuarios_restaurante ur
                    where ur.restaurante_id = p_restaurante and ur.user_id = auth.uid() and ur.activo limit 1), 'Sistema')
$$;
revoke all on function private.nombre_operador(uuid) from public, anon, authenticated;

create or replace function private.exigir(p_restaurante uuid, p_roles text[], p_mensaje text)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.tiene_rol(p_restaurante, p_roles) then
    raise exception '%', p_mensaje using errcode = '42501';
  end if;
end;
$$;
revoke all on function private.exigir(uuid, text[], text) from public, anon, authenticated;

create or replace function private.recalcular_total(p_pedido uuid)
returns numeric
language sql
security definer
set search_path = ''
as $$
  update public.pedidos p
     set total = coalesce((select sum(i.subtotal) from public.pedido_items i where i.pedido_id = p.id and i.estado = 'activo'), 0)
   where p.id = p_pedido
  returning p.total
$$;
revoke all on function private.recalcular_total(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Caja
-- ---------------------------------------------------------------------
create or replace function public.abrir_turno(p_restaurante uuid, p_monto numeric)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_nombre text := private.nombre_operador(p_restaurante);
begin
  perform private.exigir(p_restaurante, array['admin', 'cajero'], 'Solo el admin o el cajero pueden abrir la caja.');
  if p_monto is null or p_monto < 0 or p_monto > 999999 then
    raise exception 'El monto inicial debe ser cero o más. Ej.: 150.00' using errcode = '22023';
  end if;
  if exists (select 1 from public.turnos_caja where restaurante_id = p_restaurante and estado = 'abierto') then
    raise exception 'La caja ya está abierta.' using errcode = 'P0001';
  end if;
  insert into public.turnos_caja (restaurante_id, dia_operacion, monto_inicial, abierto_por, abierto_por_nombre)
  values (p_restaurante, private.dia_operacion(p_restaurante), round(p_monto, 2), auth.uid(), v_nombre)
  returning id into v_id;
  perform private.escribir_bitacora(p_restaurante, 'abrir_caja', 'turnos_caja', v_id, null,
    jsonb_build_object('monto_inicial', round(p_monto, 2)), false);
  return v_id;
end;
$$;

create or replace function public.movimiento_caja(p_restaurante uuid, p_tipo text, p_monto numeric, p_motivo text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_turno uuid;
  v_id uuid;
begin
  perform private.exigir(p_restaurante, array['admin', 'cajero'], 'Solo el admin o el cajero mueven la caja chica.');
  if p_tipo not in ('ingreso', 'egreso') then raise exception 'Tipo no válido.' using errcode = '22023'; end if;
  if p_monto is null or p_monto <= 0 or p_monto > 999999 then raise exception 'El monto debe ser mayor que cero.' using errcode = '22023'; end if;
  if length(trim(coalesce(p_motivo, ''))) < 3 then raise exception 'Escribe el motivo. Ej.: compra de gas' using errcode = '22023'; end if;
  select id into v_turno from public.turnos_caja where restaurante_id = p_restaurante and estado = 'abierto';
  if v_turno is null then raise exception 'Primero abre la caja.' using errcode = 'P0001'; end if;
  insert into public.movimientos_caja (restaurante_id, turno_id, tipo, monto, motivo, registrado_por_nombre)
  values (p_restaurante, v_turno, p_tipo, round(p_monto, 2), trim(p_motivo), private.nombre_operador(p_restaurante))
  returning id into v_id;
  perform private.escribir_bitacora(p_restaurante, 'movimiento_caja', 'movimientos_caja', v_id, null,
    jsonb_build_object('tipo', p_tipo, 'monto', round(p_monto, 2), 'motivo', trim(p_motivo)), false);
  return v_id;
end;
$$;

-- Lo que debería haber en caja por medio de pago (para el turno abierto o uno cerrado).
create or replace function public.resumen_turno(p_turno uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with t as (
    select * from public.turnos_caja where id = p_turno
      and private.tiene_rol(restaurante_id, array['admin', 'cajero', 'soporte'])
  ),
  medios as (
    select mp.id, mp.codigo, mp.nombre, mp.orden from public.medios_pago mp join t on t.restaurante_id = mp.restaurante_id
    where mp.activo and mp.codigo <> 'liquidacion_app'
  ),
  cobrado as (
    select pg.medio_codigo, sum(pg.monto) as monto, count(distinct pg.pedido_id) as pedidos
    from public.pagos pg join public.pedidos pe on pe.id = pg.pedido_id
    where pg.turno_id = p_turno and pe.estado = 'cobrado'
    group by pg.medio_codigo
  ),
  mov as (
    select coalesce(sum(monto) filter (where tipo = 'ingreso'), 0) as ingresos,
           coalesce(sum(monto) filter (where tipo = 'egreso'), 0) as egresos
    from public.movimientos_caja where turno_id = p_turno
  )
  select jsonb_build_object(
    'turno_id', t.id, 'estado', t.estado, 'dia_operacion', t.dia_operacion,
    'abierto_por', t.abierto_por_nombre, 'abierto_en', t.abierto_en,
    'cerrado_por', t.cerrado_por_nombre, 'cerrado_en', t.cerrado_en,
    'monto_inicial', t.monto_inicial, 'ingresos', mov.ingresos, 'egresos', mov.egresos,
    'ventas', coalesce((select sum(monto) from cobrado), 0),
    'pedidos', coalesce((select count(*) from public.pedidos where turno_id = p_turno and estado = 'cobrado'), 0),
    'anulados', coalesce((select count(*) from public.pedidos where turno_id = p_turno and estado = 'anulado'), 0),
    'medios', (select coalesce(jsonb_agg(jsonb_build_object(
        'codigo', m.codigo, 'nombre', m.nombre,
        'esperado', case when m.codigo = 'efectivo'
                         then t.monto_inicial + mov.ingresos - mov.egresos + coalesce(c.monto, 0)
                         else coalesce(c.monto, 0) end,
        'ventas', coalesce(c.monto, 0),
        'contado', t.cuadre -> 'contado' -> m.codigo
      ) order by m.orden), '[]'::jsonb)
      from medios m left join cobrado c on c.medio_codigo = m.codigo),
    'movimientos', (select coalesce(jsonb_agg(jsonb_build_object('tipo', mc.tipo, 'monto', mc.monto, 'motivo', mc.motivo,
        'por', mc.registrado_por_nombre, 'en', mc.creado_en) order by mc.creado_en), '[]'::jsonb)
      from public.movimientos_caja mc where mc.turno_id = p_turno)
  )
  from t cross join mov
$$;

create or replace function public.cerrar_turno(p_restaurante uuid, p_contado jsonb, p_notas text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_turno uuid;
  v_res jsonb;
  v_contado jsonb := '{}'::jsonb;
  v_dif jsonb := '{}'::jsonb;
  m jsonb;
  v_c numeric;
begin
  perform private.exigir(p_restaurante, array['admin', 'cajero'], 'Solo el admin o el cajero pueden cerrar la caja.');
  select id into v_turno from public.turnos_caja where restaurante_id = p_restaurante and estado = 'abierto' for update;
  if v_turno is null then raise exception 'La caja no está abierta.' using errcode = 'P0001'; end if;
  if exists (select 1 from public.pedidos where restaurante_id = p_restaurante and estado = 'abierto' and total > 0) then
    raise exception 'Hay pedidos sin cobrar. Cóbralos o anúlalos antes de cerrar la caja.' using errcode = 'P0001';
  end if;
  v_res := public.resumen_turno(v_turno);
  for m in select * from jsonb_array_elements(v_res -> 'medios') loop
    v_c := nullif(trim(coalesce(p_contado ->> (m ->> 'codigo'), '')), '')::numeric;
    if v_c is null then v_c := (m ->> 'esperado')::numeric; end if;
    if v_c < 0 then raise exception 'Lo contado no puede ser negativo.' using errcode = '22023'; end if;
    v_contado := v_contado || jsonb_build_object(m ->> 'codigo', round(v_c, 2));
    v_dif := v_dif || jsonb_build_object(m ->> 'codigo', round(v_c - (m ->> 'esperado')::numeric, 2));
  end loop;
  update public.turnos_caja
     set estado = 'cerrado', cerrado_en = now(), cerrado_por_nombre = private.nombre_operador(p_restaurante),
         cuadre = jsonb_build_object('contado', v_contado, 'diferencia', v_dif),
         notas = nullif(trim(coalesce(p_notas, '')), '')
   where id = v_turno;
  perform private.escribir_bitacora(p_restaurante, 'cerrar_caja', 'turnos_caja', v_turno, null,
    jsonb_build_object('contado', v_contado, 'diferencia', v_dif, 'ventas', v_res -> 'ventas'), false);
  return public.resumen_turno(v_turno);
end;
$$;

-- ---------------------------------------------------------------------
-- Pedidos
-- ---------------------------------------------------------------------
create or replace function public.crear_pedido(p_restaurante uuid, p_canal uuid, p_mesa uuid default null, p_nota text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_canal public.canales%rowtype;
  v_dia date := private.dia_operacion(p_restaurante);
  v_num integer;
  v_id uuid;
begin
  perform private.exigir(p_restaurante, array['admin', 'cajero', 'mozo'], 'No tienes permiso para tomar pedidos.');
  select * into v_canal from public.canales where id = p_canal and restaurante_id = p_restaurante and activo;
  if v_canal.id is null then raise exception 'Ese canal no está activo.' using errcode = 'P0002'; end if;
  if p_mesa is not null then
    if not exists (select 1 from public.mesas where id = p_mesa and restaurante_id = p_restaurante and activo) then
      raise exception 'Esa mesa no existe.' using errcode = 'P0002';
    end if;
    select id into v_id from public.pedidos where mesa_id = p_mesa and estado = 'abierto';
    if v_id is not null then
      return (select jsonb_build_object('id', id, 'numero', numero, 'existente', true) from public.pedidos where id = v_id);
    end if;
  end if;
  perform pg_advisory_xact_lock(hashtext('pedido-' || p_restaurante::text));
  select coalesce(max(numero), 0) + 1 into v_num from public.pedidos where restaurante_id = p_restaurante and dia_operacion = v_dia;
  insert into public.pedidos (restaurante_id, dia_operacion, numero, canal_id, canal_codigo, mesa_id, nota, creado_por_nombre)
  values (p_restaurante, v_dia, v_num, p_canal, v_canal.codigo, p_mesa, nullif(trim(coalesce(p_nota, '')), ''), private.nombre_operador(p_restaurante))
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'numero', v_num, 'existente', false);
end;
$$;

create or replace function public.agregar_item(p_pedido uuid, p_producto uuid, p_cantidad integer default 1, p_modificadores uuid[] default '{}', p_nota text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ped public.pedidos%rowtype;
  v_prod public.productos%rowtype;
  v_precio numeric;
  v_extra numeric := 0;
  v_mods jsonb := '[]'::jsonb;
  v_id uuid;
  g record;
begin
  select * into v_ped from public.pedidos where id = p_pedido for update;
  if v_ped.id is null then raise exception 'No encontramos ese pedido.' using errcode = 'P0002'; end if;
  perform private.exigir(v_ped.restaurante_id, array['admin', 'cajero', 'mozo'], 'No tienes permiso para tomar pedidos.');
  if v_ped.estado <> 'abierto' then raise exception 'Este pedido ya está cerrado.' using errcode = 'P0001'; end if;
  if p_cantidad is null or p_cantidad < 1 or p_cantidad > 999 then raise exception 'La cantidad debe ser de 1 a 999.' using errcode = '22023'; end if;
  select * into v_prod from public.productos where id = p_producto and restaurante_id = v_ped.restaurante_id and activo;
  if v_prod.id is null then raise exception 'Ese plato no está en la carta.' using errcode = 'P0002'; end if;
  if v_prod.agotado then raise exception '"%" está agotado.', v_prod.nombre using errcode = 'P0001'; end if;
  if v_prod.canales_visibles is not null and not (v_ped.canal_codigo = any (v_prod.canales_visibles)) then
    raise exception '"%" no se vende en este canal.', v_prod.nombre using errcode = 'P0001';
  end if;
  v_precio := public.precio_vigente(p_producto, v_ped.canal_id, v_ped.dia_operacion);
  if v_precio is null then raise exception '"%" no tiene precio en este canal.', v_prod.nombre using errcode = 'P0001'; end if;

  -- Extras: solo de los grupos del plato, respetando mínimo y máximo de cada grupo.
  for g in
    select gm.id, gm.nombre, gm.minimo, gm.maximo,
           (select count(*) from public.modificadores m where m.grupo_id = gm.id and m.activo and m.id = any (coalesce(p_modificadores, '{}'))) as elegidos
    from public.producto_modificadores pm join public.grupos_modificadores gm on gm.id = pm.grupo_id
    where pm.producto_id = p_producto and pm.activo and gm.activo
  loop
    if g.elegidos < g.minimo then raise exception 'En "%" elige al menos %.', g.nombre, g.minimo using errcode = '22023'; end if;
    if g.elegidos > g.maximo then raise exception 'En "%" puedes elegir hasta %.', g.nombre, g.maximo using errcode = '22023'; end if;
  end loop;
  if exists (
    select 1 from unnest(coalesce(p_modificadores, '{}')) x(id)
    where not exists (
      select 1 from public.modificadores m join public.producto_modificadores pm on pm.grupo_id = m.grupo_id and pm.activo
      where m.id = x.id and m.activo and pm.producto_id = p_producto)
  ) then
    raise exception 'Uno de los extras no es de este plato.' using errcode = '22023';
  end if;
  select coalesce(sum(m.precio_extra), 0),
         coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'nombre', m.nombre, 'precio_extra', m.precio_extra) order by m.orden, m.nombre), '[]'::jsonb)
    into v_extra, v_mods
  from public.modificadores m where m.id = any (coalesce(p_modificadores, '{}'));

  insert into public.pedido_items (restaurante_id, pedido_id, producto_id, nombre, cantidad, precio_unitario, subtotal, modificadores, nota)
  values (v_ped.restaurante_id, p_pedido, p_producto, v_prod.nombre, p_cantidad, v_precio + v_extra, (v_precio + v_extra) * p_cantidad, v_mods,
          nullif(trim(coalesce(p_nota, '')), ''))
  returning id into v_id;
  perform private.recalcular_total(p_pedido);
  return v_id;
end;
$$;

-- Cambiar cantidad de un ítem que aún no fue a cocina (0 lo quita).
create or replace function public.cambiar_cantidad_item(p_item uuid, p_cantidad integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_it public.pedido_items%rowtype;
  v_ped public.pedidos%rowtype;
begin
  select * into v_it from public.pedido_items where id = p_item;
  select * into v_ped from public.pedidos where id = v_it.pedido_id for update;
  if v_ped.id is null then raise exception 'No encontramos ese plato.' using errcode = 'P0002'; end if;
  perform private.exigir(v_ped.restaurante_id, array['admin', 'cajero', 'mozo'], 'No tienes permiso para tomar pedidos.');
  if v_ped.estado <> 'abierto' then raise exception 'Este pedido ya está cerrado.' using errcode = 'P0001'; end if;
  if v_it.comanda_id is not null then raise exception 'Ya se envió a cocina: para quitarlo, anúlalo con un motivo.' using errcode = 'P0001'; end if;
  if p_cantidad is null or p_cantidad < 0 or p_cantidad > 999 then raise exception 'La cantidad debe ser de 0 a 999.' using errcode = '22023'; end if;
  if p_cantidad = 0 then
    delete from public.pedido_items where id = p_item;
  else
    update public.pedido_items set cantidad = p_cantidad, subtotal = precio_unitario * p_cantidad where id = p_item;
  end if;
  perform private.recalcular_total(v_ped.id);
end;
$$;

-- Envía a cocina lo que falta, una comanda por estación (la del plato, o la de su categoría, o la primera).
create or replace function public.enviar_cocina(p_pedido uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ped public.pedidos%rowtype;
  v_n integer := 0;
  r record;
  v_com uuid;
begin
  select * into v_ped from public.pedidos where id = p_pedido for update;
  if v_ped.id is null then raise exception 'No encontramos ese pedido.' using errcode = 'P0002'; end if;
  perform private.exigir(v_ped.restaurante_id, array['admin', 'cajero', 'mozo'], 'No tienes permiso para enviar a cocina.');
  if v_ped.estado = 'anulado' then raise exception 'Este pedido está anulado.' using errcode = 'P0001'; end if;
  for r in
    select coalesce(p.estacion_id, c.estacion_id,
                    (select e.id from public.estaciones e where e.restaurante_id = v_ped.restaurante_id and e.activo order by e.orden, e.nombre limit 1)) as estacion,
           array_agg(i.id) as items
    from public.pedido_items i
    join public.productos p on p.id = i.producto_id
    join public.categorias_carta c on c.id = p.categoria_id
    where i.pedido_id = p_pedido and i.estado = 'activo' and i.comanda_id is null
    group by 1
  loop
    insert into public.comandas (restaurante_id, pedido_id, estacion_id) values (v_ped.restaurante_id, p_pedido, r.estacion) returning id into v_com;
    update public.pedido_items set comanda_id = v_com where id = any (r.items);
    v_n := v_n + 1;
  end loop;
  return v_n;
end;
$$;

create or replace function public.cambiar_estado_comanda(p_comanda uuid, p_estado text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_c public.comandas%rowtype;
begin
  select * into v_c from public.comandas where id = p_comanda for update;
  if v_c.id is null then raise exception 'No encontramos esa comanda.' using errcode = 'P0002'; end if;
  perform private.exigir(v_c.restaurante_id, array['admin', 'cocina'], 'Solo cocina o el admin cambian el estado de una comanda.');
  if p_estado not in ('pendiente', 'preparacion', 'listo') then raise exception 'Estado no válido.' using errcode = '22023'; end if;
  update public.comandas
     set estado = p_estado,
         preparacion_en = case when p_estado = 'preparacion' then coalesce(preparacion_en, now()) when p_estado = 'pendiente' then null else coalesce(preparacion_en, now()) end,
         listo_en = case when p_estado = 'listo' then now() else null end
   where id = p_comanda;
end;
$$;

-- Cobra el pedido: valida los pagos, congela el costo real de cada plato y cierra el pedido.
-- p_pagos: [{"medio": "efectivo", "monto": 20.00, "recibido": 50.00, "codigo": null}, ...]
create or replace function public.cobrar_pedido(p_pedido uuid, p_pagos jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ped public.pedidos%rowtype;
  v_canal public.canales%rowtype;
  v_turno uuid;
  v_total numeric;
  v_suma numeric := 0;
  v_vuelto numeric := 0;
  v_tasa numeric;
  v_com_medio numeric := 0;
  v_fija_restante numeric;
  v_items integer;
  p jsonb;
  v_medio public.medios_pago%rowtype;
  v_monto numeric;
  v_recibido numeric;
  r record;
  v_neto numeric;
  v_receta numeric;
  v_emp numeric;
  v_com numeric;
  v_imp numeric;
  v_k integer := 0;
begin
  select * into v_ped from public.pedidos where id = p_pedido for update;
  if v_ped.id is null then raise exception 'No encontramos ese pedido.' using errcode = 'P0002'; end if;
  perform private.exigir(v_ped.restaurante_id, array['admin', 'cajero'], 'Solo el admin o el cajero pueden cobrar.');
  if v_ped.estado <> 'abierto' then raise exception 'Este pedido ya fue cobrado o anulado.' using errcode = 'P0001'; end if;
  select id into v_turno from public.turnos_caja where restaurante_id = v_ped.restaurante_id and estado = 'abierto';
  if v_turno is null then raise exception 'Primero abre la caja.' using errcode = 'P0001'; end if;
  v_total := private.recalcular_total(p_pedido);
  select count(*) into v_items from public.pedido_items where pedido_id = p_pedido and estado = 'activo';
  if v_items = 0 or v_total <= 0 then raise exception 'El pedido está vacío.' using errcode = 'P0001'; end if;
  if jsonb_typeof(p_pagos) <> 'array' or jsonb_array_length(p_pagos) = 0 or jsonb_array_length(p_pagos) > 6 then
    raise exception 'Indica cómo paga el cliente.' using errcode = '22023';
  end if;

  select * into v_canal from public.canales where id = v_ped.canal_id;
  -- Pagos
  for p in select * from jsonb_array_elements(p_pagos) loop
    select * into v_medio from public.medios_pago where restaurante_id = v_ped.restaurante_id and codigo = p ->> 'medio' and activo;
    if v_medio.id is null then raise exception 'Ese medio de pago no está activo.' using errcode = '22023'; end if;
    v_monto := round((p ->> 'monto')::numeric, 2);
    if v_monto is null or v_monto <= 0 then raise exception 'Cada pago debe ser mayor que cero.' using errcode = '22023'; end if;
    v_recibido := nullif(p ->> 'recibido', '')::numeric;
    if v_medio.codigo = 'efectivo' and v_recibido is not null and v_recibido < v_monto then
      raise exception 'El efectivo recibido es menor que lo que paga.' using errcode = '22023';
    end if;
    if v_medio.requiere_codigo_operacion and length(trim(coalesce(p ->> 'codigo', ''))) = 0 then
      raise exception 'Escribe el código de operación de %.', v_medio.nombre using errcode = '22023';
    end if;
    insert into public.pagos (restaurante_id, pedido_id, turno_id, medio_pago_id, medio_codigo, monto, recibido, vuelto, codigo_operacion)
    values (v_ped.restaurante_id, p_pedido, v_turno, v_medio.id, v_medio.codigo, v_monto,
            case when v_medio.codigo = 'efectivo' then coalesce(round(v_recibido, 2), v_monto) end,
            case when v_medio.codigo = 'efectivo' then coalesce(round(v_recibido, 2), v_monto) - v_monto else 0 end,
            nullif(trim(coalesce(p ->> 'codigo', '')), ''));
    v_suma := v_suma + v_monto;
    v_com_medio := v_com_medio + v_monto * v_medio.comision_pct / 100;
    if v_medio.codigo = 'efectivo' then v_vuelto := v_vuelto + coalesce(round(v_recibido, 2), v_monto) - v_monto; end if;
  end loop;
  if v_suma <> v_total then
    raise exception 'Los pagos suman S/ % y el pedido es S/ %.', to_char(v_suma, 'FM999990.00'), to_char(v_total, 'FM999990.00') using errcode = '22023';
  end if;

  -- Costo real congelado por línea. La comisión fija del canal y la del medio se reparten según el subtotal.
  v_tasa := public.tasa_total_vigente(v_ped.restaurante_id, v_ped.dia_operacion);
  v_fija_restante := coalesce(v_canal.comision_fija, 0);
  for r in
    select i.id, i.producto_id, i.cantidad, i.subtotal,
           array(select (x ->> 'id')::uuid from jsonb_array_elements(i.modificadores) x) as mods
    from public.pedido_items i where i.pedido_id = p_pedido and i.estado = 'activo' order by i.creado_en
  loop
    v_k := v_k + 1;
    v_neto := round(r.subtotal / (1 + v_tasa / 100), 6);
    v_imp := r.subtotal - v_neto;
    v_receta := round(public.costo_producto(r.producto_id, r.mods) * r.cantidad, 6);
    select coalesce(sum(public.costo_componente(pe.insumo_id, null, pe.cantidad, i.unidad_uso)), 0) * r.cantidad into v_emp
    from public.producto_empaques pe join public.insumos i on i.id = pe.insumo_id
    where pe.producto_id = r.producto_id and pe.canal_id = v_ped.canal_id and pe.activo;
    v_com := round(r.subtotal * coalesce(v_canal.comision_pct, 0) / 100 + v_com_medio * r.subtotal / v_total, 6);
    if v_k = v_items then
      v_com := v_com + v_fija_restante;
    else
      v_com := v_com + round(coalesce(v_canal.comision_fija, 0) * r.subtotal / v_total, 6);
      v_fija_restante := v_fija_restante - round(coalesce(v_canal.comision_fija, 0) * r.subtotal / v_total, 6);
    end if;
    update public.pedido_items
       set snap_impuesto = v_imp, snap_costo_receta = v_receta, snap_costo_empaque = round(v_emp, 6), snap_comision = v_com,
           snap_ganancia = round(v_neto - v_receta - v_emp - v_com, 6)
     where id = r.id;
  end loop;

  update public.pedidos
     set estado = 'cobrado', turno_id = v_turno, cobrado_en = now(), cobrado_por_nombre = private.nombre_operador(v_ped.restaurante_id)
   where id = p_pedido;
  -- Lo que no se mandó a cocina, se manda al cobrar (venta de mostrador).
  perform public.enviar_cocina(p_pedido);
  return jsonb_build_object('numero', v_ped.numero, 'total', v_total, 'vuelto', v_vuelto);
end;
$$;

-- Anular un plato ya enviado a cocina o todo un pedido. Motivo obligatorio.
-- Después de cobrar, solo el admin (o con el PIN de un admin, que queda en la bitácora).
create or replace function private.permiso_anular(p_ped public.pedidos, p_pin text, p_que text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_aut jsonb;
begin
  if private.tiene_rol(p_ped.restaurante_id, array['admin']) then
    return private.nombre_operador(p_ped.restaurante_id);
  end if;
  if p_ped.estado = 'cobrado' or not private.tiene_rol(p_ped.restaurante_id, array['cajero', 'mozo']) then
    if coalesce(p_pin, '') = '' then
      raise exception 'Para anular esto se necesita el PIN de un admin.' using errcode = '42501';
    end if;
    v_aut := public.autorizar_admin(p_ped.restaurante_id, p_pin, p_que);
    if not coalesce((v_aut ->> 'ok')::boolean, false) then
      raise exception 'El PIN no es de un admin. No se anuló nada.' using errcode = '42501';
    end if;
    return private.nombre_operador(p_ped.restaurante_id) || ' (autorizó ' || (v_aut ->> 'nombre') || ')';
  end if;
  return private.nombre_operador(p_ped.restaurante_id);
end;
$$;
revoke all on function private.permiso_anular(public.pedidos, text, text) from public, anon, authenticated;

create or replace function public.anular_item(p_item uuid, p_motivo text, p_pin text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_it public.pedido_items%rowtype;
  v_ped public.pedidos%rowtype;
  v_por text;
begin
  select * into v_it from public.pedido_items where id = p_item;
  select * into v_ped from public.pedidos where id = v_it.pedido_id for update;
  if v_ped.id is null then raise exception 'No encontramos ese plato.' using errcode = 'P0002'; end if;
  perform private.exigir(v_ped.restaurante_id, array['admin', 'cajero', 'mozo'], 'No tienes permiso para anular.');
  if v_ped.estado <> 'abierto' then raise exception 'El pedido ya está cerrado: anula el pedido completo.' using errcode = 'P0001'; end if;
  if v_it.estado = 'anulado' then return; end if;
  if length(trim(coalesce(p_motivo, ''))) < 3 then raise exception 'Escribe el motivo de la anulación.' using errcode = '22023'; end if;
  v_por := private.permiso_anular(v_ped, p_pin, format('Anular %s del pedido %s', v_it.nombre, v_ped.numero));
  update public.pedido_items set estado = 'anulado', anulado_motivo = trim(p_motivo), anulado_por_nombre = v_por where id = p_item;
  perform private.recalcular_total(v_ped.id);
  perform private.escribir_bitacora(v_ped.restaurante_id, 'anular_item', 'pedido_items', p_item, null,
    jsonb_build_object('pedido', v_ped.numero, 'plato', v_it.nombre, 'cantidad', v_it.cantidad, 'monto', v_it.subtotal, 'motivo', trim(p_motivo), 'por', v_por), false);
end;
$$;

create or replace function public.anular_pedido(p_pedido uuid, p_motivo text, p_pin text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ped public.pedidos%rowtype;
  v_por text;
begin
  select * into v_ped from public.pedidos where id = p_pedido for update;
  if v_ped.id is null then raise exception 'No encontramos ese pedido.' using errcode = 'P0002'; end if;
  perform private.exigir(v_ped.restaurante_id, array['admin', 'cajero', 'mozo'], 'No tienes permiso para anular.');
  if v_ped.estado = 'anulado' then return; end if;
  if length(trim(coalesce(p_motivo, ''))) < 3 then raise exception 'Escribe el motivo de la anulación.' using errcode = '22023'; end if;
  if v_ped.estado = 'cobrado' and exists (select 1 from public.turnos_caja t where t.id = v_ped.turno_id and t.estado = 'cerrado') then
    raise exception 'La caja de ese pedido ya se cerró: no se puede anular.' using errcode = 'P0001';
  end if;
  v_por := private.permiso_anular(v_ped, p_pin, format('Anular pedido %s (S/ %s)', v_ped.numero, to_char(v_ped.total, 'FM999990.00')));
  update public.pedidos set estado = 'anulado', anulado_motivo = trim(p_motivo), anulado_por_nombre = v_por, anulado_en = now() where id = p_pedido;
  update public.comandas set estado = 'listo', listo_en = coalesce(listo_en, now()) where pedido_id = p_pedido and estado <> 'listo';
  perform private.escribir_bitacora(v_ped.restaurante_id, 'anular_pedido', 'pedidos', p_pedido, null,
    jsonb_build_object('pedido', v_ped.numero, 'monto', v_ped.total, 'estaba', v_ped.estado, 'motivo', trim(p_motivo), 'por', v_por), false);
end;
$$;

-- ---------------------------------------------------------------------
-- Inicio con datos reales: ventas, ganancia real (costo congelado), pedidos, platos y caja.
-- ---------------------------------------------------------------------
create or replace function public.resumen_ventas(p_restaurante uuid, p_desde date, p_hasta date)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with ok as (select private.tiene_rol(p_restaurante, array['admin', 'soporte']) as si),
  pe as (
    select * from public.pedidos
    where restaurante_id = p_restaurante and estado = 'cobrado' and dia_operacion between p_desde and p_hasta and (select si from ok)
  ),
  it as (
    select i.* from public.pedido_items i join pe on pe.id = i.pedido_id where i.estado = 'activo'
  ),
  tu as (
    select id, monto_inicial from public.turnos_caja where restaurante_id = p_restaurante and estado = 'abierto' and (select si from ok)
  )
  select jsonb_build_object(
    'ingresos', coalesce((select sum(total) from pe), 0),
    'ganancia', coalesce((select sum(snap_ganancia) from it), 0),
    'impuestos', coalesce((select sum(snap_impuesto) from it), 0),
    'costo', coalesce((select sum(snap_costo_receta + snap_costo_empaque) from it), 0),
    'comisiones', coalesce((select sum(snap_comision) from it), 0),
    'pedidos', (select count(*) from pe),
    'platos', coalesce((select sum(cantidad) from it), 0),
    'caja', (select jsonb_build_object('abierta', true, 'efectivo',
               (select (m ->> 'esperado')::numeric from jsonb_array_elements(public.resumen_turno(tu.id) -> 'medios') m where m ->> 'codigo' = 'efectivo'))
             from tu),
    'top', (select coalesce(jsonb_agg(x order by x.cantidad desc, x.nombre), '[]'::jsonb) from (
              select it.producto_id, max(it.nombre) as nombre, sum(it.cantidad) as cantidad, sum(it.subtotal) as ingresos, sum(it.snap_ganancia) as ganancia
              from it group by it.producto_id order by sum(it.cantidad) desc, max(it.nombre) limit 5) x),
    'por_canal', (select coalesce(jsonb_agg(x order by x.ingresos desc), '[]'::jsonb) from (
              select ch.nombre as canal, count(*) as pedidos, sum(pe.total) as ingresos
              from pe join public.canales ch on ch.id = pe.canal_id group by ch.nombre) x)
  )
  where (select si from ok)
$$;

-- Permisos de ejecución
do $$
declare f text;
begin
  foreach f in array array[
    'public.abrir_turno(uuid, numeric)', 'public.movimiento_caja(uuid, text, numeric, text)', 'public.resumen_turno(uuid)',
    'public.cerrar_turno(uuid, jsonb, text)', 'public.crear_pedido(uuid, uuid, uuid, text)',
    'public.agregar_item(uuid, uuid, integer, uuid[], text)', 'public.cambiar_cantidad_item(uuid, integer)',
    'public.enviar_cocina(uuid)', 'public.cambiar_estado_comanda(uuid, text)', 'public.cobrar_pedido(uuid, jsonb)',
    'public.anular_item(uuid, text, text)', 'public.anular_pedido(uuid, text, text)', 'public.resumen_ventas(uuid, date, date)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end;
$$;

-- Borrar datos de ejemplo también limpia las ventas de prueba (si el admin lo pide).
create or replace function private.borrar_ventas_ejemplo(p_restaurante uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.pagos where restaurante_id = p_restaurante and pedido_id in (select id from public.pedidos where restaurante_id = p_restaurante and es_ejemplo);
  delete from public.pedido_items where restaurante_id = p_restaurante and pedido_id in (select id from public.pedidos where restaurante_id = p_restaurante and es_ejemplo);
  delete from public.comandas where restaurante_id = p_restaurante and pedido_id in (select id from public.pedidos where restaurante_id = p_restaurante and es_ejemplo);
  delete from public.pedidos where restaurante_id = p_restaurante and es_ejemplo;
$$;
revoke all on function private.borrar_ventas_ejemplo(uuid) from public, anon, authenticated;
