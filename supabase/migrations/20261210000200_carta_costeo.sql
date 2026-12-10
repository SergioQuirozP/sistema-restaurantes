-- =====================================================================
-- Bloque B · Carta y costeo (documento técnico: secciones 5.2, 5.6 y 6.1 a 6.6)
-- Insumo → sub-receta → producto. Los cálculos viven aquí, en SQL; la interfaz
-- los repite en TypeScript solo para mostrar el costo en vivo mientras se edita.
-- Redondeo acordado (igual en SQL y en TypeScript, mitad hacia arriba):
--   · costo por unidad de uso, costo unitario de sub-receta, costo de producto,
--     precio neto, comisiones y margen → 6 decimales;
--   · porcentajes (margen %, food cost %) → 2 decimales.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Unidades (catálogo común a todos los restaurantes)
-- ---------------------------------------------------------------------
create table public.unidades (
  codigo text primary key check (codigo ~ '^[a-z]{1,6}$'),
  nombre text not null,
  unidad_base text not null,
  factor_base numeric(14,6) not null check (factor_base > 0)
);
insert into public.unidades (codigo, nombre, unidad_base, factor_base) values
  ('g', 'gramo', 'g', 1),
  ('kg', 'kilogramo', 'g', 1000),
  ('oz', 'onza', 'g', 28.349523),
  ('ml', 'mililitro', 'ml', 1),
  ('l', 'litro', 'ml', 1000),
  ('und', 'unidad', 'und', 1);

alter table public.unidades enable row level security;
revoke all on public.unidades from anon, authenticated;
grant select on public.unidades to authenticated;
create policy unidades_lectura on public.unidades for select to authenticated using (true);

-- Cuántas unidades "hacia" hay en una unidad "desde". Null si no son convertibles.
create or replace function public.factor_unidad(p_desde text, p_hacia text)
returns numeric
language sql
stable
set search_path = ''
as $$
  select case when d.unidad_base = h.unidad_base then d.factor_base / h.factor_base end
  from public.unidades d, public.unidades h
  where d.codigo = p_desde and h.codigo = p_hacia
$$;

-- ---------------------------------------------------------------------
-- Proveedores e insumos
-- ---------------------------------------------------------------------
create table public.proveedores (
  id uuid primary key default gen_random_uuid(),
  restaurante_id uuid not null references public.restaurantes (id) on delete cascade,
  nombre text not null check (length(trim(nombre)) between 1 and 120),
  nombre_normalizado text generated always as (public.normalizar(nombre)) stored,
  ruc text check (ruc is null or ruc ~ '^\d{11}$'),
  telefono text check (telefono is null or telefono ~ '^[0-9 +()-]{6,20}$'),
  notas text check (notas is null or length(notas) <= 500),
  activo boolean not null default true,
  es_ejemplo boolean not null default false,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  unique (restaurante_id, id)
);
create unique index proveedores_nombre_unico on public.proveedores (restaurante_id, nombre_normalizado);

create table public.insumos (
  id uuid primary key default gen_random_uuid(),
  restaurante_id uuid not null references public.restaurantes (id) on delete cascade,
  nombre text not null check (length(trim(nombre)) between 1 and 120),
  nombre_normalizado text generated always as (public.normalizar(nombre)) stored,
  categoria text not null default 'Otros' check (length(trim(categoria)) between 1 and 60),
  unidad_compra text not null references public.unidades (codigo),
  unidad_uso text not null references public.unidades (codigo),
  factor_conversion numeric(14,6) not null check (factor_conversion > 0),
  rendimiento_pct numeric(5,2) not null default 100 check (rendimiento_pct > 0 and rendimiento_pct <= 100),
  precio_compra numeric(12,2) not null default 0 check (precio_compra >= 0),
  cantidad_compra numeric(12,3) not null default 1 check (cantidad_compra > 0),
  precio_incluye_igv boolean not null default true,
  costo_actual numeric(14,6) not null default 0,
  proveedor_id uuid,
  stock_actual numeric(12,3) not null default 0,
  stock_minimo numeric(12,3) not null default 0 check (stock_minimo >= 0),
  perecible boolean not null default false,
  activo boolean not null default true,
  es_ejemplo boolean not null default false,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  unique (restaurante_id, id),
  foreign key (restaurante_id, proveedor_id) references public.proveedores (restaurante_id, id)
);
create unique index insumos_nombre_unico on public.insumos (restaurante_id, nombre_normalizado);
create index insumos_proveedor_idx on public.insumos (proveedor_id);
comment on column public.insumos.factor_conversion is
  'Cuántas unidades de uso trae una unidad de compra. Ej.: compra en kg y uso en g → 1000.';
comment on column public.insumos.rendimiento_pct is
  'Lo que aprovechas después de pelar o limpiar. Ej.: papa 80 %.';
comment on column public.insumos.costo_actual is
  'Costo por unidad de uso aprovechable (regla 6.1). Se calcula solo; cada cambio queda en historial_costos.';

alter table public.cargos_adicionales
  add foreign key (restaurante_id, insumo_id) references public.insumos (restaurante_id, id);

create table public.insumo_alias (
  id uuid primary key default gen_random_uuid(),
  restaurante_id uuid not null references public.restaurantes (id) on delete cascade,
  insumo_id uuid not null,
  proveedor_id uuid,
  texto text not null check (length(trim(texto)) between 1 and 200),
  activo boolean not null default true,
  es_ejemplo boolean not null default false,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  foreign key (restaurante_id, insumo_id) references public.insumos (restaurante_id, id),
  foreign key (restaurante_id, proveedor_id) references public.proveedores (restaurante_id, id)
);
create index insumo_alias_insumo_idx on public.insumo_alias (insumo_id);

