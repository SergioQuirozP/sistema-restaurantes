-- =====================================================================
-- Datos de ejemplo (es_ejemplo = true). Se borran con: npm run limpiar-ejemplos
-- Requisito: los usuarios de auth ya deben existir (los crea scripts/db.ts):
--   admin@restaurante-demo.test, cajero@restaurante-demo.test,
--   mozo1@restaurante-demo.test, mozo2@restaurante-demo.test,
--   cocina@restaurante-demo.test, soporte@luvio.test, admin@restaurante-demo2.test
-- PIN de ejemplo: admin 1111 · cajero 2222 · mozo 1: 3333 · mozo 2: 4444 ·
--                 cocina 5555 · soporte 9999 · admin del Demo 2: 1212
-- Precios de compra aproximados de Chiclayo, diciembre de 2026.
-- =====================================================================

insert into public.restaurantes (id, nombre, razon_social, ciudad, regimen_tributario, usa_credito_fiscal, tipo, modos_atencion, modo_por_defecto_caja, dias_operacion_mes, es_ejemplo)
values
  ('11111111-1111-4111-8111-111111111111', 'Restaurante Demo', 'Comidas Rápidas Demo S.A.C.', 'Chiclayo', 'mype', true, 'comida_rapida', 'ambos', 'mostrador', 26, true),
  ('22222222-2222-4222-8222-222222222222', 'Restaurante Demo 2', null, 'Chiclayo', 'mype', true, 'cafeteria', 'mostrador', 'mostrador', 26, true);

-- Usuarios del restaurante (los PIN se guardan como hash bcrypt)
insert into public.usuarios_restaurante (user_id, restaurante_id, rol, nombre_visible, avatar, pin_hash, es_ejemplo)
select u.id, v.rid::uuid, v.rol, v.nombre, v.avatar, extensions.crypt(v.pin, extensions.gen_salt('bf', 8)), true
from (values
  ('admin@restaurante-demo.test',  '11111111-1111-4111-8111-111111111111', 'admin',   'Rosa Chávez',     'clay-01', '1111'),
  ('cajero@restaurante-demo.test', '11111111-1111-4111-8111-111111111111', 'cajero',  'Luis Vílchez',    'clay-02', '2222'),
  ('mozo1@restaurante-demo.test',  '11111111-1111-4111-8111-111111111111', 'mozo',    'Ana Sandoval',    'clay-03', '3333'),
  ('mozo2@restaurante-demo.test',  '11111111-1111-4111-8111-111111111111', 'mozo',    'Jorge Puicón',    'clay-04', '4444'),
  ('cocina@restaurante-demo.test', '11111111-1111-4111-8111-111111111111', 'cocina',  'Carmen Llontop',  'clay-05', '5555'),
  ('soporte@luvio.test',           '11111111-1111-4111-8111-111111111111', 'soporte', 'Soporte Luvio',   'clay-06', '9999'),
  ('soporte@luvio.test',           '22222222-2222-4222-8222-222222222222', 'soporte', 'Soporte Luvio',   'clay-06', '9999'),
  ('admin@restaurante-demo2.test', '22222222-2222-4222-8222-222222222222', 'admin',   'Admin Demo 2',    'clay-07', '1212')
) as v(email, rid, rol, nombre, avatar, pin)
join auth.users u on u.email = v.email;

-- Zonas y mesas
insert into public.zonas (restaurante_id, nombre, orden, es_ejemplo) values
  ('11111111-1111-4111-8111-111111111111', 'Salón', 1, true),
  ('11111111-1111-4111-8111-111111111111', 'Terraza', 2, true);

insert into public.mesas (restaurante_id, zona_id, numero, capacidad, pos_x, pos_y, forma, es_ejemplo)
select z.restaurante_id, z.id, v.numero, v.cap, v.x, v.y, v.forma, true
from (values
  ('Salón', '1', 4, 0, 0, 'cuadrada'), ('Salón', '2', 4, 2, 0, 'cuadrada'), ('Salón', '3', 4, 4, 0, 'cuadrada'),
  ('Salón', '4', 2, 6, 0, 'redonda'), ('Salón', '5', 6, 0, 2, 'cuadrada'), ('Salón', '6', 4, 2, 2, 'cuadrada'),
  ('Salón', '7', 4, 4, 2, 'cuadrada'), ('Salón', '8', 2, 6, 2, 'redonda'),
  ('Terraza', '9', 4, 0, 0, 'redonda'), ('Terraza', '10', 4, 2, 0, 'redonda'),
  ('Terraza', '11', 6, 4, 0, 'cuadrada'), ('Terraza', '12', 2, 6, 0, 'redonda')
) as v(zona, numero, cap, x, y, forma)
join public.zonas z on z.nombre = v.zona and z.restaurante_id = '11111111-1111-4111-8111-111111111111';

-- Ticketeras (solo configuración; la impresión llega en el siguiente prompt)
update public.estaciones set ticketera_nombre = 'Epson TM-T20 cocina', ticketera_conexion = 'red', ticketera_ip = '192.168.1.50'
where restaurante_id = '11111111-1111-4111-8111-111111111111' and nombre = 'Cocina caliente';
update public.estaciones set ticketera_nombre = 'Ticketera barra', ticketera_conexion = 'usb'
where restaurante_id = '11111111-1111-4111-8111-111111111111' and nombre = 'Barra';

