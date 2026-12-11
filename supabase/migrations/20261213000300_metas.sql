-- Metas del mes: el admin propone cuánto quiere vender, ganar y cuántos pedidos atender.
-- El Inicio muestra el porcentaje logrado y si va al ritmo para llegar.
alter table public.umbrales
  add column meta_ventas_mes numeric(12,2) check (meta_ventas_mes is null or meta_ventas_mes > 0),
  add column meta_ganancia_mes numeric(12,2) check (meta_ganancia_mes is null or meta_ganancia_mes > 0),
  add column meta_pedidos_mes integer check (meta_pedidos_mes is null or meta_pedidos_mes > 0);

comment on column public.umbrales.meta_ventas_mes is 'Meta de ingresos del mes, con impuestos (S/).';
comment on column public.umbrales.meta_ganancia_mes is 'Meta de ganancia neta real del mes (S/).';
comment on column public.umbrales.meta_pedidos_mes is 'Meta de pedidos cobrados en el mes.';

-- Metas de ejemplo para el local demo.
update public.umbrales u set meta_ventas_mes = 30000, meta_ganancia_mes = 9000, meta_pedidos_mes = 1000
from public.restaurantes r
where r.id = u.restaurante_id and r.es_ejemplo and u.meta_ventas_mes is null;