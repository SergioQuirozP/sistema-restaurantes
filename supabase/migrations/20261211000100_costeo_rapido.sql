-- Correcciones 01 · Costeo rápido.
-- Medido en la nube: costeo() como admin tardaba ~680 ms con 26 productos (y crece con la carta),
-- porque cada búsqueda interna de costo_producto/costo_componente volvía a evaluar las políticas RLS.
-- Ahora costeo() corre con los permisos de su dueño (sin RLS por fila) y hace UNA sola comprobación
-- al inicio: la persona debe ser admin o soporte de ese restaurante. Si no lo es, no calcula nada.
-- Los resultados no cambian: misma fórmula, mismo redondeo.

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
security definer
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
      and exists (select 1 from r)
  ),
  ca as materialized (
    select ch.id, ch.codigo, ch.nombre, ch.orden, ch.comision_pct, ch.comision_fija,
           coalesce(mp.comision_pct, 0) as medio_pct
    from public.canales ch
    left join public.medios_pago mp on mp.id = ch.medio_pago_referencia_id
    where ch.restaurante_id = p_restaurante and ch.activo
      and exists (select 1 from r)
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

revoke all on function public.costeo(uuid, date) from public, anon;
grant execute on function public.costeo(uuid, date) to authenticated;