-- Proveedores
insert into public.proveedores (restaurante_id, nombre, ruc, telefono, notas, es_ejemplo)
select '11111111-1111-4111-8111-111111111111', v.nombre, v.ruc, v.tel, v.notas, true
from (values
  ('Mercado Moshoqueque', null, null, 'Compra diaria de verduras, sin factura'),
  ('Avícola del Norte', '20601234561', '074 231456', 'Entrega martes y viernes'),
  ('Carnicería La Norteña', null, '979 123 456', null),
  ('Mayorista Chiclayo', '20487654321', '074 205530', 'Abarrotes, salsas y embutidos con factura'),
  ('Panadería El Trigal', null, '958 765 432', 'Pan fresco todos los días a las 9:00'),
  ('Bebidas Lambayeque', '20512345678', '074 220011', null),
  ('Empaques del Norte', '20598765432', '074 263344', null)
) as v(nombre, ruc, tel, notas);

-- Insumos: precio de compra por "cantidad comprada" en la unidad de compra
insert into public.insumos (restaurante_id, nombre, categoria, unidad_compra, unidad_uso, factor_conversion, rendimiento_pct,
                            precio_compra, cantidad_compra, precio_incluye_igv, proveedor_id, stock_minimo, perecible, es_ejemplo)
select '11111111-1111-4111-8111-111111111111', v.nombre, v.cat, v.uc, v.uu, v.f, v.rend, v.precio, v.cant, v.igv, pv.id, v.smin, v.per, true
from (values
  ('Papa blanca para freír',         'Verduras',          'kg',  'g',   1000, 80, 75.00, 50,   false, 'Mercado Moshoqueque', 20000, true),
  ('Papa amarilla',                  'Verduras',          'kg',  'g',   1000, 78, 4.50,  1,    false, 'Mercado Moshoqueque', 3000,  true),
  ('Lechuga americana',              'Verduras',          'und', 'g',   450,  70, 2.50,  1,    false, 'Mercado Moshoqueque', 1000,  true),
  ('Tomate',                         'Verduras',          'kg',  'g',   1000, 90, 3.50,  1,    false, 'Mercado Moshoqueque', 3000,  true),
  ('Cebolla roja',                   'Verduras',          'kg',  'g',   1000, 85, 2.80,  1,    false, 'Mercado Moshoqueque', 3000,  true),
  ('Limón',                          'Verduras',          'kg',  'g',   1000, 45, 4.00,  1,    false, 'Mercado Moshoqueque', 2000,  true),
  ('Ají amarillo',                   'Verduras',          'kg',  'g',   1000, 75, 8.00,  1,    false, 'Mercado Moshoqueque', 500,   true),
  ('Ajo pelado',                     'Verduras',          'kg',  'g',   1000, 95, 12.00, 1,    false, 'Mercado Moshoqueque', 300,   true),
  ('Piña',                           'Frutas',            'und', 'g',   1500, 55, 4.50,  1,    false, 'Mercado Moshoqueque', 1500,  true),
  ('Pollo entero',                   'Carnes y aves',     'kg',  'g',   1000, 75, 10.90, 1,    true,  'Avícola del Norte',   10000, true),
  ('Alitas de pollo',                'Carnes y aves',     'kg',  'g',   1000, 95, 14.50, 1,    true,  'Avícola del Norte',   5000,  true),
  ('Pechuga de pollo',               'Carnes y aves',     'kg',  'g',   1000, 90, 17.90, 1,    true,  'Avícola del Norte',   3000,  true),
  ('Carne molida especial',          'Carnes y aves',     'kg',  'g',   1000, 95, 26.00, 1,    false, 'Carnicería La Norteña', 5000, true),
  ('Salchicha tipo hot dog',         'Embutidos',         'kg',  'g',   1000, 100, 14.90, 1,   true,  'Mayorista Chiclayo',  3000,  true),
  ('Chorizo parrillero',             'Embutidos',         'kg',  'g',   1000, 98, 22.00, 1,    true,  'Mayorista Chiclayo',  2000,  true),
  ('Tocino ahumado',                 'Embutidos',         'kg',  'g',   1000, 95, 42.00, 1,    true,  'Mayorista Chiclayo',  1000,  true),
  ('Pan de hamburguesa',             'Panadería',         'und', 'und', 1,    100, 7.50, 6,    false, 'Panadería El Trigal', 30,    true),
  ('Queso edam en láminas',          'Lácteos y huevos',  'kg',  'g',   1000, 100, 38.00, 1,   true,  'Mayorista Chiclayo',  1000,  true),
  ('Huevo',                          'Lácteos y huevos',  'und', 'und', 1,    100, 15.00, 30,  false, 'Mercado Moshoqueque', 30,    true),
  ('Leche evaporada (lata 400 g)',   'Lácteos y huevos',  'und', 'g',   400,  100, 4.20, 1,    true,  'Mayorista Chiclayo',  800,   false),
  ('Aceite vegetal',                 'Abarrotes',         'l',   'ml',  1000, 100, 168.00, 20, true,  'Mayorista Chiclayo',  10000, false),
  ('Harina preparada para broaster', 'Abarrotes',         'kg',  'g',   1000, 100, 9.50, 1,    true,  'Mayorista Chiclayo',  2000,  false),
  ('Azúcar rubia',                   'Abarrotes',         'kg',  'g',   1000, 100, 165.00, 50, true,  'Mayorista Chiclayo',  5000,  false),
  ('Sal de mesa',                    'Abarrotes',         'kg',  'g',   1000, 100, 1.50, 1,    true,  'Mayorista Chiclayo',  1000,  false),
  ('Chuño (fécula de papa)',         'Abarrotes',         'kg',  'g',   1000, 100, 7.00, 1,    true,  'Mayorista Chiclayo',  500,   false),
  ('Maíz morado',                    'Abarrotes',         'kg',  'g',   1000, 100, 5.50, 1,    false, 'Mercado Moshoqueque', 2000,  false),
  ('Mayonesa (balde)',               'Salsas',            'kg',  'g',   1000, 100, 42.00, 3.8, true,  'Mayorista Chiclayo',  2000,  false),
  ('Kétchup (galonera)',             'Salsas',            'kg',  'g',   1000, 100, 26.00, 4,   true,  'Mayorista Chiclayo',  2000,  false),
  ('Mostaza (galonera)',             'Salsas',            'kg',  'g',   1000, 100, 24.00, 4,   true,  'Mayorista Chiclayo',  1000,  false),
  ('Pepinillo encurtido',            'Salsas',            'kg',  'g',   1000, 100, 18.00, 1,   true,  'Mayorista Chiclayo',  500,   false),
  ('Pimienta molida',                'Especias',          'g',   'g',   1,    100, 4.50, 100,  true,  'Mayorista Chiclayo',  50,    false),
  ('Comino molido',                  'Especias',          'g',   'g',   1,    100, 3.80, 100,  true,  'Mayorista Chiclayo',  50,    false),
  ('Canela y clavo',                 'Especias',          'g',   'g',   1,    100, 3.00, 50,   false, 'Mercado Moshoqueque', 50,    false),
  ('Gaseosa Inca Kola 500 ml',       'Bebidas',           'und', 'und', 1,    100, 26.40, 12,  true,  'Bebidas Lambayeque',  24,    false),
  ('Gaseosa Coca-Cola 500 ml',       'Bebidas',           'und', 'und', 1,    100, 26.40, 12,  true,  'Bebidas Lambayeque',  24,    false),
  ('Agua sin gas 625 ml',            'Bebidas',           'und', 'und', 1,    100, 18.00, 15,  true,  'Bebidas Lambayeque',  15,    false),
  ('Gaseosa Inca Kola 1.5 l',        'Bebidas',           'und', 'und', 1,    100, 33.00, 6,   true,  'Bebidas Lambayeque',  6,     false),
  ('Caja para hamburguesa',          'Empaques',          'und', 'und', 1,    100, 38.00, 100, true,  'Empaques del Norte',  100,   false),
  ('Bolsa kraft para llevar',        'Empaques',          'und', 'und', 1,    100, 22.00, 100, true,  'Empaques del Norte',  100,   false),
  ('Envase térmico para papas',      'Empaques',          'und', 'und', 1,    100, 15.00, 50,  true,  'Empaques del Norte',  50,    false),
  ('Servilletas',                    'Empaques',          'und', 'und', 1,    100, 9.00, 500,  true,  'Empaques del Norte',  500,   false)
) as v(nombre, cat, uc, uu, f, rend, precio, cant, igv, prov, smin, per)
left join public.proveedores pv
  on pv.restaurante_id = '11111111-1111-4111-8111-111111111111' and pv.nombre = v.prov;

