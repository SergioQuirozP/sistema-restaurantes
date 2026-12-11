-- Sistema unificado · Parte 1: Carta y Costos, Despensa, datos de ejemplo y bitácora con nombres.
-- No cambia ninguna regla de impuestos: el precio neto sigue saliendo de tasas_impuesto (IGV + IPM)
-- y el costo de los insumos sigue usando el crédito fiscal configurado en el local.

-- ---------------------------------------------------------------------
-- 1. Empaques por canal
-- Cada plato puede llevar empaques distintos según el canal. Ej.: en Rappi, caja + bolsa + servilletas;
-- en Salón, nada. Su costo se suma al costo del plato en ese canal.
-- ---------------------------------------------------------------------
create table public.producto_empaques (
  id uuid primary key default gen_random_uuid(),
  restaurante_id uuid not null references public.restaurantes (id) on delete cascade,
  producto_id uuid not null,
  canal_id uuid not null,
  insumo_id uuid not null,
  cantidad numeric(12,3) not null default 1 check (cantidad > 0 and cantidad <= 1000),
  activo boolean not null default true,
  es_ejemplo boolean not null default false,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  unique (restaurante_id, id),
  foreign key (restaurante_id, producto_id) references public.productos (restaurante_id, id),
  foreign key (restaurante_id, canal_id) references public.canales (restaurante_id, id),
  foreign key (restaurante_id, insumo_id) references public.insumos (restaurante_id, id)
);
create unique index producto_empaques_unico on public.producto_empaques (producto_id, canal_id, insumo_id) where activo;
create index producto_empaques_producto_idx on public.producto_empaques (producto_id) where activo;
create index producto_empaques_insumo_idx on public.producto_empaques (insumo_id);
comment on table public.producto_empaques is
  'Empaques que lleva un plato en un canal (táper, bolsa, cubiertos). En Salón normalmente no lleva ninguno.';

select private.configurar_tabla('producto_empaques', array['cajero', 'cocina'], array['admin', 'soporte']);

-- ---------------------------------------------------------------------
-- 2. Semáforo sobre la ganancia real
-- Verde: margen neto >= margen_neto_ok_pct. Ámbar: entre los dos. Rojo: menos de margen_neto_min_pct o pérdida.
-- ---------------------------------------------------------------------
alter table public.umbrales
  add column margen_neto_min_pct numeric(5,2) not null default 25 check (margen_neto_min_pct between 0 and 100),
  add column margen_neto_ok_pct numeric(5,2) not null default 40 check (margen_neto_ok_pct between 0 and 100);
alter table public.umbrales
  add constraint umbrales_margen_orden check (margen_neto_ok_pct >= margen_neto_min_pct);
comment on column public.umbrales.margen_neto_min_pct is
  'Debajo de este margen neto (después de IGV, insumos, empaques y comisión) el plato sale en rojo.';
comment on column public.umbrales.margen_neto_ok_pct is
  'Desde este margen neto el plato sale en verde. Entre los dos, ámbar.';

