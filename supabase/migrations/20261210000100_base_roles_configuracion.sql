-- =====================================================================
-- Bloque A · Base: restaurantes, roles y PIN, configuración y bitácora.
-- Documento técnico: secciones 3, 5.1 y 5.8.
-- Convenciones: claves uuid, montos numeric(12,2), cantidades numeric(12,3),
-- fechas timestamptz (zona del negocio America/Lima), sin DELETE en tablas de
-- negocio (se usa activo = false), RLS en todas las tablas, es_ejemplo en todo
-- dato de ejemplo.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

-- ---------------------------------------------------------------------
-- Utilidades
-- ---------------------------------------------------------------------

-- Nombre normalizado: minúsculas, sin tildes, sin espacios dobles.
-- Es la clave para reimportar desde Excel sin duplicar.
create or replace function public.normalizar(p_texto text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select regexp_replace(
    trim(translate(lower(coalesce(p_texto, '')), 'áéíóúüàèìòùäëïöâêîôû', 'aeiouuaeiouaeioaeiou')),
    '\s+', ' ', 'g'
  )
$$;

create or replace function private.tocar_actualizado()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.actualizado_en := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- Restaurantes y membresías
-- ---------------------------------------------------------------------

create table public.restaurantes (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (length(trim(nombre)) between 1 and 120),
  razon_social text check (razon_social is null or length(razon_social) <= 200),
  ruc text check (ruc is null or ruc ~ '^\d{11}$'),
  ciudad text check (ciudad is null or length(ciudad) <= 80),
  regimen_tributario text not null default 'mype'
    check (regimen_tributario in ('nuevo_rus', 'rer', 'mype', 'general')),
  usa_credito_fiscal boolean not null default true,
  tasa_igv_compras numeric(5,2) not null default 18.00 check (tasa_igv_compras between 0 and 100),
  tipo text not null default 'comida_rapida'
    check (tipo in ('comida_rapida', 'criollo', 'pasteleria', 'cafeteria', 'bar')),
  modos_atencion text not null default 'ambos' check (modos_atencion in ('mesas', 'mostrador', 'ambos')),
  modo_por_defecto_caja text not null default 'mostrador' check (modo_por_defecto_caja in ('mesas', 'mostrador')),
  zona_horaria text not null default 'America/Lima',
  dias_operacion_mes integer not null default 26 check (dias_operacion_mes between 1 and 31),
  hora_cierre_dia time not null default '04:00',
  es_ejemplo boolean not null default false,
  activo boolean not null default true,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);
comment on column public.restaurantes.hora_cierre_dia is
  'Hora en que termina el día de operación. Con 04:00, una venta a la 1:00 a. m. cuenta para el día anterior.';
comment on column public.restaurantes.tasa_igv_compras is
  'IGV de las compras (18 % general). Se usa para obtener el precio neto de compra si usa crédito fiscal.';

create table public.usuarios_restaurante (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  restaurante_id uuid not null references public.restaurantes (id) on delete cascade,
  rol text not null check (rol in ('admin', 'cajero', 'mozo', 'cocina', 'soporte')),
  nombre_visible text not null check (length(trim(nombre_visible)) between 1 and 60),
  avatar text not null default 'clay-01' check (avatar ~ '^clay-[0-9]{2}$'),
  pin_hash text,
  intentos_fallidos integer not null default 0 check (intentos_fallidos >= 0),
  bloqueado_hasta timestamptz,
  activo boolean not null default true,
  es_ejemplo boolean not null default false,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  unique (user_id, restaurante_id),
  unique (restaurante_id, id)
);
create index usuarios_restaurante_user_idx on public.usuarios_restaurante (user_id, restaurante_id) where activo;

-- ---------------------------------------------------------------------
-- Funciones auxiliares de RLS (stable, security definer, search_path fijo)
-- ---------------------------------------------------------------------

create or replace function private.es_miembro(p_restaurante uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.usuarios_restaurante ur
    join public.restaurantes r on r.id = ur.restaurante_id
    where ur.restaurante_id = p_restaurante
      and ur.user_id = (select auth.uid())
      and ur.activo
      and r.activo
  )
$$;

create or replace function private.tiene_rol(p_restaurante uuid, p_roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.usuarios_restaurante ur
    join public.restaurantes r on r.id = ur.restaurante_id
    where ur.restaurante_id = p_restaurante
      and ur.user_id = (select auth.uid())
      and ur.activo
      and r.activo
      and ur.rol = any (p_roles)
  )
$$;

create or replace function private.rol_actual(p_restaurante uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select ur.rol
  from public.usuarios_restaurante ur
  where ur.restaurante_id = p_restaurante
    and ur.user_id = (select auth.uid())
    and ur.activo
  limit 1
$$;

revoke all on function private.es_miembro(uuid) from public, anon;
revoke all on function private.tiene_rol(uuid, text[]) from public, anon;
revoke all on function private.rol_actual(uuid) from public, anon;
grant execute on function private.es_miembro(uuid) to authenticated, service_role;
grant execute on function private.tiene_rol(uuid, text[]) to authenticated, service_role;
grant execute on function private.rol_actual(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------
-- Bitácora (solo inserción, sin UPDATE ni DELETE para nadie)
-- ---------------------------------------------------------------------

create table public.bitacora (
  id uuid primary key default gen_random_uuid(),
  restaurante_id uuid,                 -- sin FK: la bitácora sobrevive a todo
  user_id uuid,
  usuario_nombre text not null default 'Sistema',
  rol text,
  accion text not null,
  tabla text,
  registro_id uuid,
  antes jsonb,
  despues jsonb,
  motivo text,
  dispositivo text,
  es_ejemplo boolean not null default false,
  creado_en timestamptz not null default now()
);
create index bitacora_restaurante_fecha_idx on public.bitacora (restaurante_id, creado_en desc);
create index bitacora_registro_idx on public.bitacora (registro_id);

create or replace function private.bitacora_inmutable()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'La bitácora no se puede modificar ni borrar.' using errcode = '42501';
end;
$$;

create trigger bitacora_sin_cambios
  before update or delete on public.bitacora
  for each row execute function private.bitacora_inmutable();
create trigger bitacora_sin_vaciar
  before truncate on public.bitacora
  for each statement execute function private.bitacora_inmutable();

alter table public.bitacora enable row level security;
revoke all on public.bitacora from anon, authenticated, service_role;
grant select on public.bitacora to authenticated;
create policy bitacora_lectura on public.bitacora
  for select to authenticated
  using (private.tiene_rol(restaurante_id, array['admin', 'soporte']));

-- Escribe una fila en la bitácora con el usuario y rol actuales.
create or replace function private.escribir_bitacora(
  p_restaurante uuid,
  p_accion text,
  p_tabla text,
  p_registro uuid,
  p_antes jsonb,
  p_despues jsonb,
  p_es_ejemplo boolean default false
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_nombre text;
  v_rol text;
begin
  if v_uid is not null then
    select ur.nombre_visible, ur.rol into v_nombre, v_rol
    from public.usuarios_restaurante ur
    where ur.user_id = v_uid and ur.restaurante_id = p_restaurante
    limit 1;
  end if;

  insert into public.bitacora (
    restaurante_id, user_id, usuario_nombre, rol, accion, tabla, registro_id,
    antes, despues, motivo, dispositivo, es_ejemplo
  ) values (
    p_restaurante, v_uid, coalesce(v_nombre, case when v_uid is null then 'Sistema' else 'Usuario externo' end),
    v_rol, p_accion, p_tabla, p_registro, p_antes, p_despues,
    nullif(trim(current_setting('app.motivo', true)), ''),
    nullif(trim(current_setting('app.dispositivo', true)), ''),
    coalesce(p_es_ejemplo, false)
  );
end;
$$;
revoke all on function private.escribir_bitacora(uuid, text, text, uuid, jsonb, jsonb, boolean) from public, anon, authenticated;

-- Trigger genérico: registra crear / editar / desactivar / reactivar con el antes y el después.
-- En una edición guarda solo los campos que cambiaron (más el nombre, para describirla).
create or replace function private.registrar_bitacora()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ocultos text[] := array['pin_hash', 'actualizado_en', 'creado_en', 'nombre_normalizado', 'intentos_fallidos', 'bloqueado_hasta'];
  v_old jsonb;
  v_new jsonb;
  v_antes jsonb := '{}'::jsonb;
  v_despues jsonb := '{}'::jsonb;
  v_clave text;
  v_accion text;
  v_rid uuid;
  v_id uuid;
  v_ejemplo boolean;
begin
  if tg_op = 'INSERT' then
    v_new := to_jsonb(new) - v_ocultos;
    v_despues := v_new;
    v_accion := 'crear';
  elsif tg_op = 'UPDATE' then
    v_old := to_jsonb(old) - v_ocultos;
    v_new := to_jsonb(new) - v_ocultos;
    if v_old = v_new then
      return new;
    end if;
    for v_clave in select jsonb_object_keys(v_new) loop
      if (v_old -> v_clave) is distinct from (v_new -> v_clave) then
        v_antes := v_antes || jsonb_build_object(v_clave, v_old -> v_clave);
        v_despues := v_despues || jsonb_build_object(v_clave, v_new -> v_clave);
      end if;
    end loop;
    if v_new ? 'nombre' then
      v_antes := v_antes || jsonb_build_object('nombre', v_old -> 'nombre');
      v_despues := v_despues || jsonb_build_object('nombre', v_new -> 'nombre');
    end if;
    if v_new ? 'nombre_visible' then
      v_despues := v_despues || jsonb_build_object('nombre_visible', v_new -> 'nombre_visible');
    end if;
    v_accion := case
      when (v_old ->> 'activo')::boolean is true and (v_new ->> 'activo')::boolean is false then 'desactivar'
      when (v_old ->> 'activo')::boolean is false and (v_new ->> 'activo')::boolean is true then 'reactivar'
      else 'editar'
    end;
  else
    v_old := to_jsonb(old) - v_ocultos;
    v_antes := v_old;
    v_accion := 'borrar';
  end if;

  v_id := coalesce(v_new ->> 'id', v_old ->> 'id')::uuid;
  if tg_table_name = 'restaurantes' then
    v_rid := v_id;
  else
    v_rid := coalesce(v_new ->> 'restaurante_id', v_old ->> 'restaurante_id')::uuid;
  end if;
  v_ejemplo := coalesce((v_new ->> 'es_ejemplo')::boolean, (v_old ->> 'es_ejemplo')::boolean, false);

  perform private.escribir_bitacora(
    v_rid, v_accion, tg_table_name, v_id,
    case when v_accion = 'crear' then null else v_antes end,
    case when v_accion = 'borrar' then null else v_despues end,
    v_ejemplo
  );
  return coalesce(new, old);
end;
$$;
revoke all on function private.registrar_bitacora() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Ayudante para configurar seguridad, bitácora y fecha de actualización
-- de cada tabla de negocio de forma uniforme.
--   p_lectura   : roles que pueden leer (null = cualquier miembro activo)
--   p_escritura : roles que pueden crear y editar
-- Nadie puede borrar con DELETE: se desactiva con activo = false.
-- ---------------------------------------------------------------------
create or replace function private.configurar_tabla(
  p_tabla text,
  p_lectura text[],
  p_escritura text[],
  p_bitacora boolean default true
)
returns void
language plpgsql
set search_path = ''
as $$
begin
  execute format('alter table public.%I enable row level security', p_tabla);
  execute format('revoke all on public.%I from anon', p_tabla);
  execute format('revoke delete, truncate on public.%I from authenticated', p_tabla);
  execute format('grant select, insert, update on public.%I to authenticated', p_tabla);

  if p_lectura is null then
    execute format(
      'create policy %I on public.%I for select to authenticated using (private.es_miembro(restaurante_id))',
      p_tabla || '_lectura', p_tabla);
  else
    execute format(
      'create policy %I on public.%I for select to authenticated using (private.tiene_rol(restaurante_id, %L::text[]))',
      p_tabla || '_lectura', p_tabla, p_escritura || p_lectura);
  end if;

  execute format(
    'create policy %I on public.%I for insert to authenticated with check (private.tiene_rol(restaurante_id, %L::text[]))',
    p_tabla || '_crear', p_tabla, p_escritura);
  execute format(
    'create policy %I on public.%I for update to authenticated using (private.tiene_rol(restaurante_id, %L::text[])) with check (private.tiene_rol(restaurante_id, %L::text[]))',
    p_tabla || '_editar', p_tabla, p_escritura, p_escritura);

  if p_bitacora then
    execute format(
      'create trigger bitacora after insert or update on public.%I for each row execute function private.registrar_bitacora()',
      p_tabla);
  end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = p_tabla and column_name = 'actualizado_en'
  ) then
    execute format(
      'create trigger actualizado before update on public.%I for each row execute function private.tocar_actualizado()',
      p_tabla);
  end if;
end;
$$;
revoke all on function private.configurar_tabla(text, text[], text[], boolean) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Seguridad de restaurantes y usuarios_restaurante
-- ---------------------------------------------------------------------

alter table public.restaurantes enable row level security;
revoke all on public.restaurantes from anon;
revoke delete, truncate, insert on public.restaurantes from authenticated;
grant select, update on public.restaurantes to authenticated;
create policy restaurantes_lectura on public.restaurantes
  for select to authenticated using (private.es_miembro(id));
create policy restaurantes_editar on public.restaurantes
  for update to authenticated
  using (private.tiene_rol(id, array['admin', 'soporte']))
  with check (private.tiene_rol(id, array['admin', 'soporte']));
create trigger bitacora after insert or update on public.restaurantes
  for each row execute function private.registrar_bitacora();
create trigger actualizado before update on public.restaurantes
  for each row execute function private.tocar_actualizado();

alter table public.usuarios_restaurante enable row level security;
revoke all on public.usuarios_restaurante from anon, authenticated;
-- El hash del PIN y los intentos nunca son visibles ni editables por la API: solo por funciones.
grant select (id, user_id, restaurante_id, rol, nombre_visible, avatar, bloqueado_hasta, activo, es_ejemplo, creado_en, actualizado_en)
  on public.usuarios_restaurante to authenticated;
grant insert (user_id, restaurante_id, rol, nombre_visible, avatar, activo, es_ejemplo)
  on public.usuarios_restaurante to authenticated;
grant update (rol, nombre_visible, avatar, activo)
  on public.usuarios_restaurante to authenticated;
create policy usuarios_lectura on public.usuarios_restaurante
  for select to authenticated
  using (user_id = (select auth.uid()) or private.es_miembro(restaurante_id));
create policy usuarios_crear on public.usuarios_restaurante
  for insert to authenticated
  with check (private.tiene_rol(restaurante_id, array['admin', 'soporte']));
create policy usuarios_editar on public.usuarios_restaurante
  for update to authenticated
  using (private.tiene_rol(restaurante_id, array['admin', 'soporte']))
  with check (private.tiene_rol(restaurante_id, array['admin', 'soporte']));
create trigger bitacora after insert or update on public.usuarios_restaurante
  for each row execute function private.registrar_bitacora();
create trigger actualizado before update on public.usuarios_restaurante
  for each row execute function private.tocar_actualizado();

-- Solo el soporte de Luvio puede dar o quitar el rol soporte.
create or replace function private.validar_rol_soporte()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    return new; -- procesos del sistema (semillas, administración)
  end if;
  if (new.rol = 'soporte' and (tg_op = 'INSERT' or old.rol <> 'soporte'))
     or (tg_op = 'UPDATE' and old.rol = 'soporte' and new.rol <> 'soporte') then
    if not private.tiene_rol(new.restaurante_id, array['soporte']) then
      raise exception 'Solo el soporte de Luvio puede asignar o quitar el rol soporte.' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;
create trigger validar_rol_soporte before insert or update on public.usuarios_restaurante
  for each row execute function private.validar_rol_soporte();

-- ---------------------------------------------------------------------
-- Configuración (sección 5.1)
-- ---------------------------------------------------------------------

create table public.tasas_impuesto (
  id uuid primary key default gen_random_uuid(),
  restaurante_id uuid not null references public.restaurantes (id) on delete cascade,
  nombre text not null check (length(trim(nombre)) between 1 and 80),
  tasa_igv numeric(5,2) not null check (tasa_igv between 0 and 100),
  tasa_ipm numeric(5,2) not null default 0 check (tasa_ipm between 0 and 100),
  vigente_desde date not null,
  vigente_hasta date,
  por_confirmar boolean not null default true,
  activo boolean not null default true,
  es_ejemplo boolean not null default false,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  check (vigente_hasta is null or vigente_hasta >= vigente_desde)
);
create index tasas_impuesto_vigencia_idx on public.tasas_impuesto (restaurante_id, vigente_desde desc) where activo;
comment on column public.tasas_impuesto.por_confirmar is 'Aviso "Confirma esta tasa con tu contador" mientras sea true.';

create table public.medios_pago (
  id uuid primary key default gen_random_uuid(),
  restaurante_id uuid not null references public.restaurantes (id) on delete cascade,
  codigo text not null check (codigo in ('efectivo', 'yape', 'plin', 'tarjeta', 'transferencia', 'liquidacion_app')),
  nombre text not null check (length(trim(nombre)) between 1 and 60),
  comision_pct numeric(5,2) not null default 0 check (comision_pct between 0 and 100),
  requiere_codigo_operacion boolean not null default false,
  orden integer not null default 0,
  activo boolean not null default true,
  es_ejemplo boolean not null default false,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  unique (restaurante_id, codigo),
  unique (restaurante_id, id)
);

create table public.canales (
  id uuid primary key default gen_random_uuid(),
  restaurante_id uuid not null references public.restaurantes (id) on delete cascade,
  codigo text not null check (codigo in ('salon', 'mostrador', 'para_llevar', 'delivery_propio', 'pedidosya', 'rappi')),
  nombre text not null check (length(trim(nombre)) between 1 and 60),
  comision_pct numeric(5,2) not null default 0 check (comision_pct between 0 and 100),
  comision_fija numeric(12,2) not null default 0 check (comision_fija >= 0),
  entra_a_caja_fisica boolean not null default true,
  medio_pago_referencia_id uuid,
  por_confirmar boolean not null default false,
  orden integer not null default 0,
  activo boolean not null default true,
  es_ejemplo boolean not null default false,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  unique (restaurante_id, codigo),
  unique (restaurante_id, id),
  foreign key (restaurante_id, medio_pago_referencia_id) references public.medios_pago (restaurante_id, id)
);
comment on column public.canales.medio_pago_referencia_id is
  'Medio de pago cuya comisión se usa en el análisis de margen por producto (efectivo en salón; liquidacion_app en PedidosYa y Rappi).';

create table public.estaciones (
  id uuid primary key default gen_random_uuid(),
  restaurante_id uuid not null references public.restaurantes (id) on delete cascade,
  nombre text not null check (length(trim(nombre)) between 1 and 60),
  orden integer not null default 0,
  ticketera_nombre text check (ticketera_nombre is null or length(ticketera_nombre) <= 60),
  ticketera_conexion text check (ticketera_conexion is null or ticketera_conexion in ('red', 'usb')),
  ticketera_ip text check (ticketera_ip is null or ticketera_ip ~ '^\d{1,3}(\.\d{1,3}){3}(:\d{1,5})?$'),
  activo boolean not null default true,
  es_ejemplo boolean not null default false,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  unique (restaurante_id, id)
);

create table public.zonas (
  id uuid primary key default gen_random_uuid(),
  restaurante_id uuid not null references public.restaurantes (id) on delete cascade,
  nombre text not null check (length(trim(nombre)) between 1 and 60),
  nombre_normalizado text generated always as (public.normalizar(nombre)) stored,
  orden integer not null default 0,
  activo boolean not null default true,
  es_ejemplo boolean not null default false,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  unique (restaurante_id, id)
);
create unique index zonas_nombre_unico on public.zonas (restaurante_id, nombre_normalizado) where activo;

create table public.mesas (
  id uuid primary key default gen_random_uuid(),
  restaurante_id uuid not null references public.restaurantes (id) on delete cascade,
  zona_id uuid not null,
  numero text not null check (length(trim(numero)) between 1 and 10),
  capacidad integer not null default 4 check (capacidad between 1 and 50),
  pos_x integer not null default 0 check (pos_x between 0 and 39),
  pos_y integer not null default 0 check (pos_y between 0 and 39),
  forma text not null default 'cuadrada' check (forma in ('cuadrada', 'redonda')),
  activo boolean not null default true,
  es_ejemplo boolean not null default false,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  unique (restaurante_id, id),
  foreign key (restaurante_id, zona_id) references public.zonas (restaurante_id, id)
);
create unique index mesas_numero_unico on public.mesas (restaurante_id, lower(numero)) where activo;
create index mesas_zona_idx on public.mesas (zona_id);

create table public.motivos (
  id uuid primary key default gen_random_uuid(),
  restaurante_id uuid not null references public.restaurantes (id) on delete cascade,
  tipo text not null check (tipo in ('anulacion', 'merma', 'cortesia', 'descuento', 'ajuste')),
  texto text not null check (length(trim(texto)) between 1 and 120),
  orden integer not null default 0,
  activo boolean not null default true,
  es_ejemplo boolean not null default false,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);
create index motivos_tipo_idx on public.motivos (restaurante_id, tipo) where activo;

create table public.umbrales (
  id uuid primary key default gen_random_uuid(),
  restaurante_id uuid not null unique references public.restaurantes (id) on delete cascade,
  food_cost_max_pct numeric(5,2) not null default 35 check (food_cost_max_pct between 1 and 100),
  cocina_alerta_ambar_min integer not null default 15 check (cocina_alerta_ambar_min between 1 and 240),
  cocina_alerta_rojo_min integer not null default 25 check (cocina_alerta_rojo_min between 1 and 240),
  dias_sin_rotacion integer not null default 7 check (dias_sin_rotacion between 1 and 365),
  subida_costo_insumo_pct numeric(5,2) not null default 10 check (subida_costo_insumo_pct between 0 and 1000),
  es_ejemplo boolean not null default false,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  check (cocina_alerta_rojo_min > cocina_alerta_ambar_min)
);

-- cargos_adicionales.insumo_id recibe su llave foránea en la migración de carta.
create table public.cargos_adicionales (
  id uuid primary key default gen_random_uuid(),
  restaurante_id uuid not null references public.restaurantes (id) on delete cascade,
  nombre text not null check (length(trim(nombre)) between 1 and 60),
  precio_defecto numeric(12,2) not null default 0 check (precio_defecto >= 0),
  editable boolean not null default true,
  insumo_id uuid,
  cantidad_insumo numeric(12,3) check (cantidad_insumo is null or cantidad_insumo > 0),
  activo boolean not null default true,
  es_ejemplo boolean not null default false,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  unique (restaurante_id, id),
  check ((insumo_id is null) = (cantidad_insumo is null))
);

-- Permisos según la matriz de la sección 3:
-- configuración, usuarios y umbrales → admin y soporte.
select private.configurar_tabla('tasas_impuesto', array['cajero'], array['admin', 'soporte']);
select private.configurar_tabla('medios_pago', null, array['admin', 'soporte']);
select private.configurar_tabla('canales', null, array['admin', 'soporte']);
select private.configurar_tabla('estaciones', null, array['admin', 'soporte']);
select private.configurar_tabla('zonas', null, array['admin', 'soporte']);
select private.configurar_tabla('mesas', null, array['admin', 'soporte']);
select private.configurar_tabla('motivos', null, array['admin', 'soporte']);
select private.configurar_tabla('umbrales', null, array['admin', 'soporte']);
select private.configurar_tabla('cargos_adicionales', null, array['admin', 'soporte']);

-- ---------------------------------------------------------------------
-- Valores iniciales de cada restaurante nuevo
-- ---------------------------------------------------------------------
create or replace function private.inicializar_restaurante()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ej boolean := new.es_ejemplo;
  v_efectivo uuid;
  v_app uuid;
begin
  insert into public.medios_pago (restaurante_id, codigo, nombre, comision_pct, requiere_codigo_operacion, orden, es_ejemplo) values
    (new.id, 'efectivo', 'Efectivo', 0, false, 1, v_ej),
    (new.id, 'yape', 'Yape', 0, true, 2, v_ej),
    (new.id, 'plin', 'Plin', 0, true, 3, v_ej),
    (new.id, 'tarjeta', 'Tarjeta', 3.44, false, 4, v_ej),
    (new.id, 'transferencia', 'Transferencia', 0, false, 5, v_ej),
    (new.id, 'liquidacion_app', 'Liquidación de app', 0, false, 6, v_ej);

  select id into v_efectivo from public.medios_pago where restaurante_id = new.id and codigo = 'efectivo';
  select id into v_app from public.medios_pago where restaurante_id = new.id and codigo = 'liquidacion_app';

  -- Las comisiones de PedidosYa y Rappi quedan "por confirmar" hasta tener el contrato del cliente.
  insert into public.canales (restaurante_id, codigo, nombre, comision_pct, comision_fija, entra_a_caja_fisica, medio_pago_referencia_id, por_confirmar, orden, es_ejemplo) values
    (new.id, 'salon', 'Salón', 0, 0, true, v_efectivo, false, 1, v_ej),
    (new.id, 'mostrador', 'Mostrador', 0, 0, true, v_efectivo, false, 2, v_ej),
    (new.id, 'para_llevar', 'Para llevar', 0, 0, true, v_efectivo, false, 3, v_ej),
    (new.id, 'delivery_propio', 'Delivery propio', 0, 0, true, v_efectivo, false, 4, v_ej),
    (new.id, 'pedidosya', 'PedidosYa', 28, 0, false, v_app, true, 5, v_ej),
    (new.id, 'rappi', 'Rappi', 30, 0, false, v_app, true, 6, v_ej);

  insert into public.umbrales (restaurante_id, es_ejemplo) values (new.id, v_ej);

  insert into public.estaciones (restaurante_id, nombre, orden, es_ejemplo) values
    (new.id, 'Cocina caliente', 1, v_ej),
    (new.id, 'Cocina fría', 2, v_ej),
    (new.id, 'Barra', 3, v_ej);

  insert into public.motivos (restaurante_id, tipo, texto, orden, es_ejemplo) values
    (new.id, 'anulacion', 'El cliente se arrepintió', 1, v_ej),
    (new.id, 'anulacion', 'Error al tomar el pedido', 2, v_ej),
    (new.id, 'anulacion', 'Demora en cocina', 3, v_ej),
    (new.id, 'anulacion', 'Producto agotado', 4, v_ej),
    (new.id, 'merma', 'Se quemó', 1, v_ej),
    (new.id, 'merma', 'Se cayó', 2, v_ej),
    (new.id, 'merma', 'Se malogró o venció', 3, v_ej),
    (new.id, 'merma', 'Devolución del cliente', 4, v_ej),
    (new.id, 'cortesia', 'Cliente frecuente', 1, v_ej),
    (new.id, 'cortesia', 'Compensación por demora', 2, v_ej),
    (new.id, 'cortesia', 'Degustación', 3, v_ej),
    (new.id, 'descuento', 'Promoción vigente', 1, v_ej),
    (new.id, 'descuento', 'Convenio o empresa', 2, v_ej),
    (new.id, 'descuento', 'Reclamo del cliente', 3, v_ej),
    (new.id, 'ajuste', 'Conteo de inventario', 1, v_ej),
    (new.id, 'ajuste', 'Corrección de un registro', 2, v_ej);

  -- Tasas de referencia (Ley 31556 modificada por la Ley 32219). Deben confirmarse con el contador.
  insert into public.tasas_impuesto (restaurante_id, nombre, tasa_igv, tasa_ipm, vigente_desde, vigente_hasta, por_confirmar, es_ejemplo) values
    (new.id, 'MYPE restaurantes 2026', 8.00, 2.50, date '2026-01-01', date '2026-12-31', true, v_ej),
    (new.id, 'MYPE restaurantes 2027', 12.00, 3.00, date '2027-01-01', null, true, v_ej);

  return new;
end;
$$;
revoke all on function private.inicializar_restaurante() from public, anon, authenticated;
create trigger inicializar after insert on public.restaurantes
  for each row execute function private.inicializar_restaurante();

-- ---------------------------------------------------------------------
-- PIN de 4 dígitos (hash bcrypt con pgcrypto). Verificación solo en el servidor.
-- 5 intentos fallidos bloquean el PIN 5 minutos.
-- ---------------------------------------------------------------------

create or replace function public.establecer_pin(p_usuario_restaurante uuid, p_pin text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_fila public.usuarios_restaurante%rowtype;
begin
  if p_pin is null or p_pin !~ '^\d{4}$' then
    raise exception 'El PIN debe tener exactamente 4 dígitos.' using errcode = '22023';
  end if;
  select * into v_fila from public.usuarios_restaurante where id = p_usuario_restaurante;
  if not found then
    raise exception 'No encontramos a esa persona.' using errcode = 'P0002';
  end if;
  if not (v_fila.user_id = auth.uid() or private.tiene_rol(v_fila.restaurante_id, array['admin', 'soporte'])) then
    raise exception 'No tienes permiso para cambiar este PIN.' using errcode = '42501';
  end if;
  update public.usuarios_restaurante
     set pin_hash = extensions.crypt(p_pin, extensions.gen_salt('bf', 8)),
         intentos_fallidos = 0,
         bloqueado_hasta = null
   where id = p_usuario_restaurante;
  perform private.escribir_bitacora(v_fila.restaurante_id, 'cambiar_pin', 'usuarios_restaurante', v_fila.id,
    null, jsonb_build_object('nombre_visible', v_fila.nombre_visible), v_fila.es_ejemplo);
end;
$$;

create or replace function public.verificar_pin(p_usuario_restaurante uuid, p_pin text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_fila public.usuarios_restaurante%rowtype;
  v_intentos integer;
begin
  select * into v_fila from public.usuarios_restaurante where id = p_usuario_restaurante and activo;
  if not found or not private.es_miembro(v_fila.restaurante_id) then
    return jsonb_build_object('ok', false, 'motivo', 'no_encontrado');
  end if;
  if v_fila.bloqueado_hasta is not null and v_fila.bloqueado_hasta > now() then
    return jsonb_build_object('ok', false, 'motivo', 'bloqueado', 'bloqueado_hasta', v_fila.bloqueado_hasta);
  end if;
  if v_fila.pin_hash is null then
    return jsonb_build_object('ok', false, 'motivo', 'sin_pin');
  end if;
  if p_pin ~ '^\d{4}$' and extensions.crypt(p_pin, v_fila.pin_hash) = v_fila.pin_hash then
    update public.usuarios_restaurante set intentos_fallidos = 0, bloqueado_hasta = null where id = v_fila.id;
    return jsonb_build_object('ok', true, 'usuario_restaurante_id', v_fila.id, 'user_id', v_fila.user_id,
      'rol', v_fila.rol, 'nombre', v_fila.nombre_visible, 'restaurante_id', v_fila.restaurante_id);
  end if;

  v_intentos := v_fila.intentos_fallidos + 1;
  if v_intentos >= 5 then
    update public.usuarios_restaurante
       set intentos_fallidos = 0, bloqueado_hasta = now() + interval '5 minutes'
     where id = v_fila.id;
    perform private.escribir_bitacora(v_fila.restaurante_id, 'pin_bloqueado', 'usuarios_restaurante', v_fila.id,
      null, jsonb_build_object('nombre_visible', v_fila.nombre_visible), v_fila.es_ejemplo);
    return jsonb_build_object('ok', false, 'motivo', 'bloqueado', 'bloqueado_hasta', now() + interval '5 minutes');
  end if;
  update public.usuarios_restaurante set intentos_fallidos = v_intentos where id = v_fila.id;
  return jsonb_build_object('ok', false, 'motivo', 'incorrecto', 'intentos_restantes', 5 - v_intentos);
end;
$$;

-- Bloqueo del patrón "autorización del admin" por restaurante (para que no se pueda adivinar un PIN de admin).
create table private.bloqueos_autorizacion (
  restaurante_id uuid primary key references public.restaurantes (id) on delete cascade,
  intentos_fallidos integer not null default 0,
  bloqueado_hasta timestamptz
);

-- Autorización del admin: la acción se detiene hasta que un admin ingresa su PIN en el mismo
-- dispositivo. Devuelve quién autorizó. Rechaza cualquier PIN que no sea de un admin activo.
create or replace function public.autorizar_admin(p_restaurante uuid, p_pin text, p_accion text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin public.usuarios_restaurante%rowtype;
  v_bloqueo private.bloqueos_autorizacion%rowtype;
  v_intentos integer;
begin
  if not private.es_miembro(p_restaurante) then
    return jsonb_build_object('ok', false, 'motivo', 'no_miembro');
  end if;

  select * into v_bloqueo from private.bloqueos_autorizacion where restaurante_id = p_restaurante;
  if found and v_bloqueo.bloqueado_hasta is not null and v_bloqueo.bloqueado_hasta > now() then
    return jsonb_build_object('ok', false, 'motivo', 'bloqueado', 'bloqueado_hasta', v_bloqueo.bloqueado_hasta);
  end if;

  if p_pin ~ '^\d{4}$' then
    select ur.* into v_admin
    from public.usuarios_restaurante ur
    where ur.restaurante_id = p_restaurante
      and ur.rol = 'admin'
      and ur.activo
      and ur.pin_hash is not null
      and (ur.bloqueado_hasta is null or ur.bloqueado_hasta <= now())
      and extensions.crypt(p_pin, ur.pin_hash) = ur.pin_hash
    limit 1;
  end if;

  if v_admin.id is not null then
    insert into private.bloqueos_autorizacion (restaurante_id, intentos_fallidos, bloqueado_hasta)
    values (p_restaurante, 0, null)
    on conflict (restaurante_id) do update set intentos_fallidos = 0, bloqueado_hasta = null;
    perform private.escribir_bitacora(p_restaurante, 'autorizacion_admin', null, v_admin.id, null,
      jsonb_build_object('autorizado_por', v_admin.nombre_visible, 'accion', coalesce(p_accion, 'sin detalle')),
      v_admin.es_ejemplo);
    return jsonb_build_object('ok', true, 'usuario_restaurante_id', v_admin.id, 'user_id', v_admin.user_id,
      'nombre', v_admin.nombre_visible);
  end if;

  v_intentos := coalesce(v_bloqueo.intentos_fallidos, 0) + 1;
  insert into private.bloqueos_autorizacion (restaurante_id, intentos_fallidos, bloqueado_hasta)
  values (p_restaurante,
          case when v_intentos >= 5 then 0 else v_intentos end,
          case when v_intentos >= 5 then now() + interval '5 minutes' end)
  on conflict (restaurante_id) do update
    set intentos_fallidos = excluded.intentos_fallidos, bloqueado_hasta = excluded.bloqueado_hasta;
  perform private.escribir_bitacora(p_restaurante, 'autorizacion_rechazada', null, null, null,
    jsonb_build_object('accion', coalesce(p_accion, 'sin detalle')), false);
  if v_intentos >= 5 then
    return jsonb_build_object('ok', false, 'motivo', 'bloqueado', 'bloqueado_hasta', now() + interval '5 minutes');
  end if;
  return jsonb_build_object('ok', false, 'motivo', 'no_es_admin', 'intentos_restantes', 5 - v_intentos);
end;
$$;

revoke all on function public.establecer_pin(uuid, text) from public, anon;
revoke all on function public.verificar_pin(uuid, text) from public, anon;
revoke all on function public.autorizar_admin(uuid, text, text) from public, anon;
grant execute on function public.establecer_pin(uuid, text) to authenticated;
grant execute on function public.verificar_pin(uuid, text) to authenticated;
grant execute on function public.autorizar_admin(uuid, text, text) to authenticated;