insert into public.insumo_alias (restaurante_id, insumo_id, proveedor_id, texto, es_ejemplo)
select i.restaurante_id, i.id, i.proveedor_id, v.texto, true
from (values
  ('Papa blanca para freír', 'PAPA BLANCA SACO 50KG'),
  ('Pollo entero', 'POLLO BENEFICIADO X KG'),
  ('Mayonesa (balde)', 'MAYONESA BALDE 3.8 KG')
) as v(insumo, texto)
join public.insumos i on i.nombre = v.insumo and i.restaurante_id = '11111111-1111-4111-8111-111111111111';

-- Sub-recetas
insert into public.subrecetas (restaurante_id, nombre, rendimiento_cantidad, rendimiento_unidad, se_produce, estacion_id, vida_util_horas, es_ejemplo)
select '11111111-1111-4111-8111-111111111111', v.nombre, v.rend, v.unidad, v.produce, e.id, v.vida, true
from (values
  ('Salsa de la casa',          900,  'g',   true,  'Cocina fría',     72),
  ('Crema de ají',              800,  'g',   true,  'Cocina fría',     48),
  ('Chicha morada preparada',   5,    'l',   true,  'Barra',           48),
  ('Aderezo para broaster',     200,  'g',   true,  'Cocina caliente', 72),
  ('Pollo broaster marinado',   8,    'und', true,  'Cocina caliente', 24),
  ('Papas fritas (lote)',       700,  'g',   false, 'Cocina caliente', null),
  ('Mazamorra morada (base)',   2.5,  'kg',  true,  'Cocina fría',     48)
) as v(nombre, rend, unidad, produce, estacion, vida)
left join public.estaciones e
  on e.restaurante_id = '11111111-1111-4111-8111-111111111111' and e.nombre = v.estacion;