create table public.historial_costos (
  id uuid primary key default gen_random_uuid(),
  restaurante_id uuid not null references public.restaurantes (id) on delete cascade,
  insumo_id uuid not null,
  costo_uso numeric(14,6) not null,
  precio_compra numeric(12,2),
  cantidad_compra numeric(12,3),
  fecha timestamptz not null default now(),
  origen text not null default 'manual' check (origen in ('manual', 'importacion', 'compra')),
  compra_id uuid,
  registrado_por uuid,
  es_ejemplo boolean not null default false,
  foreign key (restaurante_id, insumo_id) references public.insumos (restaurante_id, id)
);
create index historial_costos_insumo_idx on public.historial_costos (insumo_id, fecha desc);

-- Regla 6.1: costo por unidad de uso = precio neto / (cantidad × factor) / (rendimiento / 100).
-- Neto sin IGV solo si el restaurante usa crédito fiscal y el precio incluye IGV.
create or replace function public.calcular_costo_uso(
  p_precio numeric,
  p_cantidad numeric,
  p_factor numeric,
  p_rendimiento_pct numeric,
  p_precio_incluye_igv boolean,
  p_usa_credito_fiscal boolean,
  p_igv_compras_pct numeric
)
returns numeric
language sql
immutable
parallel safe
set search_path = ''
as $$
  select round(
    (case when p_usa_credito_fiscal and p_precio_incluye_igv
          then p_precio / (1 + p_igv_compras_pct / 100)
          else p_precio end)
    / (p_cantidad * p_factor)
    / (p_rendimiento_pct / 100),
    6)
$$;

create or replace function private.insumo_calcular_costo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cf boolean;
  v_igv numeric;
begin
  select r.usa_credito_fiscal, r.tasa_igv_compras into v_cf, v_igv
  from public.restaurantes r where r.id = new.restaurante_id;
  new.costo_actual := public.calcular_costo_uso(
    new.precio_compra, new.cantidad_compra, new.factor_conversion, new.rendimiento_pct,
    new.precio_incluye_igv, v_cf, v_igv);
  return new;
end;
$$;

create or replace function private.insumo_guardar_historial()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_origen text := coalesce(nullif(current_setting('app.origen_costo', true), ''), 'manual');
begin
  if tg_op = 'INSERT' or new.costo_actual is distinct from old.costo_actual then
    insert into public.historial_costos (restaurante_id, insumo_id, costo_uso, precio_compra, cantidad_compra, origen, registrado_por, es_ejemplo)
    values (new.restaurante_id, new.id, new.costo_actual, new.precio_compra, new.cantidad_compra,
            case when v_origen in ('manual', 'importacion', 'compra') then v_origen else 'manual' end,
            auth.uid(), new.es_ejemplo);
  end if;
  return new;
end;
$$;

create trigger calcular_costo before insert or update on public.insumos
  for each row execute function private.insumo_calcular_costo();
create trigger guardar_historial after insert or update on public.insumos
  for each row execute function private.insumo_guardar_historial();

-- Si cambia el régimen de crédito fiscal o el IGV de compras, se recalculan los costos.
create or replace function private.restaurante_recalcular_insumos()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.usa_credito_fiscal is distinct from old.usa_credito_fiscal
     or new.tasa_igv_compras is distinct from old.tasa_igv_compras then
    update public.insumos set precio_compra = precio_compra where restaurante_id = new.id;
  end if;
  return new;
end;
$$;
create trigger recalcular_insumos after update on public.restaurantes
  for each row execute function private.restaurante_recalcular_insumos();

-- ---------------------------------------------------------------------
-- Sub-recetas
-- ---------------------------------------------------------------------
create table public.subrecetas (
  id uuid primary key default gen_random_uuid(),
  restaurante_id uuid not null references public.restaurantes (id) on delete cascade,
  nombre text not null check (length(trim(nombre)) between 1 and 120),
  nombre_normalizado text generated always as (public.normalizar(nombre)) stored,
  rendimiento_cantidad numeric(12,3) not null check (rendimiento_cantidad > 0),
  rendimiento_unidad text not null references public.unidades (codigo),
  se_produce boolean not null default true,
  estacion_id uuid,
  vida_util_horas integer check (vida_util_horas is null or vida_util_horas between 1 and 8760),
  stock_actual numeric(12,3) not null default 0,
  activo boolean not null default true,
  es_ejemplo boolean not null default false,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  unique (restaurante_id, id),
  foreign key (restaurante_id, estacion_id) references public.estaciones (restaurante_id, id)
);
create unique index subrecetas_nombre_unico on public.subrecetas (restaurante_id, nombre_normalizado);
comment on column public.subrecetas.se_produce is
  'true: se prepara por tandas y tiene stock propio. false: se arma al momento y descuenta sus insumos.';

