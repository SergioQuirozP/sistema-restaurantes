import "server-only";
import type { Consultor } from "@/lib/db/motor";

export interface ItemReceta {
  tipo: "insumo" | "subreceta";
  id: string;
  cantidad: number;
  unidad: string;
}

/**
 * Deja la receta igual a `items` tocando solo lo que cambió, para que la bitácora
 * muestre cambios reales (y que reimportar lo mismo no registre nada).
 */
export async function reemplazarItems(
  c: Consultor,
  restauranteId: string,
  tabla: "subreceta_items" | "producto_items",
  padre: string,
  items: ItemReceta[],
): Promise<number> {
  const colPadre = tabla === "subreceta_items" ? "subreceta_id" : "producto_id";
  const colSub = tabla === "subreceta_items" ? "subreceta_hija_id" : "subreceta_id";
  const actuales = await c.q<{ id: string; insumo_id: string | null; sub: string | null; cantidad: string; unidad: string; orden: number }>(
    `select id, insumo_id, ${colSub} as sub, cantidad, unidad, orden from ${tabla} where ${colPadre} = $1 and activo order by orden, creado_en`,
    [padre],
  );
  let cambios = 0;
  const usados = new Set<string>();
  for (const [i, it] of items.entries()) {
    const mismo = actuales.find((a) => !usados.has(a.id) && (it.tipo === "insumo" ? a.insumo_id === it.id : a.sub === it.id));
    if (mismo) {
      usados.add(mismo.id);
      if (Number(mismo.cantidad) !== it.cantidad || mismo.unidad !== it.unidad) {
        await c.q(`update ${tabla} set cantidad = $1, unidad = $2, orden = $3 where id = $4`, [it.cantidad, it.unidad, i, mismo.id]);
        cambios++;
      }
    } else {
      await c.q(`insert into ${tabla} (restaurante_id, ${colPadre}, insumo_id, ${colSub}, cantidad, unidad, orden) values ($1, $2, $3, $4, $5, $6, $7)`, [
        restauranteId,
        padre,
        it.tipo === "insumo" ? it.id : null,
        it.tipo === "subreceta" ? it.id : null,
        it.cantidad,
        it.unidad,
        i,
      ]);
      cambios++;
    }
  }
  for (const a of actuales)
    if (!usados.has(a.id)) {
      await c.q(`update ${tabla} set activo = false where id = $1`, [a.id]);
      cambios++;
    }
  return cambios;
}