insert into public.subreceta_items (restaurante_id, subreceta_id, insumo_id, subreceta_hija_id, cantidad, unidad, orden, es_ejemplo)
select '11111111-1111-4111-8111-111111111111', s.id, i.id, h.id, v.cant, v.unidad, v.orden, true
from (values
  ('Salsa de la casa', 'Mayonesa (balde)', null, 600, 'g', 1),
  ('Salsa de la casa', 'Kétchup (galonera)', null, 200, 'g', 2),
  ('Salsa de la casa', 'Mostaza (galonera)', null, 100, 'g', 3),
  ('Salsa de la casa', 'Ajo pelado', null, 10, 'g', 4),
  ('Salsa de la casa', 'Sal de mesa', null, 5, 'g', 5),
  ('Crema de ají', 'Ají amarillo', null, 300, 'g', 1),
  ('Crema de ají', 'Mayonesa (balde)', null, 400, 'g', 2),
  ('Crema de ají', 'Leche evaporada (lata 400 g)', null, 100, 'g', 3),
  ('Crema de ají', 'Limón', null, 30, 'g', 4),
  ('Crema de ají', 'Sal de mesa', null, 5, 'g', 5),
  ('Chicha morada preparada', 'Maíz morado', null, 500, 'g', 1),
  ('Chicha morada preparada', 'Piña', null, 400, 'g', 2),
  ('Chicha morada preparada', 'Azúcar rubia', null, 600, 'g', 3),
  ('Chicha morada preparada', 'Canela y clavo', null, 10, 'g', 4),
  ('Chicha morada preparada', 'Limón', null, 100, 'g', 5),
  ('Aderezo para broaster', 'Ajo pelado', null, 50, 'g', 1),
  ('Aderezo para broaster', 'Comino molido', null, 10, 'g', 2),
  ('Aderezo para broaster', 'Pimienta molida', null, 5, 'g', 3),
  ('Aderezo para broaster', 'Sal de mesa', null, 40, 'g', 4),
  ('Aderezo para broaster', 'Limón', null, 100, 'g', 5),
  ('Pollo broaster marinado', 'Pollo entero', null, 1.2, 'kg', 1),
  ('Pollo broaster marinado', null, 'Aderezo para broaster', 60, 'g', 2),
  ('Pollo broaster marinado', 'Harina preparada para broaster', null, 150, 'g', 3),
  ('Pollo broaster marinado', 'Huevo', null, 2, 'und', 4),
  ('Papas fritas (lote)', 'Papa blanca para freír', null, 1, 'kg', 1),
  ('Papas fritas (lote)', 'Aceite vegetal', null, 120, 'ml', 2),
  ('Papas fritas (lote)', 'Sal de mesa', null, 10, 'g', 3),
  ('Mazamorra morada (base)', 'Maíz morado', null, 300, 'g', 1),
  ('Mazamorra morada (base)', 'Piña', null, 300, 'g', 2),
  ('Mazamorra morada (base)', 'Azúcar rubia', null, 300, 'g', 3),
  ('Mazamorra morada (base)', 'Chuño (fécula de papa)', null, 120, 'g', 4),
  ('Mazamorra morada (base)', 'Canela y clavo', null, 5, 'g', 5)
) as v(subreceta, insumo, hija, cant, unidad, orden)
join public.subrecetas s on s.nombre = v.subreceta and s.restaurante_id = '11111111-1111-4111-8111-111111111111'
left join public.insumos i on i.nombre = v.insumo and i.restaurante_id = s.restaurante_id
left join public.subrecetas h on h.nombre = v.hija and h.restaurante_id = s.restaurante_id;

-- Categorías de la carta
insert into public.categorias_carta (restaurante_id, nombre, orden, estacion_id, es_ejemplo)
select '11111111-1111-4111-8111-111111111111', v.nombre, v.orden, e.id, true
from (values
  ('Hamburguesas', 1, 'Cocina caliente'), ('Salchipapas', 2, 'Cocina caliente'), ('Alitas', 3, 'Cocina caliente'),
  ('Broaster', 4, 'Cocina caliente'), ('Combos', 5, 'Cocina caliente'), ('Bebidas', 6, 'Barra'), ('Postres', 7, 'Cocina fría')
) as v(nombre, orden, estacion)
left join public.estaciones e on e.restaurante_id = '11111111-1111-4111-8111-111111111111' and e.nombre = v.estacion;