-- ---------------------------------------------------------------------
-- 3. Costeo real por plato y canal: costeo() + empaques del canal + semáforo sobre el margen neto.
-- Mismas comprobaciones que costeo(): solo admin y soporte ven algo.
-- ---------------------------------------------------------------------
create or replace function public.costeo_real(p_restaurante uuid, p_fecha date default null)
returns table (
  producto_id uuid,
  producto text,
  categoria_id uuid,
  categoria text,
  tipo text,
  agotado boolean,
  canal_id uuid,
  canal_codigo text,
  canal text,
  canal_orden integer,
  tasa_total_pct numeric,
  precio numeric,
  precio_neto numeric,
  impuesto numeric,
  costo_receta numeric,
  costo_empaque numeric,
  comision_canal numeric,
  comision_medio numeric,
  ganancia numeric,
  margen_pct numeric,
  food_cost_pct numeric,
  food_cost_max_pct numeric,
  semaforo text,
  es_ejemplo boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with c as materialized (
    select * from public.costeo(p_restaurante, p_fecha)
  ),
  u as materialized (
    select coalesce(max(x.margen_neto_min_pct), 25) as mn, coalesce(max(x.margen_neto_ok_pct), 40) as ok
    from public.umbrales x where x.restaurante_id = p_restaurante
  ),
  e as materialized (
    select pe.producto_id, pe.canal_id,
           sum(public.costo_componente(pe.insumo_id, null, pe.cantidad, i.unidad_uso)) as costo
    from public.producto_empaques pe
    join public.insumos i on i.id = pe.insumo_id
    where pe.restaurante_id = p_restaurante and pe.activo
      and exists (select 1 from c)
    group by pe.producto_id, pe.canal_id
  ),
  x as (
    select c.*, coalesce(e.costo, 0) as emp, pr.agotado, ch.orden as orden_canal,
           round(c.margen - coalesce(e.costo, 0), 6) as gan
    from c
    join public.productos pr on pr.id = c.producto_id
    join public.canales ch on ch.id = c.canal_id
    left join e on e.producto_id = c.producto_id and e.canal_id = c.canal_id
  )
  select x.producto_id, x.producto, x.categoria_id, x.categoria, x.tipo, x.agotado,
         x.canal_id, x.canal_codigo, x.canal, x.orden_canal, x.tasa_total_pct,
         x.precio, x.precio_neto,
         case when x.precio is not null then round(x.precio - x.precio_neto, 6) end,
         x.costo, x.emp, x.comision_canal, x.comision_medio,
         case when x.precio is not null then x.gan end,
         case when x.precio_neto > 0 then round(x.gan / x.precio_neto * 100, 2) end,
         x.food_cost_pct, x.food_cost_max_pct,
         case
           when x.precio is null then 'sin_precio'
           when x.gan <= 0 or x.precio_neto <= 0 then 'rojo'
           when round(x.gan / x.precio_neto * 100, 2) < u.mn then 'rojo'
           when round(x.gan / x.precio_neto * 100, 2) < u.ok then 'ambar'
           else 'verde'
         end,
         x.es_ejemplo
  from x cross join u
$$;
revoke all on function public.costeo_real(uuid, date) from public, anon;
grant execute on function public.costeo_real(uuid, date) to authenticated;

-- ---------------------------------------------------------------------
-- 4. Borrar datos de ejemplo de UN restaurante (botón de 1 clic en la barra superior).
-- Borra la carta, la despensa y los gastos de ejemplo. No toca el local, las personas,
-- los canales, los impuestos ni la bitácora. Solo admin o soporte.
-- ---------------------------------------------------------------------
create or replace function public.hay_datos_ejemplo(p_restaurante uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.tiene_rol(p_restaurante, array['admin', 'soporte']) and (
    exists (select 1 from public.productos where restaurante_id = p_restaurante and es_ejemplo)
    or exists (select 1 from public.insumos where restaurante_id = p_restaurante and es_ejemplo)
    or exists (select 1 from public.subrecetas where restaurante_id = p_restaurante and es_ejemplo)
    or exists (select 1 from public.proveedores where restaurante_id = p_restaurante and es_ejemplo)
  )
$$;
revoke all on function public.hay_datos_ejemplo(uuid) from public, anon;
grant execute on function public.hay_datos_ejemplo(uuid) to authenticated;

create or replace function public.borrar_datos_ejemplo(p_restaurante uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_platos integer;
  v_insumos integer;
begin
  if not private.tiene_rol(p_restaurante, array['admin', 'soporte']) then
    raise exception 'Solo el admin puede borrar los datos de ejemplo.' using errcode = '42501';
  end if;
  select count(*) into v_platos from public.productos where restaurante_id = p_restaurante and es_ejemplo;
  select count(*) into v_insumos from public.insumos where restaurante_id = p_restaurante and es_ejemplo;

  -- Lo que es de ejemplo pero cuelga de datos reales también se va (y al revés no se toca).
  delete from public.producto_empaques where restaurante_id = p_restaurante and (es_ejemplo
    or producto_id in (select id from public.productos where restaurante_id = p_restaurante and es_ejemplo)
    or insumo_id in (select id from public.insumos where restaurante_id = p_restaurante and es_ejemplo));
  delete from public.historial_costos where restaurante_id = p_restaurante and es_ejemplo;
  delete from public.insumo_alias where restaurante_id = p_restaurante and es_ejemplo;
  delete from public.producto_precios where restaurante_id = p_restaurante and es_ejemplo;
  delete from public.producto_modificadores where restaurante_id = p_restaurante and es_ejemplo;
  delete from public.combo_componentes where restaurante_id = p_restaurante and es_ejemplo;
  delete from public.producto_items where restaurante_id = p_restaurante and es_ejemplo;
  delete from public.modificadores where restaurante_id = p_restaurante and es_ejemplo;
  delete from public.grupos_modificadores where restaurante_id = p_restaurante and es_ejemplo;
  delete from public.productos where restaurante_id = p_restaurante and es_ejemplo;
  delete from public.categorias_carta where restaurante_id = p_restaurante and es_ejemplo
    and not exists (select 1 from public.productos p where p.categoria_id = categorias_carta.id);
  delete from public.subreceta_items where restaurante_id = p_restaurante and es_ejemplo;
  delete from public.subrecetas where restaurante_id = p_restaurante and es_ejemplo;
  -- Los cargos (ej.: "Empaque para llevar") se quedan, solo pierden el insumo de ejemplo.
  update public.cargos_adicionales set insumo_id = null, cantidad_insumo = null
   where restaurante_id = p_restaurante
     and insumo_id in (select id from public.insumos where restaurante_id = p_restaurante and es_ejemplo);
  delete from public.insumos where restaurante_id = p_restaurante and es_ejemplo;
  delete from public.proveedores where restaurante_id = p_restaurante and es_ejemplo
    and not exists (select 1 from public.insumos i where i.proveedor_id = proveedores.id);
  delete from public.gastos_fijos where restaurante_id = p_restaurante and es_ejemplo;

  perform private.escribir_bitacora(p_restaurante, 'borrar_ejemplos', null, null, null,
    jsonb_build_object('platos', v_platos, 'insumos', v_insumos), false);
  return jsonb_build_object('platos', v_platos, 'insumos', v_insumos);
end;
$$;
revoke all on function public.borrar_datos_ejemplo(uuid) from public, anon;
grant execute on function public.borrar_datos_ejemplo(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 5. Bitácora con nombres exactos: para las filas "hijas" (ingrediente de una receta, componente
-- de un combo, empaque…) devuelve de qué plato, sub-receta o insumo se trata.
-- Corre con los permisos de quien lee (la bitácora ya es solo para admin y soporte).
-- ---------------------------------------------------------------------
create or replace function public.contexto_bitacora(p_tabla text, p_registro uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select coalesce(case p_tabla
    when 'producto_items' then (
      select jsonb_build_object('producto', p.nombre, 'componente', coalesce(i.nombre, s.nombre))
      from public.producto_items x join public.productos p on p.id = x.producto_id
      left join public.insumos i on i.id = x.insumo_id left join public.subrecetas s on s.id = x.subreceta_id
      where x.id = p_registro)
    when 'subreceta_items' then (
      select jsonb_build_object('subreceta', s.nombre, 'componente', coalesce(i.nombre, h.nombre))
      from public.subreceta_items x join public.subrecetas s on s.id = x.subreceta_id
      left join public.insumos i on i.id = x.insumo_id left join public.subrecetas h on h.id = x.subreceta_hija_id
      where x.id = p_registro)
    when 'combo_componentes' then (
      select jsonb_build_object('combo', c.nombre, 'componente', p.nombre)
      from public.combo_componentes x join public.productos c on c.id = x.combo_id join public.productos p on p.id = x.producto_id
      where x.id = p_registro)
    when 'producto_modificadores' then (
      select jsonb_build_object('producto', p.nombre, 'componente', g.nombre)
      from public.producto_modificadores x join public.productos p on p.id = x.producto_id
      join public.grupos_modificadores g on g.id = x.grupo_id
      where x.id = p_registro)
    when 'producto_empaques' then (
      select jsonb_build_object('producto', p.nombre, 'componente', i.nombre, 'canal', ch.nombre)
      from public.producto_empaques x join public.productos p on p.id = x.producto_id
      join public.insumos i on i.id = x.insumo_id join public.canales ch on ch.id = x.canal_id
      where x.id = p_registro)
    when 'modificadores' then (
      select jsonb_build_object('grupo', g.nombre)
      from public.modificadores x join public.grupos_modificadores g on g.id = x.grupo_id
      where x.id = p_registro)
    when 'mesas' then (
      select jsonb_build_object('zona', z.nombre)
      from public.mesas x join public.zonas z on z.id = x.zona_id
      where x.id = p_registro)
  end, '{}'::jsonb)
$$;
revoke all on function public.contexto_bitacora(text, uuid) from public, anon;
grant execute on function public.contexto_bitacora(text, uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 6. Empaques de ejemplo para el Restaurante Demo (y cualquier local de ejemplo).
-- Para llevar, delivery y apps: bolsa + servilletas; hamburguesas con caja; papas y salchipapas con envase.
-- ---------------------------------------------------------------------
create or replace function private.sembrar_empaques_ejemplo(p_restaurante uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.producto_empaques (restaurante_id, producto_id, canal_id, insumo_id, cantidad, es_ejemplo)
  select p.restaurante_id, p.id, ch.id, i.id, e.cantidad, true
  from public.productos p
  join public.categorias_carta cc on cc.id = p.categoria_id
  join public.canales ch on ch.restaurante_id = p.restaurante_id
   and ch.codigo in ('para_llevar', 'delivery_propio', 'pedidosya', 'rappi')
  cross join lateral (values
      ('Bolsa kraft para llevar', 1::numeric, true),
      ('Servilletas', 2::numeric, true),
      ('Caja para hamburguesa', 1::numeric, public.normalizar(cc.nombre) like '%hamburguesa%'),
      ('Envase térmico para papas', 1::numeric, public.normalizar(cc.nombre) similar to '%(salchipapa|broaster|alita)%')
  ) as e (insumo, cantidad, aplica)
  join public.insumos i on i.restaurante_id = p.restaurante_id and i.nombre = e.insumo and i.activo
  where p.restaurante_id = p_restaurante and p.es_ejemplo and p.activo and p.tipo <> 'bebida' and e.aplica
  on conflict do nothing;
end;
$$;
revoke all on function private.sembrar_empaques_ejemplo(uuid) from public, anon, authenticated;

select private.sembrar_empaques_ejemplo(r.id) from public.restaurantes r where r.es_ejemplo;

-- ---------------------------------------------------------------------
-- 7. Alerta de subida de precio de insumos: los que subieron más que el umbral en los últimos días,
-- con los platos que los usan y si alguno quedó en rojo. Solo admin y soporte.
-- ---------------------------------------------------------------------
create or replace function public.alertas_subida_insumos(p_restaurante uuid, p_dias integer default 14)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with ok as materialized (
    select private.tiene_rol(p_restaurante, array['admin', 'soporte']) as si
  ),
  u as materialized (
    select coalesce(max(x.subida_costo_insumo_pct), 10) as pct from public.umbrales x where x.restaurante_id = p_restaurante
  ),
  h as (
    select hc.insumo_id, hc.costo_uso, hc.fecha,
           lag(hc.costo_uso) over (partition by hc.insumo_id order by hc.fecha, hc.id) as previo,
           row_number() over (partition by hc.insumo_id order by hc.fecha desc, hc.id desc) as n
    from public.historial_costos hc
    where hc.restaurante_id = p_restaurante and (select si from ok)
  ),
  s as materialized (
    select h.* from h cross join u
    where h.n = 1 and h.previo > 0 and h.costo_uso > h.previo * (1 + u.pct / 100)
      and h.fecha > now() - make_interval(days => greatest(1, least(coalesce(p_dias, 14), 90)))
  ),
  cr as materialized (
    select c.producto_id, bool_or(c.semaforo = 'rojo') as rojo
    from public.costeo_real(p_restaurante) c
    where exists (select 1 from s)
    group by c.producto_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'insumo_id', i.id, 'insumo', i.nombre, 'unidad', i.unidad_uso,
      'antes', s.previo, 'ahora', s.costo_uso,
      'subida_pct', round((s.costo_uso / s.previo - 1) * 100, 1),
      'fecha', s.fecha,
      'platos', (
        select coalesce(jsonb_agg(jsonb_build_object('producto_id', q.producto_id, 'producto', q.producto, 'rojo', coalesce(cr.rojo, false))
                                  order by coalesce(cr.rojo, false) desc, q.producto), '[]'::jsonb)
        from public.productos_que_usan_insumo(i.id) q
        left join cr on cr.producto_id = q.producto_id
      )
    ) order by s.fecha desc), '[]'::jsonb)
  from s join public.insumos i on i.id = s.insumo_id and i.activo
$$;
revoke all on function public.alertas_subida_insumos(uuid, integer) from public, anon;
grant execute on function public.alertas_subida_insumos(uuid, integer) to authenticated;