create table public.subreceta_items (
  id uuid primary key default gen_random_uuid(),
  restaurante_id uuid not null references public.restaurantes (id) on delete cascade,
  subreceta_id uuid not null,
  insumo_id uuid,
  subreceta_hija_id uuid,
  cantidad numeric(12,3) not null check (cantidad > 0),
  unidad text not null references public.unidades (codigo),
  orden integer not null default 0,
  activo boolean not null default true,
  es_ejemplo boolean not null default false,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  check (num_nonnulls(insumo_id, subreceta_hija_id) = 1),
  check (subreceta_hija_id is null or subreceta_hija_id <> subreceta_id),
  foreign key (restaurante_id, subreceta_id) references public.subrecetas (restaurante_id, id),
  foreign key (restaurante_id, insumo_id) references public.insumos (restaurante_id, id),
  foreign key (restaurante_id, subreceta_hija_id) references public.subrecetas (restaurante_id, id)
);
create index subreceta_items_subreceta_idx on public.subreceta_items (subreceta_id) where activo;
create index subreceta_items_insumo_idx on public.subreceta_items (insumo_id) where activo;
create index subreceta_items_hija_idx on public.subreceta_items (subreceta_hija_id) where activo;

-- Valida que una sub-receta no se contenga a sí misma y que no pase de 3 niveles.
create or replace function private.validar_subreceta_item()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nombre text;
  v_hija text;
  v_altura_hija integer;
  v_niveles_arriba integer;
  v_unidad_comp text;
begin
  if not new.activo then
    return new;
  end if;

  -- Unidad compatible con el componente
  if new.insumo_id is not null then
    select unidad_uso, nombre into v_unidad_comp, v_hija from public.insumos where id = new.insumo_id and restaurante_id = new.restaurante_id;
  else
    select rendimiento_unidad, nombre into v_unidad_comp, v_hija from public.subrecetas where id = new.subreceta_hija_id and restaurante_id = new.restaurante_id;
  end if;
  if v_unidad_comp is null then
    return new; -- componente de otro restaurante o inexistente: la llave foránea lo rechaza
  end if;
  if public.factor_unidad(new.unidad, v_unidad_comp) is null then
    raise exception 'La unidad "%" no se puede convertir a "%" (unidad de "%").', new.unidad, v_unidad_comp, v_hija
      using errcode = '22023';
  end if;

  if new.subreceta_hija_id is null then
    return new;
  end if;

  select nombre into v_nombre from public.subrecetas where id = new.subreceta_id;

  -- ¿La sub-receta padre aparece debajo de la hija? Entonces habría un ciclo.
  if exists (
    with recursive bajada (id, nivel) as (
      select new.subreceta_hija_id, 1
      union all
      select si.subreceta_hija_id, b.nivel + 1
      from public.subreceta_items si
      join bajada b on si.subreceta_id = b.id
      where si.activo and si.subreceta_hija_id is not null and b.nivel < 20 and si.id <> new.id
    )
    select 1 from bajada where id = new.subreceta_id
  ) then
    raise exception 'La sub-receta "%" no puede contenerse a sí misma: "%" ya la usa por dentro.', v_nombre, v_hija
      using errcode = '23514';
  end if;

  -- Niveles: los que hay sobre la padre (incluida) + la altura de la hija (incluida) ≤ 3.
  with recursive bajada (id, nivel) as (
    select new.subreceta_hija_id, 1
    union all
    select si.subreceta_hija_id, b.nivel + 1
    from public.subreceta_items si
    join bajada b on si.subreceta_id = b.id
    where si.activo and si.subreceta_hija_id is not null and b.nivel < 20 and si.id <> new.id
  )
  select max(nivel) into v_altura_hija from bajada;

  with recursive subida (id, nivel) as (
    select new.subreceta_id, 1
    union all
    select si.subreceta_id, s.nivel + 1
    from public.subreceta_items si
    join subida s on si.subreceta_hija_id = s.id
    where si.activo and s.nivel < 20 and si.id <> new.id
  )
  select max(nivel) into v_niveles_arriba from subida;

  if v_niveles_arriba + v_altura_hija > 3 then
    raise exception 'No se puede: las sub-recetas admiten como máximo 3 niveles (una dentro de otra). "%" dentro de "%" llegaría a % niveles.',
      v_hija, v_nombre, v_niveles_arriba + v_altura_hija
      using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger validar before insert or update on public.subreceta_items
  for each row execute function private.validar_subreceta_item();

-- ---------------------------------------------------------------------
-- Carta: categorías, productos, recetas, precios por canal
-- ---------------------------------------------------------------------
create table public.categorias_carta (
  id uuid primary key default gen_random_uuid(),
  restaurante_id uuid not null references public.restaurantes (id) on delete cascade,
  nombre text not null check (length(trim(nombre)) between 1 and 60),
  nombre_normalizado text generated always as (public.normalizar(nombre)) stored,
  orden integer not null default 0,
  estacion_id uuid,
  activo boolean not null default true,
  es_ejemplo boolean not null default false,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  unique (restaurante_id, id),
  foreign key (restaurante_id, estacion_id) references public.estaciones (restaurante_id, id)
);
create unique index categorias_nombre_unico on public.categorias_carta (restaurante_id, nombre_normalizado);