-- Productos (precio base = salón)
create temporary table semilla_productos (nombre text, categoria text, tipo text, precio_base numeric, orden integer) on commit drop;
insert into semilla_productos values
  ('Hamburguesa clásica', 'Hamburguesas', 'plato', 14.00, 1),
  ('Hamburguesa royal', 'Hamburguesas', 'plato', 17.00, 2),
  ('Hamburguesa con tocino', 'Hamburguesas', 'plato', 18.00, 3),
  ('Hamburguesa doble queso', 'Hamburguesas', 'plato', 22.00, 4),
  ('Hamburguesa de pollo', 'Hamburguesas', 'plato', 14.00, 5),
  ('Cheeseburger', 'Hamburguesas', 'plato', 15.00, 6),
  ('Salchipapa clásica', 'Salchipapas', 'plato', 10.00, 1),
  ('Salchipapa especial', 'Salchipapas', 'plato', 15.00, 2),
  ('Salchipapa a lo pobre', 'Salchipapas', 'plato', 14.00, 3),
  ('Choripapa', 'Salchipapas', 'plato', 14.00, 4),
  ('Alitas BBQ (6 und.)', 'Alitas', 'plato', 18.00, 1),
  ('Alitas picantes (6 und.)', 'Alitas', 'plato', 19.00, 2),
  ('Alitas BBQ (12 und.)', 'Alitas', 'plato', 32.00, 3),
  ('Broaster 1/8', 'Broaster', 'plato', 12.00, 1),
  ('Broaster 1/4', 'Broaster', 'plato', 18.00, 2),
  ('Combo clásico', 'Combos', 'combo', 18.00, 1),
  ('Combo salchi', 'Combos', 'combo', 13.00, 2),
  ('Combo familiar', 'Combos', 'combo', 55.00, 3),
  ('Inca Kola 500 ml', 'Bebidas', 'bebida', 4.50, 1),
  ('Coca-Cola 500 ml', 'Bebidas', 'bebida', 4.50, 2),
  ('Agua sin gas 625 ml', 'Bebidas', 'bebida', 3.00, 3),
  ('Inca Kola 1.5 l', 'Bebidas', 'bebida', 10.00, 4),
  ('Chicha morada (vaso)', 'Bebidas', 'bebida', 4.00, 5),
  ('Chicha morada (jarra 1 l)', 'Bebidas', 'bebida', 10.00, 6),
  ('Limonada (vaso)', 'Bebidas', 'bebida', 5.00, 7),
  ('Mazamorra morada', 'Postres', 'plato', 5.00, 1);

insert into public.productos (restaurante_id, nombre, categoria_id, tipo, estacion_id, orden, es_ejemplo)
select c.restaurante_id, sp.nombre, c.id, sp.tipo, c.estacion_id, sp.orden, true
from semilla_productos sp
join public.categorias_carta c on c.nombre = sp.categoria and c.restaurante_id = '11111111-1111-4111-8111-111111111111';

