"use server";

import { revalidatePath } from "next/cache";
import { consultar } from "@/lib/auth/contexto";
import { fallo, type Resultado } from "@/lib/errores";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Guarda los pasos de preparación de un plato o de una sub-receta (para la ficha de cocina). */
export async function guardarPreparacion(tipo: "plato" | "subreceta", id: string, texto: string): Promise<Resultado> {
  if (tipo !== "plato" && tipo !== "subreceta") return { ok: false, error: "Tipo no válido." };
  if (!UUID.test(String(id ?? ""))) return { ok: false, error: "Receta no válida." };
  const t = String(texto ?? "").trim();
  if (t.length > 2000) return { ok: false, error: "Usa como máximo 2000 letras." };
  try {
    const tabla = tipo === "plato" ? "productos" : "subrecetas";
    const filas = await consultar((c, ctx) =>
      c.q(`update ${tabla} set preparacion = $1 where id = $2 and restaurante_id = $3 returning id`, [t || null, id, ctx.restaurante.id]),
    );
    if (filas.length === 0) return { ok: false, error: "No tienes permiso para cambiar esta receta." };
    revalidatePath(`/receta/${tipo}/${id}`);
    return { ok: true, mensaje: "Pasos guardados." };
  } catch (e) {
    return fallo(e);
  }
}