create table public.productos (
  id uuid primary key default gen_random_uuid(),
  restaurante_id uuid not null references public.restaurantes (id) on delete cascade,
  nombre text not null check (length(trim(nombre)) between 1 and 120),
  nombre_normalizado text generated always as (public.normalizar(nombre)) stored,
  categoria_id uuid not null,
  tipo text not null default 'plato' check (tipo in ('plato', 'bebida', 'combo', 'menu')),
  estacion_id uuid,
  descripcion text check (descripcion is null or length(descripcion) <= 300),
  disponible boolean not null default true,
  agotado boolean not null default false,
  canales_visibles text[],
  orden integer not null default 0,
  activo boolean not null default true,
  es_ejemplo boolean not null default false,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  unique (restaurante_id, id),
  foreign key (restaurante_id, categoria_id) references public.categorias_carta (restaurante_id, id),
  foreign key (restaurante_id, estacion_id) references public.estaciones (restaurante_id, id)
);
create unique index productos_nombre_unico on public.productos (restaurante_id, nombre_normalizado);
create index productos_categoria_idx on public.productos (categoria_id);
comment on column public.productos.canales_visibles is 'Códigos de canal donde se vende. Null = todos.';

create table public.producto_items (
  id uuid primary key default gen_random_uuid(),
  restaurante_id uuid not null references public.restaurantes (id) on delete cascade,
  producto_id uuid not null,
  insumo_id uuid,
  subreceta_id uuid,
  cantidad numeric(12,3) not null check (cantidad > 0),
  unidad text not null references public.unidades (codigo),
  orden integer not null default 0,
  activo boolean not null default true,
  es_ejemplo boolean not null default false,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  check (num_nonnulls(insumo_id, subreceta_id) = 1),
  foreign key (restaurante_id, producto_id) references public.productos (restaurante_id, id),
  foreign key (restaurante_id, insumo_id) references public.insumos (restaurante_id, id),
  foreign key (restaurante_id, subreceta_id) references public.subrecetas (restaurante_id, id)
);
create index producto_items_producto_idx on public.producto_items (producto_id) where activo;
create index producto_items_insumo_idx on public.producto_items (insumo_id) where activo;
create index producto_items_subreceta_idx on public.producto_items (subreceta_id) where activo;

create table public.producto_precios (
  id uuid primary key default gen_random_uuid(),
  restaurante_id uuid not null references public.restaurantes (id) on delete cascade,
  producto_id uuid not null,
  canal_id uuid not null,
  precio numeric(12,2) not null check (precio >= 0 and precio <= 99999.99),
  vigente_desde date not null default ((now() at time zone 'America/Lima')::date),
  vigente_hasta date,
  es_ejemplo boolean not null default false,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  check (vigente_hasta is null or vigente_hasta >= vigente_desde),
  unique (producto_id, canal_id, vigente_desde),
  foreign key (restaurante_id, producto_id) references public.productos (restaurante_id, id),
  foreign key (restaurante_id, canal_id) references public.canales (restaurante_id, id)
);
create unique index producto_precios_un_vigente on public.producto_precios (producto_id, canal_id) where vigente_hasta is null;
create index producto_precios_busqueda_idx on public.producto_precios (producto_id, canal_id, vigente_desde desc);

create table public.grupos_modificadores (
  id uuid primary key default gen_random_uuid(),
  restaurante_id uuid not null references public.restaurantes (id) on delete cascade,
  nombre text not null check (length(trim(nombre)) between 1 and 60),
  nombre_normalizado text generated always as (public.normalizar(nombre)) stored,
  minimo integer not null default 0 check (minimo >= 0),
  maximo integer not null default 1 check (maximo >= 1),
  activo boolean not null default true,
  es_ejemplo boolean not null default false,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  unique (restaurante_id, id),
  check (maximo >= minimo)
);
create unique index grupos_mod_nombre_unico on public.grupos_modificadores (restaurante_id, nombre_normalizado);

create table public.modificadores (
  id uuid primary key default gen_random_uuid(),
  restaurante_id uuid not null references public.restaurantes (id) on delete cascade,
  grupo_id uuid not null,
  nombre text not null check (length(trim(nombre)) between 1 and 60),
  nombre_normalizado text generated always as (public.normalizar(nombre)) stored,
  precio_extra numeric(12,2) not null default 0 check (precio_extra >= 0),
  ajuste_insumo_id uuid,
  ajuste_subreceta_id uuid,
  ajuste_cantidad numeric(12,3),
  ajuste_unidad text references public.unidades (codigo),
  orden integer not null default 0,
  activo boolean not null default true,
  es_ejemplo boolean not null default false,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  unique (restaurante_id, id),
  check (num_nonnulls(ajuste_insumo_id, ajuste_subreceta_id) <= 1),
  check ((num_nonnulls(ajuste_insumo_id, ajuste_subreceta_id) = 0) = (ajuste_cantidad is null and ajuste_unidad is null)),
  check (ajuste_cantidad is null or ajuste_cantidad <> 0),
  foreign key (restaurante_id, grupo_id) references public.grupos_modificadores (restaurante_id, id),
  foreign key (restaurante_id, ajuste_insumo_id) references public.insumos (restaurante_id, id),
  foreign key (restaurante_id, ajuste_subreceta_id) references public.subrecetas (restaurante_id, id)
);
create unique index modificadores_nombre_unico on public.modificadores (grupo_id, nombre_normalizado);
comment on column public.modificadores.ajuste_cantidad is
  'Ajuste de receta: positivo suma (extra queso), negativo resta (sin cebolla).';

create table public.producto_modificadores (
  id uuid primary key default gen_random_uuid(),
  restaurante_id uuid not null references public.restaurantes (id) on delete cascade,
  producto_id uuid not null,
  grupo_id uuid not null,
  orden integer not null default 0,
  activo boolean not null default true,
  es_ejemplo boolean not null default false,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  unique (producto_id, grupo_id),
  foreign key (restaurante_id, producto_id) references public.productos (restaurante_id, id),
  foreign key (restaurante_id, grupo_id) references public.grupos_modificadores (restaurante_id, id)
);