-- Recetas de los productos
insert into public.producto_items (restaurante_id, producto_id, insumo_id, subreceta_id, cantidad, unidad, orden, es_ejemplo)
select p.restaurante_id, p.id, i.id, s.id, v.cant, v.unidad, v.orden, true
from (values
  ('Hamburguesa clásica', 'Pan de hamburguesa', null, 1, 'und', 1),
  ('Hamburguesa clásica', 'Carne molida especial', null, 120, 'g', 2),
  ('Hamburguesa clásica', 'Lechuga americana', null, 20, 'g', 3),
  ('Hamburguesa clásica', 'Tomate', null, 30, 'g', 4),
  ('Hamburguesa clásica', 'Cebolla roja', null, 15, 'g', 5),
  ('Hamburguesa clásica', null, 'Salsa de la casa', 25, 'g', 6),
  ('Hamburguesa clásica', null, 'Papas fritas (lote)', 120, 'g', 7),
  ('Hamburguesa clásica', 'Servilletas', null, 2, 'und', 8),
  ('Hamburguesa royal', 'Pan de hamburguesa', null, 1, 'und', 1),
  ('Hamburguesa royal', 'Carne molida especial', null, 120, 'g', 2),
  ('Hamburguesa royal', 'Huevo', null, 1, 'und', 3),
  ('Hamburguesa royal', 'Queso edam en láminas', null, 20, 'g', 4),
  ('Hamburguesa royal', 'Lechuga americana', null, 20, 'g', 5),
  ('Hamburguesa royal', 'Tomate', null, 30, 'g', 6),
  ('Hamburguesa royal', 'Cebolla roja', null, 15, 'g', 7),
  ('Hamburguesa royal', null, 'Salsa de la casa', 25, 'g', 8),
  ('Hamburguesa royal', null, 'Papas fritas (lote)', 120, 'g', 9),
  ('Hamburguesa con tocino', 'Pan de hamburguesa', null, 1, 'und', 1),
  ('Hamburguesa con tocino', 'Carne molida especial', null, 120, 'g', 2),
  ('Hamburguesa con tocino', 'Tocino ahumado', null, 30, 'g', 3),
  ('Hamburguesa con tocino', 'Queso edam en láminas', null, 20, 'g', 4),
  ('Hamburguesa con tocino', 'Lechuga americana', null, 20, 'g', 5),
  ('Hamburguesa con tocino', 'Cebolla roja', null, 15, 'g', 6),
  ('Hamburguesa con tocino', null, 'Salsa de la casa', 25, 'g', 7),
  ('Hamburguesa con tocino', null, 'Papas fritas (lote)', 120, 'g', 8),
  ('Hamburguesa doble queso', 'Pan de hamburguesa', null, 1, 'und', 1),
  ('Hamburguesa doble queso', 'Carne molida especial', null, 240, 'g', 2),
  ('Hamburguesa doble queso', 'Queso edam en láminas', null, 40, 'g', 3),
  ('Hamburguesa doble queso', 'Lechuga americana', null, 20, 'g', 4),
  ('Hamburguesa doble queso', 'Tomate', null, 30, 'g', 5),
  ('Hamburguesa doble queso', 'Cebolla roja', null, 15, 'g', 6),
  ('Hamburguesa doble queso', null, 'Salsa de la casa', 30, 'g', 7),
  ('Hamburguesa doble queso', null, 'Papas fritas (lote)', 120, 'g', 8),
  ('Hamburguesa de pollo', 'Pan de hamburguesa', null, 1, 'und', 1),
  ('Hamburguesa de pollo', 'Pechuga de pollo', null, 130, 'g', 2),
  ('Hamburguesa de pollo', 'Lechuga americana', null, 20, 'g', 3),
  ('Hamburguesa de pollo', 'Tomate', null, 30, 'g', 4),
  ('Hamburguesa de pollo', null, 'Crema de ají', 25, 'g', 5),
  ('Hamburguesa de pollo', null, 'Papas fritas (lote)', 120, 'g', 6),
  ('Cheeseburger', 'Pan de hamburguesa', null, 1, 'und', 1),
  ('Cheeseburger', 'Carne molida especial', null, 120, 'g', 2),
  ('Cheeseburger', 'Queso edam en láminas', null, 20, 'g', 3),
  ('Cheeseburger', 'Pepinillo encurtido', null, 15, 'g', 4),
  ('Cheeseburger', 'Kétchup (galonera)', null, 15, 'g', 5),
  ('Cheeseburger', 'Mostaza (galonera)', null, 10, 'g', 6),
  ('Cheeseburger', 'Cebolla roja', null, 15, 'g', 7),
  ('Cheeseburger', null, 'Papas fritas (lote)', 120, 'g', 8),
  ('Salchipapa clásica', null, 'Papas fritas (lote)', 250, 'g', 1),
  ('Salchipapa clásica', 'Salchicha tipo hot dog', null, 100, 'g', 2),
  ('Salchipapa clásica', null, 'Salsa de la casa', 30, 'g', 3),
  ('Salchipapa clásica', 'Servilletas', null, 2, 'und', 4),
  ('Salchipapa especial', null, 'Papas fritas (lote)', 300, 'g', 1),
  ('Salchipapa especial', 'Salchicha tipo hot dog', null, 120, 'g', 2),
  ('Salchipapa especial', 'Chorizo parrillero', null, 60, 'g', 3),
  ('Salchipapa especial', 'Huevo', null, 1, 'und', 4),
  ('Salchipapa especial', null, 'Salsa de la casa', 30, 'g', 5),
  ('Salchipapa a lo pobre', null, 'Papas fritas (lote)', 300, 'g', 1),
  ('Salchipapa a lo pobre', 'Salchicha tipo hot dog', null, 120, 'g', 2),
  ('Salchipapa a lo pobre', 'Huevo', null, 1, 'und', 3),
  ('Salchipapa a lo pobre', 'Queso edam en láminas', null, 30, 'g', 4),
  ('Salchipapa a lo pobre', null, 'Salsa de la casa', 30, 'g', 5),
  ('Choripapa', null, 'Papas fritas (lote)', 250, 'g', 1),
  ('Choripapa', 'Chorizo parrillero', null, 150, 'g', 2),
  ('Choripapa', null, 'Salsa de la casa', 30, 'g', 3),
  ('Alitas BBQ (6 und.)', 'Alitas de pollo', null, 0.36, 'kg', 1),
  ('Alitas BBQ (6 und.)', 'Kétchup (galonera)', null, 40, 'g', 2),
  ('Alitas BBQ (6 und.)', 'Azúcar rubia', null, 10, 'g', 3),
  ('Alitas BBQ (6 und.)', null, 'Papas fritas (lote)', 150, 'g', 4),
  ('Alitas picantes (6 und.)', 'Alitas de pollo', null, 360, 'g', 1),
  ('Alitas picantes (6 und.)', null, 'Crema de ají', 40, 'g', 2),
  ('Alitas picantes (6 und.)', 'Ají amarillo', null, 15, 'g', 3),
  ('Alitas picantes (6 und.)', null, 'Papas fritas (lote)', 150, 'g', 4),
  ('Alitas BBQ (12 und.)', 'Alitas de pollo', null, 720, 'g', 1),
  ('Alitas BBQ (12 und.)', 'Kétchup (galonera)', null, 70, 'g', 2),
  ('Alitas BBQ (12 und.)', 'Azúcar rubia', null, 20, 'g', 3),
  ('Alitas BBQ (12 und.)', null, 'Papas fritas (lote)', 250, 'g', 4),
  ('Broaster 1/8', null, 'Pollo broaster marinado', 1, 'und', 1),
  ('Broaster 1/8', 'Aceite vegetal', null, 60, 'ml', 2),
  ('Broaster 1/8', null, 'Papas fritas (lote)', 180, 'g', 3),
  ('Broaster 1/8', null, 'Crema de ají', 20, 'g', 4),
  ('Broaster 1/8', 'Lechuga americana', null, 15, 'g', 5),
  ('Broaster 1/4', null, 'Pollo broaster marinado', 2, 'und', 1),
  ('Broaster 1/4', 'Aceite vegetal', null, 100, 'ml', 2),
  ('Broaster 1/4', null, 'Papas fritas (lote)', 250, 'g', 3),
  ('Broaster 1/4', null, 'Crema de ají', 30, 'g', 4),
  ('Broaster 1/4', 'Lechuga americana', null, 25, 'g', 5),
  ('Inca Kola 500 ml', 'Gaseosa Inca Kola 500 ml', null, 1, 'und', 1),
  ('Coca-Cola 500 ml', 'Gaseosa Coca-Cola 500 ml', null, 1, 'und', 1),
  ('Agua sin gas 625 ml', 'Agua sin gas 625 ml', null, 1, 'und', 1),
  ('Inca Kola 1.5 l', 'Gaseosa Inca Kola 1.5 l', null, 1, 'und', 1),
  ('Chicha morada (vaso)', null, 'Chicha morada preparada', 400, 'ml', 1),
  ('Chicha morada (jarra 1 l)', null, 'Chicha morada preparada', 1, 'l', 1),
  ('Limonada (vaso)', 'Limón', null, 90, 'g', 1),
  ('Limonada (vaso)', 'Azúcar rubia', null, 40, 'g', 2),
  ('Mazamorra morada', null, 'Mazamorra morada (base)', 200, 'g', 1),
  ('Mazamorra morada', 'Canela y clavo', null, 1, 'g', 2)
) as v(producto, insumo, subreceta, cant, unidad, orden)
join public.productos p on p.nombre = v.producto and p.restaurante_id = '11111111-1111-4111-8111-111111111111'
left join public.insumos i on i.nombre = v.insumo and i.restaurante_id = p.restaurante_id
left join public.subrecetas s on s.nombre = v.subreceta and s.restaurante_id = p.restaurante_id;

