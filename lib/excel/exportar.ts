import "server-only";
import type { Consultor } from "@/lib/db/motor";
import type { Celda, DatosLibro } from "./escribir";

const n = (v: string | number | null) => (v === null ? null : Number(v));
const sino = (b: boolean) => (b ? "Sí" : "No");

/** Lee la carta y el costeo en el mismo formato de la plantilla: exportar y volver a importar no cambia nada. */
export async function datosExportacion(c: Consultor, rid: string): Promise<DatosLibro> {
  const insumos = await c.q<{
    nombre: string; categoria: string; unidad_compra: string; cantidad_compra: string; precio_compra: string; precio_incluye_igv: boolean;
    unidad_uso: string; factor_conversion: string; mismo: boolean; rendimiento_pct: string; proveedor: string | null; stock_minimo: string; perecible: boolean;
  }>(
    `select i.nombre, i.categoria, i.unidad_compra, i.cantidad_compra, i.precio_compra, i.precio_incluye_igv, i.unidad_uso, i.factor_conversion,
            (uc.unidad_base = uu.unidad_base) as mismo, i.rendimiento_pct, p.nombre as proveedor, i.stock_minimo, i.perecible
       from insumos i join unidades uc on uc.codigo = i.unidad_compra join unidades uu on uu.codigo = i.unidad_uso
       left join proveedores p on p.id = i.proveedor_id
      where i.restaurante_id = $1 and i.activo order by i.categoria, i.nombre`,
    [rid],
  );
  const subrecetas = await c.q<{ subreceta: string; rinde: string; unidad_rinde: string; componente: string; cantidad: string; unidad: string; primero: boolean }>(
    `select s.nombre as subreceta, s.rendimiento_cantidad as rinde, s.rendimiento_unidad as unidad_rinde,
            coalesce(i.nombre, h.nombre) as componente, si.cantidad, si.unidad,
            row_number() over (partition by s.id order by si.orden, si.creado_en) = 1 as primero
       from subrecetas s join subreceta_items si on si.subreceta_id = s.id and si.activo
       left join insumos i on i.id = si.insumo_id left join subrecetas h on h.id = si.subreceta_hija_id
      where s.restaurante_id = $1 and s.activo order by s.nombre, si.orden, si.creado_en`,
    [rid],
  );
  const productos = await c.q<{ nombre: string; categoria: string; tipo: string; estacion: string | null; descripcion: string | null }>(
    `select p.nombre, cc.nombre as categoria, p.tipo, e.nombre as estacion, p.descripcion
       from productos p join categorias_carta cc on cc.id = p.categoria_id left join estaciones e on e.id = p.estacion_id
      where p.restaurante_id = $1 and p.activo order by cc.orden, p.orden, p.nombre`,
    [rid],
  );
  const recetas = await c.q<{ producto: string; componente: string; cantidad: string; unidad: string }>(
    `select * from (
       select p.nombre as producto, coalesce(i.nombre, s.nombre) as componente, pi.cantidad, pi.unidad, 0 as g, pi.orden as o, pi.creado_en as t
         from productos p join producto_items pi on pi.producto_id = p.id and pi.activo
         left join insumos i on i.id = pi.insumo_id left join subrecetas s on s.id = pi.subreceta_id
        where p.restaurante_id = $1 and p.activo
       union all
       select p.nombre, h.nombre, cc.cantidad, 'und', 1, 0, cc.creado_en
         from productos p join combo_componentes cc on cc.combo_id = p.id and cc.activo join productos h on h.id = cc.producto_id
        where p.restaurante_id = $1 and p.activo
     ) x order by producto, g, o, t`,
    [rid],
  );
  const precios = await c.q<{ producto: string; canal: string; precio: string }>(
    `select p.nombre as producto, ch.nombre as canal, precio_vigente(p.id, ch.id, (now() at time zone 'America/Lima')::date) as precio
       from productos p cross join canales ch
      where p.restaurante_id = $1 and ch.restaurante_id = $1 and p.activo and ch.activo
        and precio_vigente(p.id, ch.id, (now() at time zone 'America/Lima')::date) is not null
      order by p.nombre, ch.orden`,
    [rid],
  );
  const mods = await c.q<{ grupo: string; minimo: number; maximo: number; opcion: string; precio_extra: string; productos: string | null; primero: boolean }>(
    `select g.nombre as grupo, g.minimo, g.maximo, m.nombre as opcion, m.precio_extra,
            (select string_agg(p.nombre, '; ' order by p.nombre) from producto_modificadores pm join productos p on p.id = pm.producto_id
              where pm.grupo_id = g.id and pm.activo and p.activo) as productos,
            row_number() over (partition by g.id order by m.orden, m.nombre) = 1 as primero
       from grupos_modificadores g join modificadores m on m.grupo_id = g.id and m.activo
      where g.restaurante_id = $1 and g.activo order by g.nombre, m.orden, m.nombre`,
    [rid],
  );
  const mesas = await c.q<{ zona: string; numero: string; capacidad: number; forma: string }>(
    `select z.nombre as zona, m.numero, m.capacidad, m.forma from mesas m join zonas z on z.id = m.zona_id
      where m.restaurante_id = $1 and m.activo order by z.orden, z.nombre, m.numero`,
    [rid],
  );
  const gastos = await c.q<{ categoria: string; descripcion: string | null; monto_mensual: string }>(
    "select categoria, descripcion, monto_mensual from gastos_fijos where restaurante_id = $1 and activo order by categoria, descripcion",
    [rid],
  );

  return {
    Insumos: insumos.map((i): Celda[] => [
      i.nombre, i.categoria, i.unidad_compra, n(i.cantidad_compra), n(i.precio_compra), sino(i.precio_incluye_igv), i.unidad_uso,
      i.mismo ? null : n(i.factor_conversion), n(i.rendimiento_pct), i.proveedor, n(i.stock_minimo), sino(i.perecible),
    ]),
    Subrecetas: subrecetas.map((s): Celda[] => [s.subreceta, s.primero ? n(s.rinde) : null, s.primero ? s.unidad_rinde : null, s.componente, n(s.cantidad), s.unidad]),
    Productos: productos.map((p): Celda[] => [p.nombre, p.categoria, p.tipo, p.estacion, p.descripcion]),
    Recetas: recetas.map((r): Celda[] => [r.producto, r.componente, n(r.cantidad), r.unidad]),
    "Precios por canal": precios.map((p): Celda[] => [p.producto, p.canal, n(p.precio)]),
    Modificadores: mods.map((m): Celda[] => [m.grupo, m.primero ? m.minimo : null, m.primero ? m.maximo : null, m.opcion, n(m.precio_extra), m.primero ? m.productos : null]),
    Mesas: mesas.map((m): Celda[] => [m.zona, m.numero, m.capacidad, m.forma]),
    "Gastos fijos": gastos.map((g): Celda[] => [g.categoria, g.descripcion ?? g.categoria, n(g.monto_mensual)]),
  };
}

/** Hoja extra con el costeo, solo para leer (la importación la ignora). */
export async function filasCosteo(c: Consultor, rid: string) {
  return c.q<{ producto: string; canal: string; precio: string | null; costo: string; margen: string | null; food_cost_pct: string | null }>(
    "select producto, canal, precio, costo, margen, food_cost_pct from public.costeo($1) order by producto, canal",
    [rid],
  );
}

/** Hoja extra con el costo de cada insumo en su unidad natural, solo para leer. Ej.: "S/ 2.80 por kg". */
export async function filasInsumosClaros(c: Consultor, rid: string) {
  return c.q<{ nombre: string; categoria: string; precio_compra: string; cantidad_compra: string; unidad_compra: string; costo_actual: string; unidad_uso: string }>(
    "select nombre, categoria, precio_compra, cantidad_compra, unidad_compra, costo_actual, unidad_uso from insumos where restaurante_id = $1 and activo order by categoria, nombre",
    [rid],
  );
}