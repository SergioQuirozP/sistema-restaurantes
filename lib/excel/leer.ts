import ExcelJS from "exceljs";
import { HOJAS, normalizar } from "./esquema";

export interface Fila {
  fila: number; // número de fila en Excel
  v: Record<string, string>;
}
export interface ErrorImportacion {
  hoja: string;
  fila: number | null;
  mensaje: string;
}
export type Libro = Record<string, Fila[]>;

function texto(valor: ExcelJS.CellValue): string {
  if (valor === null || valor === undefined) return "";
  if (typeof valor === "number") return String(valor);
  if (typeof valor === "boolean") return valor ? "Sí" : "No";
  if (valor instanceof Date) return valor.toISOString().slice(0, 10);
  if (typeof valor === "object") {
    if ("richText" in valor) return valor.richText.map((r) => r.text).join("");
    if ("result" in valor) return texto(valor.result as ExcelJS.CellValue);
    if ("text" in valor) return String(valor.text);
    if ("error" in valor) return "";
  }
  return String(valor);
}

/** Lee el archivo y devuelve las filas de cada hoja conocida. No valida datos, solo forma. */
export async function leerLibro(datos: ArrayBuffer | Buffer): Promise<{ libro: Libro; errores: ErrorImportacion[] }> {
  const wb = new ExcelJS.Workbook();
  const errores: ErrorImportacion[] = [];
  try {
    await wb.xlsx.load(datos as ArrayBuffer);
  } catch {
    return { libro: {}, errores: [{ hoja: "Archivo", fila: null, mensaje: "No pudimos abrir el archivo. Debe ser la plantilla de Luvio guardada como Excel (.xlsx)." }] };
  }
  const libro: Libro = {};
  let alguna = false;
  for (const h of HOJAS) {
    const ws = wb.worksheets.find((w) => normalizar(w.name) === normalizar(h.nombre));
    if (!ws) continue;
    alguna = true;
    const encabezados = new Map<number, string>();
    ws.getRow(1).eachCell((celda, col) => {
      const t = normalizar(texto(celda.value).replace(/\*$/, ""));
      const c = h.columnas.find((x) => normalizar(x.titulo) === t);
      if (c) encabezados.set(col, c.clave);
    });
    const faltan = h.columnas.filter((c) => c.obligatoria && ![...encabezados.values()].includes(c.clave));
    if (faltan.length) {
      errores.push({
        hoja: h.nombre,
        fila: 1,
        mensaje: `faltan las columnas ${faltan.map((c) => `"${c.titulo}"`).join(", ")}. Usa la plantilla sin cambiar los títulos.`,
      });
      continue;
    }
    const filas: Fila[] = [];
    for (let n = 2; n <= ws.rowCount; n++) {
      const row = ws.getRow(n);
      const v: Record<string, string> = {};
      let vacia = true;
      for (const [col, clave] of encabezados) {
        const t = texto(row.getCell(col).value).trim();
        v[clave] = t;
        if (t) vacia = false;
      }
      if (!vacia) filas.push({ fila: n, v });
      if (filas.length > 5000) {
        errores.push({ hoja: h.nombre, fila: null, mensaje: "tiene más de 5,000 filas. Divide el archivo en partes." });
        break;
      }
    }
    libro[h.nombre] = filas;
  }
  if (!alguna) errores.push({ hoja: "Archivo", fila: null, mensaje: "No encontramos ninguna hoja de la plantilla (Insumos, Productos, Recetas…). Descarga la plantilla y copia tus datos ahí." });
  return { libro, errores };
}