-- Combos
insert into public.combo_componentes (restaurante_id, combo_id, producto_id, cantidad, permite_elegir, orden, es_ejemplo)
select c.restaurante_id, c.id, p.id, v.cant, v.elegir, v.orden, true
from (values
  ('Combo clásico', 'Hamburguesa clásica', 1, false, 1),
  ('Combo clásico', 'Inca Kola 500 ml', 1, true, 2),
  ('Combo salchi', 'Salchipapa clásica', 1, false, 1),
  ('Combo salchi', 'Chicha morada (vaso)', 1, true, 2),
  ('Combo familiar', 'Broaster 1/4', 2, false, 1),
  ('Combo familiar', 'Salchipapa clásica', 1, false, 2),
  ('Combo familiar', 'Inca Kola 1.5 l', 1, true, 3)
) as v(combo, producto, cant, elegir, orden)
join public.productos c on c.nombre = v.combo and c.restaurante_id = '11111111-1111-4111-8111-111111111111'
join public.productos p on p.nombre = v.producto and p.restaurante_id = c.restaurante_id;

-- Precios por canal: salón, mostrador y para llevar = base; delivery propio = base + 1;
-- PedidosYa y Rappi con precio propio (más alto) para cubrir su comisión.
insert into public.producto_precios (restaurante_id, producto_id, canal_id, precio, vigente_desde, es_ejemplo)
select p.restaurante_id, p.id, ca.id,
       case ca.codigo
         when 'delivery_propio' then sp.precio_base + 1
         when 'pedidosya' then ceil(sp.precio_base * 1.25) - 0.10
         when 'rappi' then ceil(sp.precio_base * 1.30) - 0.10
         else sp.precio_base
       end,
       date '2026-01-01', true
from semilla_productos sp
join public.productos p on p.nombre = sp.nombre and p.restaurante_id = '11111111-1111-4111-8111-111111111111'
join public.canales ca on ca.restaurante_id = p.restaurante_id;

-- Modificadores
insert into public.grupos_modificadores (restaurante_id, nombre, minimo, maximo, es_ejemplo) values
  ('11111111-1111-4111-8111-111111111111', 'Extras', 0, 3, true),
  ('11111111-1111-4111-8111-111111111111', 'Sin...', 0, 3, true),
  ('11111111-1111-4111-8111-111111111111', 'Término de la carne', 1, 1, true),
  ('11111111-1111-4111-8111-111111111111', 'Cremas', 0, 2, true);

insert into public.modificadores (restaurante_id, grupo_id, nombre, precio_extra, ajuste_insumo_id, ajuste_subreceta_id, ajuste_cantidad, ajuste_unidad, orden, es_ejemplo)
select g.restaurante_id, g.id, v.nombre, v.precio, i.id, s.id, v.cant, v.unidad, v.orden, true
from (values
  ('Extras', 'Extra queso', 2.00, 'Queso edam en láminas', null, 20, 'g', 1),
  ('Extras', 'Extra tocino', 3.00, 'Tocino ahumado', null, 25, 'g', 2),
  ('Extras', 'Extra huevo', 1.50, 'Huevo', null, 1, 'und', 3),
  ('Sin...', 'Sin cebolla', 0, 'Cebolla roja', null, -15, 'g', 1),
  ('Sin...', 'Sin lechuga', 0, 'Lechuga americana', null, -20, 'g', 2),
  ('Sin...', 'Sin tomate', 0, 'Tomate', null, -30, 'g', 3),
  ('Término de la carne', 'A punto', 0, null, null, null, null, 1),
  ('Término de la carne', 'Tres cuartos', 0, null, null, null, null, 2),
  ('Término de la carne', 'Bien cocido', 0, null, null, null, null, 3),
  ('Cremas', 'Crema de ají extra', 0.50, null, 'Crema de ají', 20, 'g', 1),
  ('Cremas', 'Salsa de la casa extra', 0.50, null, 'Salsa de la casa', 20, 'g', 2)
) as v(grupo, nombre, precio, insumo, subreceta, cant, unidad, orden)
join public.grupos_modificadores g on g.nombre = v.grupo and g.restaurante_id = '11111111-1111-4111-8111-111111111111'
left join public.insumos i on i.nombre = v.insumo and i.restaurante_id = g.restaurante_id
left join public.subrecetas s on s.nombre = v.subreceta and s.restaurante_id = g.restaurante_id;

