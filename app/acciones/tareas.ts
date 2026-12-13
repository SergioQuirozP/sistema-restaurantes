"use server";

import { revalidatePath } from "next/cache";
import { consultar } from "@/lib/auth/contexto";
import { fallo, type Resultado } from "@/lib/errores";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function refrescar() {
  revalidatePath("/mostrador/tareas");
  revalidatePath("/inicio");
}

/** Marca o desmarca una tarea de hoy. */
export async function marcarTarea(tareaId: string, hecha: boolean): Promise<Resultado> {
  if (!UUID.test(String(tareaId ?? ""))) return { ok: false, error: "Esa tarea no es válida." };
  try {
    await consultar((c, ctx) => c.q("select marcar_tarea($1, $2, $3)", [ctx.restaurante.id, tareaId, Boolean(hecha)]));
    refrescar();
    return { ok: true };
  } catch (e) {
    return fallo(e);
  }
}

/** El encargado aprueba la tarea o la manda a rehacer con una nota. */
export async function revisarTarea(registroId: string, aprobar: boolean, nota?: string): Promise<Resultado> {
  if (!UUID.test(String(registroId ?? ""))) return { ok: false, error: "Esa tarea no es válida." };
  const n = String(nota ?? "").trim();
  if (n.length > 300) return { ok: false, error: "Usa como máximo 300 letras en la nota." };
  try {
    await consultar((c, ctx) => c.q("select revisar_tarea($1, $2, $3, $4)", [ctx.restaurante.id, registroId, Boolean(aprobar), n || null]));
    refrescar();
    return { ok: true, mensaje: aprobar ? "Tarea aprobada." : "Se pidió rehacer la tarea." };
  } catch (e) {
    return fallo(e);
  }
}