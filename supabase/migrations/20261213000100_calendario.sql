-- =====================================================================
-- Calendario del local: reuniones, compras, juntas con proveedores y entregas de insumos.
-- Lo ven todos los miembros; lo editan admin, soporte y cajero (quien recibe las entregas).
-- No se borra: "cancelar" deja activo = false y queda en la bitácora.
-- =====================================================================

create table public.eventos (
  id uuid primary key default gen_random_uuid(),
  restaurante_id uuid not null references public.restaurantes (id) on delete cascade,
  titulo text not null check (length(trim(titulo)) between 1 and 120),
  tipo text not null check (tipo in ('reunion', 'compra', 'proveedor', 'envio', 'otro')),
  inicio timestamptz not null,
  fin timestamptz,
  todo_el_dia boolean not null default false,
  proveedor_id uuid,
  lugar text check (lugar is null or length(lugar) <= 120),
  notas text check (notas is null or length(notas) <= 500),
  activo boolean not null default true,
  es_ejemplo boolean not null default false,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  check (fin is null or fin > inicio),
  foreign key (restaurante_id, proveedor_id) references public.proveedores (restaurante_id, id)
);
create index eventos_por_fecha on public.eventos (restaurante_id, inicio) where activo;
select private.configurar_tabla('eventos', null, array['admin', 'soporte', 'cajero']);

-- Borrar datos de ejemplo también quita los eventos de ejemplo.
create or replace function public.borrar_eventos_ejemplo(p_restaurante uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v integer;
begin
  if not private.tiene_rol(p_restaurante, array['admin', 'soporte']) then
    raise exception 'Solo el admin puede borrar los datos de ejemplo.' using errcode = '42501';
  end if;
  delete from public.eventos where restaurante_id = p_restaurante and es_ejemplo;
  get diagnostics v = row_count;
  return v;
end;
$$;
revoke all on function public.borrar_eventos_ejemplo(uuid) from public, anon;
grant execute on function public.borrar_eventos_ejemplo(uuid) to authenticated;

-- Agenda de ejemplo alrededor de la semana actual (hora de Lima), para que la demo se vea viva.
create or replace function private.sembrar_eventos_ejemplo(p_restaurante uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lunes date := date_trunc('week', now() at time zone 'America/Lima')::date;
  v_mercado uuid;
  v_avicola uuid;
  v_carne uuid;
  v_mayorista uuid;
begin
  if exists (select 1 from public.eventos where restaurante_id = p_restaurante and es_ejemplo) then
    return;
  end if;
  select id into v_mercado from public.proveedores where restaurante_id = p_restaurante and nombre ilike 'Mercado%' limit 1;
  select id into v_avicola from public.proveedores where restaurante_id = p_restaurante and nombre ilike 'Avícola%' limit 1;
  select id into v_carne from public.proveedores where restaurante_id = p_restaurante and nombre ilike 'Carnicería%' limit 1;
  select id into v_mayorista from public.proveedores where restaurante_id = p_restaurante and nombre ilike 'Mayorista%' limit 1;

  insert into public.eventos (restaurante_id, titulo, tipo, inicio, fin, todo_el_dia, proveedor_id, lugar, notas, es_ejemplo)
  select p_restaurante, e.titulo, e.tipo,
         ((v_lunes + e.dia) + e.hora) at time zone 'America/Lima',
         case when e.minutos is null then null else ((v_lunes + e.dia) + e.hora + make_interval(mins => e.minutos)) at time zone 'America/Lima' end,
         e.todo, e.prov, e.lugar, e.notas, true
  from (values
    (-7, time '09:00', 60, false, 'Compra de empaques y descartables', 'compra', v_mayorista, null::text, 'Tápers, bolsas kraft y cubiertos para delivery'),
    (-4, time '15:00', 60, false, 'Reunión con el contador', 'reunion', null::uuid, 'Oficina', 'Revisar compras con factura del mes'),
    (0, time '07:30', 60, false, 'Compra de verduras', 'compra', v_mercado, 'Mercado Moshoqueque', 'Papa, lechuga, tomate y cebolla'),
    (1, time '10:00', 30, false, 'Entrega de pollo', 'envio', v_avicola, null, '40 kg de pollo entero'),
    (2, time '16:00', 60, false, 'Reunión de equipo: carta de verano', 'reunion', null, 'Salón', 'Probar la salchipapa especial nueva'),
    (3, time '11:00', 45, false, 'Junta con Mayorista Chiclayo', 'proveedor', v_mayorista, null, 'Negociar precio de salsas y aceite'),
    (4, time '10:00', 30, false, 'Entrega de pollo', 'envio', v_avicola, null, '40 kg de pollo entero'),
    (5, time '08:00', 60, false, 'Compra de carne', 'compra', v_carne, null, 'Carne molida para hamburguesas'),
    (7, time '07:30', 60, false, 'Compra de verduras', 'compra', v_mercado, 'Mercado Moshoqueque', null),
    (8, time '10:00', 30, false, 'Entrega de pollo', 'envio', v_avicola, null, null),
    (9, time '15:30', 90, false, 'Capacitación de caja', 'reunion', null, 'Salón', 'Cierre de caja y pagos con Yape'),
    (12, time '00:00', null, true, 'Inventario de la despensa', 'otro', null, null, 'Contar insumos antes de cerrar el mes')
  ) as e(dia, hora, minutos, todo, titulo, tipo, prov, lugar, notas);
end;
$$;
revoke all on function private.sembrar_eventos_ejemplo(uuid) from public, anon, authenticated;

select private.sembrar_eventos_ejemplo(r.id) from public.restaurantes r
 where r.es_ejemplo and exists (select 1 from public.proveedores p where p.restaurante_id = r.id and p.es_ejemplo);