insert into public.producto_modificadores (restaurante_id, producto_id, grupo_id, orden, es_ejemplo)
select p.restaurante_id, p.id, g.id, v.orden, true
from (values
  ('Hamburguesa clásica', 'Extras', 1), ('Hamburguesa clásica', 'Sin...', 2), ('Hamburguesa clásica', 'Término de la carne', 3),
  ('Hamburguesa royal', 'Extras', 1), ('Hamburguesa royal', 'Sin...', 2), ('Hamburguesa royal', 'Término de la carne', 3),
  ('Hamburguesa con tocino', 'Extras', 1), ('Hamburguesa con tocino', 'Sin...', 2), ('Hamburguesa con tocino', 'Término de la carne', 3),
  ('Hamburguesa doble queso', 'Extras', 1), ('Hamburguesa doble queso', 'Sin...', 2), ('Hamburguesa doble queso', 'Término de la carne', 3),
  ('Hamburguesa de pollo', 'Extras', 1), ('Hamburguesa de pollo', 'Sin...', 2),
  ('Cheeseburger', 'Extras', 1), ('Cheeseburger', 'Sin...', 2), ('Cheeseburger', 'Término de la carne', 3),
  ('Salchipapa clásica', 'Extras', 1), ('Salchipapa clásica', 'Cremas', 2),
  ('Salchipapa especial', 'Cremas', 1), ('Salchipapa a lo pobre', 'Cremas', 1), ('Choripapa', 'Cremas', 1),
  ('Broaster 1/8', 'Cremas', 1), ('Broaster 1/4', 'Cremas', 1)
) as v(producto, grupo, orden)
join public.productos p on p.nombre = v.producto and p.restaurante_id = '11111111-1111-4111-8111-111111111111'
join public.grupos_modificadores g on g.nombre = v.grupo and g.restaurante_id = p.restaurante_id;

-- Cargos adicionales
insert into public.cargos_adicionales (restaurante_id, nombre, precio_defecto, editable, insumo_id, cantidad_insumo, es_ejemplo)
select '11111111-1111-4111-8111-111111111111', v.nombre, v.precio, v.editable, i.id, v.cant, true
from (values
  ('Movilidad', 5.00, true, null, null),
  ('Empaque para llevar', 1.00, true, 'Bolsa kraft para llevar', 1)
) as v(nombre, precio, editable, insumo, cant)
left join public.insumos i on i.nombre = v.insumo and i.restaurante_id = '11111111-1111-4111-8111-111111111111';

-- Gastos fijos
insert into public.gastos_fijos (restaurante_id, categoria, descripcion, monto_mensual, recurrente, vigente_desde, es_ejemplo) values
  ('11111111-1111-4111-8111-111111111111', 'alquiler', 'Local de la avenida Balta', 3500.00, true, date '2026-01-01', true),
  ('11111111-1111-4111-8111-111111111111', 'planilla', '6 colaboradores', 9800.00, true, date '2026-01-01', true),
  ('11111111-1111-4111-8111-111111111111', 'servicios', 'Luz, agua, gas e internet', 1200.00, true, date '2026-01-01', true),
  ('11111111-1111-4111-8111-111111111111', 'marketing', 'Redes sociales', 600.00, true, date '2026-01-01', true),
  ('11111111-1111-4111-8111-111111111111', 'contador', 'Estudio contable', 400.00, true, date '2026-01-01', true),
  ('11111111-1111-4111-8111-111111111111', 'software', 'Sistema y licencias', 150.00, true, date '2026-01-01', true);


-- Empaques por canal (para llevar, delivery y apps)
select private.sembrar_empaques_ejemplo('11111111-1111-4111-8111-111111111111');

-- Agenda de ejemplo del calendario (semana actual)
select private.sembrar_eventos_ejemplo('11111111-1111-4111-8111-111111111111');
-- Metas del mes de ejemplo.
update public.umbrales set meta_ventas_mes = 30000, meta_ganancia_mes = 9000, meta_pedidos_mes = 1000 where restaurante_id = '11111111-1111-4111-8111-111111111111';
-- Delivery propio: el motorizado cuesta S/ 4.00 por pedido (costo de envío asumido).
update public.canales set comision_fija = 4.00 where restaurante_id = '11111111-1111-4111-8111-111111111111' and codigo = 'delivery_propio';
-- Stock de ejemplo: la mayoría con stock de sobra y unos pocos por debajo del mínimo.
update public.insumos set stock_actual = round(stock_minimo * case when abs(hashtext(nombre)) % 7 = 0 then 0.6 else 1.5 + (abs(hashtext(nombre)) % 15) / 10.0 end, 3)
 where es_ejemplo and stock_actual = 0 and stock_minimo > 0 and restaurante_id = '11111111-1111-4111-8111-111111111111';
-- Lista inicial de tareas de apertura y cierre.
select private.sembrar_tareas_base('11111111-1111-4111-8111-111111111111');
-- Datos de Yape, Plin y transferencia de ejemplo (ficticios).
select private.sembrar_datos_cobro_ejemplo('11111111-1111-4111-8111-111111111111');
