"use server";

import { revalidatePath } from "next/cache";
import { consultar } from "@/lib/auth/contexto";
import { fallo, type Resultado } from "@/lib/errores";

export interface MetasForm {
  ventas: string;
  ganancia: string;
  pedidos: string;
}

class ErrorDato extends Error {}

function numero(v: string, etiqueta: string, entero = false): number | null {
  const t = String(v ?? "").trim().replace(/,/g, "");
  if (!t) return null;
  const n = Number(t);
  if (!Number.isFinite(n) || n <= 0) throw new ErrorDato(`${etiqueta}: escribe un número mayor que cero, o déjalo vacío.`);
  if (n > 9_999_999_999) throw new ErrorDato(`${etiqueta}: el número es demasiado grande.`);
  return entero ? Math.round(n) : Math.round(n * 100) / 100;
}

/** Guarda las metas del mes del local (solo admin; lo controla la base con RLS). */
export async function guardarMetas(f: MetasForm): Promise<Resultado> {
  try {
    const ventas = numero(f.ventas, "Ventas");
    const ganancia = numero(f.ganancia, "Ganancia");
    const pedidos = numero(f.pedidos, "Pedidos", true);
    const filas = await consultar((c, x) =>
      c.q<{ id: string }>(
        "update umbrales set meta_ventas_mes = $2, meta_ganancia_mes = $3, meta_pedidos_mes = $4 where restaurante_id = $1 returning id",
        [x.restaurante.id, ventas, ganancia, pedidos],
      ),
    );
    if (!filas.length) return { ok: false, error: "Solo el admin puede cambiar las metas." };
    revalidatePath("/inicio");
    return { ok: true, mensaje: "Metas guardadas." };
  } catch (e) {
    if (e instanceof ErrorDato) return { ok: false, error: e.message };
    return fallo(e);
  }
}