create table public.combo_componentes (
  id uuid primary key default gen_random_uuid(),
  restaurante_id uuid not null references public.restaurantes (id) on delete cascade,
  combo_id uuid not null,
  producto_id uuid not null,
  cantidad numeric(12,3) not null default 1 check (cantidad > 0),
  permite_elegir boolean not null default false,
  orden integer not null default 0,
  activo boolean not null default true,
  es_ejemplo boolean not null default false,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  check (combo_id <> producto_id),
  foreign key (restaurante_id, combo_id) references public.productos (restaurante_id, id),
  foreign key (restaurante_id, producto_id) references public.productos (restaurante_id, id)
);
create index combo_componentes_combo_idx on public.combo_componentes (combo_id) where activo;

-- Unidades compatibles en recetas y modificadores; combos solo con productos que no son combos.
create or replace function private.validar_item_producto()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_unidad text;
  v_comp text;
  v_tipo text;
  v_unidad_item text;
  v_ins uuid;
  v_sub uuid;
begin
  if tg_table_name = 'combo_componentes' then
    select tipo into v_tipo from public.productos where id = new.combo_id and restaurante_id = new.restaurante_id;
    if v_tipo is null then return new; end if;
    if v_tipo <> 'combo' then
      raise exception 'Solo los productos de tipo combo pueden tener componentes.' using errcode = '23514';
    end if;
    select tipo, nombre into v_tipo, v_comp from public.productos where id = new.producto_id and restaurante_id = new.restaurante_id;
    if v_tipo = 'combo' then
      raise exception 'Un combo no puede llevar otro combo ("%").', v_comp using errcode = '23514';
    end if;
    return new;
  end if;

  if tg_table_name = 'producto_items' then
    v_ins := new.insumo_id; v_sub := new.subreceta_id; v_unidad_item := new.unidad;
  else -- modificadores
    v_ins := new.ajuste_insumo_id; v_sub := new.ajuste_subreceta_id; v_unidad_item := new.ajuste_unidad;
    if v_ins is null and v_sub is null then
      return new;
    end if;
  end if;

  if v_ins is not null then
    select unidad_uso, nombre into v_unidad, v_comp from public.insumos where id = v_ins and restaurante_id = new.restaurante_id;
  else
    select rendimiento_unidad, nombre into v_unidad, v_comp from public.subrecetas where id = v_sub and restaurante_id = new.restaurante_id;
  end if;
  if v_unidad is null then
    return new; -- la llave foránea compuesta lo rechaza
  end if;
  if public.factor_unidad(v_unidad_item, v_unidad) is null then
    raise exception 'La unidad "%" no se puede convertir a "%" (unidad de "%").', v_unidad_item, v_unidad, v_comp
      using errcode = '22023';
  end if;
  return new;
end;
$$;
create trigger validar before insert or update on public.producto_items
  for each row execute function private.validar_item_producto();
create trigger validar before insert or update on public.modificadores
  for each row execute function private.validar_item_producto();
create trigger validar before insert or update on public.combo_componentes
  for each row execute function private.validar_item_producto();

-- ---------------------------------------------------------------------
-- Gastos fijos (solo almacenamiento por ahora)
-- ---------------------------------------------------------------------
create table public.gastos_fijos (
  id uuid primary key default gen_random_uuid(),
  restaurante_id uuid not null references public.restaurantes (id) on delete cascade,
  categoria text not null check (categoria in ('alquiler', 'planilla', 'servicios', 'marketing', 'contador', 'software', 'otros')),
  descripcion text check (descripcion is null or length(descripcion) <= 120),
  monto_mensual numeric(12,2) not null check (monto_mensual >= 0),
  recurrente boolean not null default true,
  vigente_desde date not null default ((now() at time zone 'America/Lima')::date),
  activo boolean not null default true,
  es_ejemplo boolean not null default false,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);
create index gastos_fijos_restaurante_idx on public.gastos_fijos (restaurante_id) where activo;

-- ---------------------------------------------------------------------
-- Seguridad (matriz de la sección 3)
-- Carta, precios y recetas: solo admin y soporte escriben.
-- Compras, mermas y conteos (próximos bloques): admin, cajero y cocina leen insumos.
-- ---------------------------------------------------------------------
select private.configurar_tabla('proveedores', array['cajero', 'cocina'], array['admin', 'soporte']);
select private.configurar_tabla('insumos', array['cajero', 'cocina'], array['admin', 'soporte']);
select private.configurar_tabla('insumo_alias', array['cajero', 'cocina'], array['admin', 'soporte']);
select private.configurar_tabla('historial_costos', array['cajero', 'cocina'], array['admin', 'soporte'], false);
select private.configurar_tabla('subrecetas', array['cajero', 'cocina'], array['admin', 'soporte']);
select private.configurar_tabla('subreceta_items', array['cajero', 'cocina'], array['admin', 'soporte']);
select private.configurar_tabla('categorias_carta', null, array['admin', 'soporte']);
select private.configurar_tabla('productos', null, array['admin', 'soporte']);
select private.configurar_tabla('producto_items', array['cajero', 'cocina'], array['admin', 'soporte']);
select private.configurar_tabla('producto_precios', null, array['admin', 'soporte'], false);
select private.configurar_tabla('grupos_modificadores', null, array['admin', 'soporte']);
select private.configurar_tabla('modificadores', null, array['admin', 'soporte']);
select private.configurar_tabla('producto_modificadores', null, array['admin', 'soporte']);
select private.configurar_tabla('combo_componentes', null, array['admin', 'soporte']);
select private.configurar_tabla('gastos_fijos', array[]::text[], array['admin', 'soporte']);

