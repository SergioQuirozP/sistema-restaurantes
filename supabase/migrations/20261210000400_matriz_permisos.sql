-- Matriz de permisos de la sección 3 del documento técnico.
-- Es global (igual para todos los restaurantes) y de solo lectura para la app.
-- La interfaz la usa para mostrar u ocultar lo que cada rol puede hacer;
-- la seguridad real sigue estando en las políticas RLS de cada tabla.

create table public.permisos_rol (
  accion text not null,
  descripcion text not null,
  rol text not null check (rol in ('admin', 'cajero', 'mozo', 'cocina', 'soporte')),
  nivel text not null check (nivel in ('si', 'no', 'con_motivo', 'con_pin_admin', 'parcial')),
  detalle text,
  orden integer not null default 0,
  primary key (accion, rol)
);

alter table public.permisos_rol enable row level security;
revoke all on public.permisos_rol from anon, authenticated;
grant select on public.permisos_rol to authenticated;
create policy permisos_rol_lectura on public.permisos_rol for select to authenticated using (true);

insert into public.permisos_rol (accion, descripcion, orden, rol, nivel, detalle)
select a.accion, a.descripcion, a.orden, r.rol, r.nivel, r.detalle
from (values
  ('ver_panel',             'Ver panel del dueño y reportes',            1),
  ('cambiar_carta',         'Cambiar precios, carta, recetas',           2),
  ('caja',                  'Abrir y cerrar caja, cobrar',               3),
  ('tomar_pedidos',         'Tomar pedidos, abrir mesas',                4),
  ('cocina',                'Ver pantalla de cocina y cambiar estados',  5),
  ('marcar_agotado',        'Marcar producto agotado',                   6),
  ('anular_tras_cocina',    'Anular después de cocina',                  7),
  ('anular_tras_cobro',     'Anular después de cobrar',                  8),
  ('descuentos',            'Descuentos y cortesías',                    9),
  ('compras_mermas',        'Registrar compras, mermas, producción',    10),
  ('conteo_inventario',     'Conteo de inventario',                     11),
  ('gastos_fijos',          'Gastos fijos',                             12),
  ('asistente_ia',          'Asistente IA',                             13),
  ('configuracion',         'Configuración, usuarios, umbrales',        14)
) as a (accion, descripcion, orden)
join (values
  ('ver_panel','admin','si',null), ('ver_panel','cajero','no',null), ('ver_panel','mozo','no',null), ('ver_panel','cocina','no',null), ('ver_panel','soporte','si',null),
  ('cambiar_carta','admin','si',null), ('cambiar_carta','cajero','no',null), ('cambiar_carta','mozo','no',null), ('cambiar_carta','cocina','no',null), ('cambiar_carta','soporte','si','Queda en bitácora'),
  ('caja','admin','si',null), ('caja','cajero','si',null), ('caja','mozo','no',null), ('caja','cocina','no',null), ('caja','soporte','no',null),
  ('tomar_pedidos','admin','si',null), ('tomar_pedidos','cajero','si',null), ('tomar_pedidos','mozo','si',null), ('tomar_pedidos','cocina','no',null), ('tomar_pedidos','soporte','no',null),
  ('cocina','admin','si',null), ('cocina','cajero','no',null), ('cocina','mozo','no',null), ('cocina','cocina','si',null), ('cocina','soporte','no',null),
  ('marcar_agotado','admin','si',null), ('marcar_agotado','cajero','si',null), ('marcar_agotado','mozo','no',null), ('marcar_agotado','cocina','si',null), ('marcar_agotado','soporte','no',null),
  ('anular_tras_cocina','admin','si',null), ('anular_tras_cocina','cajero','con_motivo',null), ('anular_tras_cocina','mozo','con_motivo',null), ('anular_tras_cocina','cocina','no',null), ('anular_tras_cocina','soporte','no',null),
  ('anular_tras_cobro','admin','si',null), ('anular_tras_cobro','cajero','no',null), ('anular_tras_cobro','mozo','no',null), ('anular_tras_cobro','cocina','no',null), ('anular_tras_cobro','soporte','no',null),
  ('descuentos','admin','si',null), ('descuentos','cajero','con_pin_admin',null), ('descuentos','mozo','no',null), ('descuentos','cocina','no',null), ('descuentos','soporte','no',null),
  ('compras_mermas','admin','si',null), ('compras_mermas','cajero','si',null), ('compras_mermas','mozo','no',null), ('compras_mermas','cocina','si',null), ('compras_mermas','soporte','no',null),
  ('conteo_inventario','admin','si',null), ('conteo_inventario','cajero','si',null), ('conteo_inventario','mozo','no',null), ('conteo_inventario','cocina','si',null), ('conteo_inventario','soporte','no',null),
  ('gastos_fijos','admin','si',null), ('gastos_fijos','cajero','no',null), ('gastos_fijos','mozo','no',null), ('gastos_fijos','cocina','no',null), ('gastos_fijos','soporte','si',null),
  ('asistente_ia','admin','si','Todo'), ('asistente_ia','cajero','parcial','Solo stock y ventas del turno'), ('asistente_ia','mozo','no',null), ('asistente_ia','cocina','parcial','Solo stock'), ('asistente_ia','soporte','si',null),
  ('configuracion','admin','si',null), ('configuracion','cajero','no',null), ('configuracion','mozo','no',null), ('configuracion','cocina','no',null), ('configuracion','soporte','si',null)
) as r (accion, rol, nivel, detalle) on r.accion = a.accion;

-- ¿El usuario actual puede hacer esta acción en este restaurante? (con motivo / PIN del admin cuenta como sí).
create or replace function private.puede(p_restaurante uuid, p_accion text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.usuarios_restaurante ur
    join public.permisos_rol p on p.rol = ur.rol and p.accion = p_accion
    where ur.user_id = (select auth.uid())
      and ur.restaurante_id = p_restaurante
      and ur.activo
      and p.nivel <> 'no'
  );
$$;
revoke all on function private.puede(uuid, text) from public, anon;
grant execute on function private.puede(uuid, text) to authenticated, service_role;
