import type { Consultor } from "@/lib/db/motor";
import type { DatosCosteo, ItemReceta, SubrecetaCalculo, ProductoCalculo } from "./costeo";

/** Carga todo lo necesario para calcular costos en TypeScript (lo que el usuario puede ver por RLS). */
export async function cargarDatosCosteo(c: Consultor, restauranteId: string): Promise<DatosCosteo> {
  const [unidades, insumos, subs, subItems, prods, prodItems, combos, mods, cargos] = await Promise.all([
    c.q<{ codigo: string; unidad_base: string; factor_base: string }>("select codigo, unidad_base, factor_base from unidades"),
    c.q<{ id: string; unidad_uso: string; costo_actual: string }>(
      "select id, unidad_uso, costo_actual from insumos where restaurante_id = $1",
      [restauranteId],
    ),
    c.q<{ id: string; rendimiento_cantidad: string; rendimiento_unidad: string }>(
      "select id, rendimiento_cantidad, rendimiento_unidad from subrecetas where restaurante_id = $1",
      [restauranteId],
    ),
    c.q<{ subreceta_id: string; insumo_id: string | null; subreceta_hija_id: string | null; cantidad: string; unidad: string }>(
      `select subreceta_id, insumo_id, subreceta_hija_id, cantidad, unidad from subreceta_items
        where restaurante_id = $1 and activo order by orden, creado_en`,
      [restauranteId],
    ),
    c.q<{ id: string }>("select id from productos where restaurante_id = $1", [restauranteId]),
    c.q<{ producto_id: string; insumo_id: string | null; subreceta_id: string | null; cantidad: string; unidad: string }>(
      `select producto_id, insumo_id, subreceta_id, cantidad, unidad from producto_items
        where restaurante_id = $1 and activo order by orden, creado_en`,
      [restauranteId],
    ),
    c.q<{ combo_id: string; producto_id: string; cantidad: string }>(
      "select combo_id, producto_id, cantidad from combo_componentes where restaurante_id = $1 and activo",
      [restauranteId],
    ),
    c.q<{ id: string; ajuste_insumo_id: string | null; ajuste_subreceta_id: string | null; ajuste_cantidad: string | null; ajuste_unidad: string | null }>(
      "select id, ajuste_insumo_id, ajuste_subreceta_id, ajuste_cantidad, ajuste_unidad from modificadores where restaurante_id = $1",
      [restauranteId],
    ),
    c.q<{ id: string; insumo_id: string | null; cantidad_insumo: string | null }>(
      "select id, insumo_id, cantidad_insumo from cargos_adicionales where restaurante_id = $1",
      [restauranteId],
    ),
  ]);

  const subrecetas = new Map<string, SubrecetaCalculo>();
  for (const s of subs) subrecetas.set(s.id, { ...s, items: [] });
  for (const it of subItems) {
    const item: ItemReceta = { insumo_id: it.insumo_id, subreceta_id: it.subreceta_hija_id, cantidad: it.cantidad, unidad: it.unidad };
    subrecetas.get(it.subreceta_id)?.items.push(item);
  }
  const productos = new Map<string, ProductoCalculo>();
  for (const p of prods) productos.set(p.id, { id: p.id, items: [], combo: [] });
  for (const it of prodItems) productos.get(it.producto_id)?.items.push({ ...it });
  for (const cc of combos) productos.get(cc.combo_id)?.combo.push({ producto_id: cc.producto_id, cantidad: cc.cantidad });

  return {
    unidades: new Map(unidades.map((u) => [u.codigo, u])),
    insumos: new Map(insumos.map((i) => [i.id, i])),
    subrecetas,
    productos,
    modificadores: new Map(mods.map((m) => [m.id, m])),
    cargos: new Map(cargos.map((cg) => [cg.id, cg])),
  };
}
