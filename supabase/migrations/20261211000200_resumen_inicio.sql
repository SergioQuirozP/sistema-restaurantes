-- Correcciones 01 · Bloque 5: resumen del Inicio ("la plata primero").
-- Una sola función para toda la pantalla de Inicio. Hoy entrega el modo "Antes de vender":
-- cuánto te queda por cada plato vendido en cada canal (precio sin impuestos − insumos − comisiones).
-- El prompt 2 (ventas) completará 'ventas' con ingresos, inversión en insumos (costo teórico congelado),
-- lo que te quedó, platos vendidos y ticket promedio, del periodo y del periodo anterior.
-- Corre con los permisos de quien la llama: los números salen de costeo(), que ya comprueba que sea admin o soporte.

create or replace function public.resumen_inicio(p_restaurante uuid, p_desde date, p_hasta date)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with c as materialized (
    select * from public.costeo(p_restaurante, p_hasta)
  ),
  con_precio as (
    select c.producto_id, c.producto, c.categoria, c.canal, c.precio, c.precio_neto, c.costo,
           coalesce(c.comision_canal, 0) + coalesce(c.comision_medio, 0) as comision,
           c.margen, c.margen_pct, c.food_cost_pct, c.sobre_umbral
      from c
     where c.precio is not null
  ),
  platos as (
    select p.producto_id, p.producto, p.categoria,
           max(p.margen) as ganancia,
           (array_agg(p.canal order by p.margen desc, p.canal))[1] as mejor_canal,
           jsonb_agg(
             jsonb_build_object(
               'canal', p.canal,
               'precio', p.precio,
               'precio_neto', p.precio_neto,
               'costo', p.costo,
               'comision', p.comision,
               'ganancia', p.margen,
               'margen_pct', p.margen_pct,
               'food_cost_pct', p.food_cost_pct,
               'sobre_umbral', p.sobre_umbral
             )
             order by p.margen desc, p.canal
           ) as canales
      from con_precio p
     group by p.producto_id, p.producto, p.categoria
  )
  select jsonb_build_object(
    'desde', p_desde,
    'hasta', p_hasta,
    'hay_ventas', false,
    'ventas', null,
    'platos', coalesce(
      (select jsonb_agg(
                jsonb_build_object(
                  'producto_id', x.producto_id,
                  'producto', x.producto,
                  'categoria', x.categoria,
                  'mejor_canal', x.mejor_canal,
                  'ganancia', x.ganancia,
                  'canales', x.canales
                )
                order by x.ganancia desc, x.producto
              )
         from platos x),
      '[]'::jsonb
    ),
    'alertas', jsonb_build_object(
      'productos', (select count(distinct c.producto_id) from c),
      'sobre_umbral', (select count(distinct c.producto_id) from c where c.sobre_umbral),
      'sin_precio', (select count(*) from (select c.producto_id from c group by c.producto_id having bool_and(c.precio is null)) s),
      'sin_receta', (select count(distinct c.producto_id) from c where c.costo = 0 and c.tipo <> 'combo'),
      'pierden', (select count(distinct c.producto_id) from c where c.margen < 0),
      'food_cost_max_pct', (select max(c.food_cost_max_pct) from c),
      'food_cost_promedio', (select round(avg(c.food_cost_pct), 1) from c)
    )
  )
$$;

comment on function public.resumen_inicio(uuid, date, date) is
  'Resumen del Inicio. Hoy: ganancia por plato y canal (Antes de vender) y alertas. El prompt 2 completa ventas del periodo y del anterior.';

revoke all on function public.resumen_inicio(uuid, date, date) from public, anon;
grant execute on function public.resumen_inicio(uuid, date, date) to authenticated;
