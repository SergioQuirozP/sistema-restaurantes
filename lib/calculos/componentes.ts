import "server-only";
import type { Consultor } from "@/lib/db/motor";
import { cargarDatosCosteo } from "./cargar";
import { costoSubreceta } from "./costeo";
import type { Componente, UnidadSimple } from "@/components/editor-receta";

/** Insumos y sub-recetas activos con su costo por unidad, para los editores de receta. */
export async function componentesReceta(c: Consultor, restauranteId: string) {
  const datos = await cargarDatosCosteo(c, restauranteId);
  const [insumos, subs, unidades] = await Promise.all([
    c.q<{ id: string; nombre: string; unidad_uso: string; costo_actual: string }>(
      "select id, nombre, unidad_uso, costo_actual from insumos where restaurante_id = $1 and activo order by nombre",
      [restauranteId],
    ),
    c.q<{ id: string; nombre: string; rendimiento_unidad: string }>("select id, nombre, rendimiento_unidad from subrecetas where restaurante_id = $1 and activo order by nombre", [restauranteId]),
    c.q<UnidadSimple>("select codigo, unidad_base, factor_base::text from unidades order by unidad_base, factor_base"),
  ]);
  const componentes: Componente[] = [
    ...insumos.map((i) => ({ tipo: "insumo" as const, id: i.id, nombre: i.nombre, unidad: i.unidad_uso, costoUnidad: String(i.costo_actual) })),
    ...subs.map((s) => ({ tipo: "subreceta" as const, id: s.id, nombre: s.nombre, unidad: s.rendimiento_unidad, costoUnidad: (costoSubreceta(datos, s.id) ?? 0).toString() })),
  ];
  return { componentes, unidades, datos };
}
