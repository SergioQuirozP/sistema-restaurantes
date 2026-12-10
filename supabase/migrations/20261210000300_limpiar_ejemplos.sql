-- =====================================================================
-- Limpieza de datos de ejemplo (npm run limpiar-ejemplos).
-- Borra solo filas con es_ejemplo = true; nunca toca datos reales.
-- La bitácora no se borra nunca (es de solo inserción).
-- Devuelve los usuarios de auth que se quedaron sin ninguna membresía,
-- para que el script los elimine con la API de administración.
-- Solo la ejecuta el dueño de la base (no la API).
-- =====================================================================
create or replace function private.limpiar_ejemplos()
returns table (user_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuarios uuid[];
begin
  select coalesce(array_agg(distinct ur.user_id), '{}') into v_usuarios
  from public.usuarios_restaurante ur
  where ur.es_ejemplo
    and not exists (
      select 1 from public.usuarios_restaurante o
      where o.user_id = ur.user_id and not o.es_ejemplo
    );

  delete from public.historial_costos where es_ejemplo;
  delete from public.insumo_alias where es_ejemplo;
  delete from public.producto_precios where es_ejemplo;
  delete from public.producto_modificadores where es_ejemplo;
  delete from public.combo_componentes where es_ejemplo;
  delete from public.producto_items where es_ejemplo;
  delete from public.modificadores where es_ejemplo;
  delete from public.grupos_modificadores where es_ejemplo;
  delete from public.productos where es_ejemplo;
  delete from public.categorias_carta where es_ejemplo;
  delete from public.subreceta_items where es_ejemplo;
  delete from public.subrecetas where es_ejemplo;
  delete from public.cargos_adicionales where es_ejemplo;
  delete from public.insumos where es_ejemplo;
  delete from public.proveedores where es_ejemplo;
  delete from public.gastos_fijos where es_ejemplo;
  delete from public.mesas where es_ejemplo;
  delete from public.zonas where es_ejemplo;
  delete from public.motivos where es_ejemplo;
  delete from public.umbrales where es_ejemplo;
  delete from public.tasas_impuesto where es_ejemplo;
  delete from public.canales where es_ejemplo;
  delete from public.medios_pago where es_ejemplo;
  delete from public.estaciones where es_ejemplo;
  delete from public.usuarios_restaurante where es_ejemplo;
  delete from public.restaurantes where es_ejemplo;

  return query select unnest(v_usuarios);
end;
$$;
revoke all on function private.limpiar_ejemplos() from public, anon, authenticated, service_role;