-- El historial de costos solo lo escriben los triggers.
revoke insert, update on public.historial_costos from authenticated;

-- ---------------------------------------------------------------------
-- Precios por canal con vigencia y bitácora "antes → después"
-- ---------------------------------------------------------------------
create or replace function private.bitacora_precio()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_producto text;
  v_canal text;
  v_anterior numeric;
begin
  select nombre into v_producto from public.productos where id = new.producto_id;
  select nombre into v_canal from public.canales where id = new.canal_id;

  if tg_op = 'UPDATE' then
    if new.precio is not distinct from old.precio then
      return new; -- solo se cerró la vigencia: lo registra la fila nueva
    end if;
    v_anterior := old.precio;
  else
    select pp.precio into v_anterior
    from public.producto_precios pp
    where pp.producto_id = new.producto_id and pp.canal_id = new.canal_id and pp.id <> new.id
    order by pp.vigente_desde desc, pp.creado_en desc
    limit 1;
  end if;

  perform private.escribir_bitacora(
    new.restaurante_id,
    case when v_anterior is null then 'crear_precio' else 'cambio_precio' end,
    'producto_precios', new.producto_id,
    case when v_anterior is null then null else jsonb_build_object('precio', v_anterior) end,
    jsonb_build_object('producto', v_producto, 'canal', v_canal, 'precio', new.precio, 'vigente_desde', new.vigente_desde),
    new.es_ejemplo);
  return new;
end;
$$;
create trigger bitacora after insert or update on public.producto_precios
  for each row execute function private.bitacora_precio();

