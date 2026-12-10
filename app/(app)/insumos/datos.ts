import "server-only";
import type { Consultor } from "@/lib/db/motor";
import type { Unidad } from "@/lib/calculos/costeo";

/** Lo que necesita el formulario de insumo: unidades, proveedores, categorías y crédito fiscal. */
export async function opcionesInsumo(c: Consultor, restauranteId: string) {
  const [unidades, proveedores, categorias, [rest]] = await Promise.all([
    c.q<Unidad>("select codigo, unidad_base, factor_base from unidades order by unidad_base, factor_base"),
    c.q<{ id: string; nombre: string }>("select id, nombre from proveedores where restaurante_id = $1 and activo order by nombre", [restauranteId]),
    c.q<{ categoria: string }>("select distinct categoria from insumos where restaurante_id = $1 order by 1", [restauranteId]),
    c.q<{ usa_credito_fiscal: boolean; tasa_igv_compras: string }>("select usa_credito_fiscal, tasa_igv_compras from restaurantes where id = $1", [restauranteId]),
  ]);
  return {
    unidades: unidades.map((u) => ({ ...u, factor_base: String(u.factor_base) })),
    proveedores,
    categorias: categorias.map((x) => x.categoria),
    credito: { usa: rest.usa_credito_fiscal, igv: String(Number(rest.tasa_igv_compras)) },
  };
}
