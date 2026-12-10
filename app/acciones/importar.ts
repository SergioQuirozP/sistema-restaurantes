"use server";

import { revalidatePath } from "next/cache";
import { consultar, requerirOperador } from "@/lib/auth/contexto";
import { puede } from "@/lib/auth/permisos";
import { procesarArchivo, type ResultadoImportacion } from "@/lib/excel/importar";

const MAX_BYTES = 5 * 1024 * 1024;

async function procesar(datos: FormData, guardar: boolean): Promise<ResultadoImportacion> {
  const ctx = await requerirOperador();
  if (!puede(ctx.operador.rol, "cambiar_carta"))
    return { ok: false, errores: [{ hoja: "Archivo", fila: null, mensaje: "Solo el admin o el soporte de Luvio pueden importar la carta." }] };
  const archivo = datos.get("archivo");
  if (!(archivo instanceof File) || archivo.size === 0) return { ok: false, errores: [{ hoja: "Archivo", fila: null, mensaje: "Elige el archivo de Excel." }] };
  if (!/\.xlsx$/i.test(archivo.name)) return { ok: false, errores: [{ hoja: "Archivo", fila: null, mensaje: "El archivo debe ser .xlsx (Excel). Si lo tienes en .xls o .csv, ábrelo y guárdalo como Excel." }] };
  if (archivo.size > MAX_BYTES) return { ok: false, errores: [{ hoja: "Archivo", fila: null, mensaje: "El archivo pesa más de 5 MB. Quita hojas o imágenes que no sean de la plantilla." }] };
  const buffer = await archivo.arrayBuffer();
  const r = await procesarArchivo(
    (fn) => consultar((c, x) => fn(c, x.restaurante.id), { motivo: `Importación de Excel: ${archivo.name.slice(0, 80)}`, origenCosto: "importacion" }),
    buffer,
    guardar,
  );
  if (r.ok && guardar) revalidatePath("/", "layout");
  return r;
}

export async function previsualizarImportacion(datos: FormData) {
  return procesar(datos, false);
}

export async function confirmarImportacion(datos: FormData) {
  return procesar(datos, true);
}