-- Cambia (o crea) el precio de un producto en un canal desde una fecha.
-- Corre con los permisos de quien llama: solo admin y soporte pueden.
create or replace function public.cambiar_precio(
  p_producto uuid,
  p_canal uuid,
  p_precio numeric,
  p_desde date default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_rid uuid;
  v_desde date;
  v_actual public.producto_precios%rowtype;
  v_id uuid;
begin
  select restaurante_id into v_rid from public.productos where id = p_producto;
  if v_rid is null then
    raise exception 'No encontramos ese producto.' using errcode = 'P0002';
  end if;
  if not private.tiene_rol(v_rid, array['admin', 'soporte']) then
    raise exception 'Solo el admin o el soporte de Luvio pueden cambiar precios.' using errcode = '42501';
  end if;
  if p_precio is null or p_precio < 0 then
    raise exception 'El precio debe ser cero o más.' using errcode = '22023';
  end if;
  select coalesce(p_desde, (now() at time zone r.zona_horaria)::date) into v_desde
  from public.restaurantes r where r.id = v_rid;

  select * into v_actual from public.producto_precios
  where producto_id = p_producto and canal_id = p_canal and vigente_hasta is null;

  if found then
    if v_actual.precio = round(p_precio, 2) then
      return v_actual.id;
    end if;
    if v_actual.vigente_desde >= v_desde then
      update public.producto_precios set precio = round(p_precio, 2) where id = v_actual.id;
      return v_actual.id;
    end if;
    update public.producto_precios set vigente_hasta = v_desde - 1 where id = v_actual.id;
  end if;

  insert into public.producto_precios (restaurante_id, producto_id, canal_id, precio, vigente_desde)
  values (v_rid, p_producto, p_canal, round(p_precio, 2), v_desde)
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.precio_vigente(p_producto uuid, p_canal uuid, p_fecha date)
returns numeric
language sql
stable
set search_path = ''
as $$
  select pp.precio
  from public.producto_precios pp
  where pp.producto_id = p_producto
    and pp.canal_id = p_canal
    and pp.vigente_desde <= p_fecha
    and (pp.vigente_hasta is null or pp.vigente_hasta >= p_fecha)
  order by pp.vigente_desde desc, pp.creado_en desc
  limit 1
$$;

-- Regla 6.4: la tasa (IGV + IPM) se lee de tasas_impuesto según la fecha. 0 % si no hay.
create or replace function public.tasa_total_vigente(p_restaurante uuid, p_fecha date)
returns numeric
language sql
stable
set search_path = ''
as $$
  select coalesce((
    select t.tasa_igv + t.tasa_ipm
    from public.tasas_impuesto t
    where t.restaurante_id = p_restaurante
      and t.activo
      and t.vigente_desde <= p_fecha
      and (t.vigente_hasta is null or t.vigente_hasta >= p_fecha)
    order by t.vigente_desde desc
    limit 1
  ), 0)
$$;

-- Agotado: admin, cajero y cocina (matriz sección 3). Solo cambia esa marca.
create or replace function public.marcar_agotado(p_producto uuid, p_agotado boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rid uuid;
begin
  select restaurante_id into v_rid from public.productos where id = p_producto;
  if v_rid is null or not private.tiene_rol(v_rid, array['admin', 'cajero', 'cocina']) then
    raise exception 'No tienes permiso para marcar productos agotados.' using errcode = '42501';
  end if;
  update public.productos set agotado = coalesce(p_agotado, false) where id = p_producto;
end;
$$;
revoke all on function public.marcar_agotado(uuid, boolean) from public, anon;
grant execute on function public.marcar_agotado(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------
-- Costos (reglas 6.2 y 6.3)
-- ---------------------------------------------------------------------

-- Costo de una unidad (de su unidad de rendimiento) de una sub-receta, recursivo hasta 3 niveles.
create or replace function public.costo_subreceta(p_subreceta uuid, p_nivel integer default 1)
returns numeric
language plpgsql
stable
set search_path = ''
as $$
declare
  v_rend numeric;
  v_total numeric := 0;
  v_f numeric;
  v_c numeric;
  r record;
begin
  if p_nivel > 3 then
    raise exception 'Las sub-recetas admiten como máximo 3 niveles.' using errcode = '23514';
  end if;
  select s.rendimiento_cantidad into v_rend from public.subrecetas s where s.id = p_subreceta;
  if v_rend is null then
    return null;
  end if;
  for r in
    select si.cantidad, si.unidad, si.insumo_id, si.subreceta_hija_id,
           i.unidad_uso, i.costo_actual, h.rendimiento_unidad
    from public.subreceta_items si
    left join public.insumos i on i.id = si.insumo_id
    left join public.subrecetas h on h.id = si.subreceta_hija_id
    where si.subreceta_id = p_subreceta and si.activo
    order by si.orden, si.creado_en
  loop
    if r.insumo_id is not null then
      v_f := public.factor_unidad(r.unidad, r.unidad_uso);
      v_c := r.costo_actual;
    else
      v_f := public.factor_unidad(r.unidad, r.rendimiento_unidad);
      v_c := public.costo_subreceta(r.subreceta_hija_id, p_nivel + 1);
    end if;
    v_total := v_total + round(r.cantidad * coalesce(v_f, 0) * coalesce(v_c, 0), 6);
  end loop;
  return round(v_total / v_rend, 6);
end;
$$;

-- Costo de un ingrediente (insumo o sub-receta) en una cantidad y unidad dadas.
create or replace function public.costo_componente(p_insumo uuid, p_subreceta uuid, p_cantidad numeric, p_unidad text)
returns numeric
language plpgsql
stable
set search_path = ''
as $$
declare
  v_u text;
  v_c numeric;
begin
  if p_insumo is not null then
    select unidad_uso, costo_actual into v_u, v_c from public.insumos where id = p_insumo;
  elsif p_subreceta is not null then
    select rendimiento_unidad into v_u from public.subrecetas where id = p_subreceta;
    v_c := public.costo_subreceta(p_subreceta);
  else
    return 0;
  end if;
  return round(p_cantidad * coalesce(public.factor_unidad(p_unidad, v_u), 0) * coalesce(v_c, 0), 6);
end;
$$;

-- Regla 6.3: costo del producto = Σ ítems + Σ ajustes de los modificadores elegidos
-- + costo de los cargos con insumo (empaque). Un combo suma el costo de sus componentes.
create or replace function public.costo_producto(
  p_producto uuid,
  p_modificadores uuid[] default '{}',
  p_cargos uuid[] default '{}',
  p_nivel integer default 1
)
returns numeric
language plpgsql
stable
set search_path = ''
as $$
declare
  v_total numeric := 0;
  r record;
begin
  if p_nivel > 2 then
    raise exception 'Un combo no puede llevar otro combo.' using errcode = '23514';
  end if;

  for r in
    select pi.insumo_id, pi.subreceta_id, pi.cantidad, pi.unidad
    from public.producto_items pi
    where pi.producto_id = p_producto and pi.activo
  loop
    v_total := v_total + public.costo_componente(r.insumo_id, r.subreceta_id, r.cantidad, r.unidad);
  end loop;

  for r in
    select cc.producto_id, cc.cantidad
    from public.combo_componentes cc
    where cc.combo_id = p_producto and cc.activo
  loop
    v_total := v_total + round(r.cantidad * public.costo_producto(r.producto_id, '{}', '{}', p_nivel + 1), 6);
  end loop;

  for r in
    select m.ajuste_insumo_id, m.ajuste_subreceta_id, m.ajuste_cantidad, m.ajuste_unidad
    from public.modificadores m
    where m.id = any (coalesce(p_modificadores, '{}')) and m.ajuste_cantidad is not null
  loop
    v_total := v_total + public.costo_componente(r.ajuste_insumo_id, r.ajuste_subreceta_id, r.ajuste_cantidad, r.ajuste_unidad);
  end loop;

  for r in
    select ca.insumo_id, ca.cantidad_insumo, i.unidad_uso
    from public.cargos_adicionales ca
    join public.insumos i on i.id = ca.insumo_id
    where ca.id = any (coalesce(p_cargos, '{}'))
  loop
    v_total := v_total + public.costo_componente(r.insumo_id, null, r.cantidad_insumo, r.unidad_uso);
  end loop;

  return round(v_total, 6);
end;
$$;

-- ---------------------------------------------------------------------
-- Costeo por producto y canal (reglas 6.4, 6.5 y 6.6)
-- margen = precio neto − costo − precio × comisión % del canal − comisión fija
--          − precio × comisión % del medio de pago de referencia del canal
-- food cost % = costo / precio neto × 100
-- Solo admin y soporte ven el costeo.
-- ---------------------------------------------------------------------
create or replace function public.costeo(p_restaurante uuid, p_fecha date default null)
returns table (
  restaurante_id uuid,
  producto_id uuid,
  producto text,
  categoria_id uuid,
  categoria text,
  tipo text,
  canal_id uuid,
  canal_codigo text,
  canal text,
  fecha date,
  tasa_total_pct numeric,
  precio numeric,
  precio_neto numeric,
  costo numeric,
  comision_canal numeric,
  comision_medio numeric,
  margen numeric,
  margen_pct numeric,
  food_cost_pct numeric,
  food_cost_max_pct numeric,
  sobre_umbral boolean,
  es_ejemplo boolean
)
language sql
stable
set search_path = ''
as $$
  with r as materialized (
    select rr.id, coalesce(p_fecha, (now() at time zone rr.zona_horaria)::date) as fecha
    from public.restaurantes rr
    where rr.id = p_restaurante
      and private.tiene_rol(rr.id, array['admin', 'soporte'])
  ),
  t as materialized (
    select r.id, r.fecha, public.tasa_total_vigente(r.id, r.fecha) as tasa,
           coalesce((select u.food_cost_max_pct from public.umbrales u where u.restaurante_id = r.id), 35) as fc_max
    from r
  ),
  p as materialized (
    select pr.id, pr.nombre, pr.categoria_id, pr.tipo, pr.canales_visibles, pr.es_ejemplo, pr.orden,
           c.nombre as categoria, c.orden as cat_orden,
           public.costo_producto(pr.id) as costo
    from public.productos pr
    join public.categorias_carta c on c.id = pr.categoria_id
    where pr.restaurante_id = p_restaurante and pr.activo
  ),
  ca as materialized (
    select ch.id, ch.codigo, ch.nombre, ch.orden, ch.comision_pct, ch.comision_fija,
           coalesce(mp.comision_pct, 0) as medio_pct
    from public.canales ch
    left join public.medios_pago mp on mp.id = ch.medio_pago_referencia_id
    where ch.restaurante_id = p_restaurante and ch.activo
  ),
  base as (
    select p.*, ca.id as canal_id, ca.codigo as canal_codigo, ca.nombre as canal_nombre, ca.orden as canal_orden,
           ca.comision_pct, ca.comision_fija, ca.medio_pct, t.fecha, t.tasa, t.fc_max,
           public.precio_vigente(p.id, ca.id, t.fecha) as precio
    from p cross join ca cross join t
    where p.canales_visibles is null or ca.codigo = any (p.canales_visibles)
  ),
  calc as (
    select b.*,
           round(b.precio / (1 + b.tasa / 100), 6) as neto,
           round(b.precio * b.comision_pct / 100 + b.comision_fija, 6) as com_canal,
           round(b.precio * b.medio_pct / 100, 6) as com_medio
    from base b
  )
  select p_restaurante, c.id, c.nombre, c.categoria_id, c.categoria, c.tipo,
         c.canal_id, c.canal_codigo, c.canal_nombre, c.fecha, c.tasa,
         c.precio, c.neto, c.costo, c.com_canal, c.com_medio,
         round(c.neto - c.costo - c.com_canal - c.com_medio, 6) as margen,
         case when c.neto > 0 then round((c.neto - c.costo - c.com_canal - c.com_medio) / c.neto * 100, 2) end,
         case when c.neto > 0 then round(c.costo / c.neto * 100, 2) end,
         c.fc_max,
         case when c.neto > 0 then round(c.costo / c.neto * 100, 2) > c.fc_max else c.precio is not null and c.costo > 0 end,
         c.es_ejemplo
  from calc c
  order by c.cat_orden, c.categoria, c.orden, c.nombre, c.canal_orden
$$;

create view public.v_costeo
with (security_invoker = true)
as
  select c.*
  from public.restaurantes r
  cross join lateral public.costeo(r.id) c;

revoke all on public.v_costeo from anon;
grant select on public.v_costeo to authenticated;

-- Productos que usan un insumo, directa o indirectamente (a través de sub-recetas o modificadores).
create or replace function public.productos_que_usan_insumo(p_insumo uuid)
returns table (producto_id uuid, producto text, via text)
language sql
stable
set search_path = ''
as $$
  with recursive subs (subreceta_id, via, nivel) as (
    select si.subreceta_id, s.nombre, 1
    from public.subreceta_items si
    join public.subrecetas s on s.id = si.subreceta_id
    where si.insumo_id = p_insumo and si.activo
    union
    select si.subreceta_id, s.nombre, subs.nivel + 1
    from public.subreceta_items si
    join subs on si.subreceta_hija_id = subs.subreceta_id
    join public.subrecetas s on s.id = si.subreceta_id
    where si.activo and subs.nivel < 5
  )
  select distinct on (x.producto_id) x.producto_id, x.producto, x.via
  from (
    select p.id as producto_id, p.nombre as producto, 'directo'::text as via, 0 as prioridad
    from public.producto_items pi join public.productos p on p.id = pi.producto_id
    where pi.insumo_id = p_insumo and pi.activo and p.activo
    union all
    select p.id, p.nombre, 'sub-receta ' || subs.via, 1
    from public.producto_items pi
    join subs on subs.subreceta_id = pi.subreceta_id
    join public.productos p on p.id = pi.producto_id
    where pi.activo and p.activo
    union all
    select p.id, p.nombre, 'combo', 2
    from public.combo_componentes cc
    join public.productos p on p.id = cc.combo_id
    where cc.activo and p.activo and cc.producto_id in (
      select pi.producto_id from public.producto_items pi
      where pi.activo and (pi.insumo_id = p_insumo or pi.subreceta_id in (select subreceta_id from subs))
    )
  ) x
  order by x.producto_id, x.prioridad
$$;
