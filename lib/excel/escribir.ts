import ExcelJS from "exceljs";
import { HOJAS } from "./esquema";

export type Celda = string | number | null;
export type DatosLibro = Partial<Record<string, Celda[][]>>;

const AZUL = "FF1F4FE0";
const CELESTE = "FFEAF2FF";

/** Arma la plantilla. Con `datos`, la llena (exportación); sin datos, queda vacía para llenar. */
export async function crearLibro(datos: DatosLibro = {}, titulo = "Plantilla de carga"): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Luvio";
  wb.created = new Date();

  const ins = wb.addWorksheet("Instrucciones", { properties: { tabColor: { argb: AZUL } } });
  ins.columns = [{ width: 24 }, { width: 100 }];
  ins.addRow([`Luvio · ${titulo}`]).font = { bold: true, size: 16, color: { argb: AZUL } };
  ins.addRow([]);
  const pasos = [
    "1. Llena cada hoja con tus datos. No cambies los títulos de la primera fila.",
    "2. Usa estas unidades: g, kg, oz, ml, l, und. Los decimales van con punto (12.50).",
    "3. Escribe los nombres igual en todas las hojas: el insumo \"Papa amarilla\" debe decir lo mismo en Recetas.",
    "4. Sube el archivo en Importar Excel. Si algo está mal, verás la hoja y la fila; no se guarda nada hasta que todo esté bien.",
    "5. Puedes volver a subirlo para actualizar precios o recetas: no se duplica nada, se reconoce por el nombre.",
    "Las hojas que no necesites puedes dejarlas vacías.",
  ];
  for (const p of pasos) ins.addRow(["", p]).getCell(2).alignment = { wrapText: true };
  ins.addRow([]);
  const enc = ins.addRow(["Hoja", "Qué va y ejemplo"]);
  enc.font = { bold: true, color: { argb: "FFFFFFFF" } };
  enc.eachCell((c) => (c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: AZUL } }));
  for (const h of HOJAS) {
    const fila = ins.addRow([h.nombre, `${h.descripcion} Columnas: ${h.columnas.map((c) => `${c.titulo}${c.obligatoria ? " (obligatoria)" : ""}${c.ejemplo ? `, ej.: ${c.ejemplo}` : ""}`).join(" · ")}`]);
    fila.getCell(1).font = { bold: true };
    fila.getCell(2).alignment = { wrapText: true, vertical: "top" };
  }

  for (const h of HOJAS) {
    const ws = wb.addWorksheet(h.nombre, { views: [{ state: "frozen", ySplit: 1 }] });
    ws.columns = h.columnas.map((c) => ({ header: c.titulo, key: c.clave, width: c.ancho }));
    const cab = ws.getRow(1);
    cab.height = 22;
    cab.eachCell((celda, n) => {
      const col = h.columnas[n - 1];
      celda.font = { bold: true, color: { argb: col.obligatoria ? "FFFFFFFF" : "FF0B1B3F" } };
      celda.fill = { type: "pattern", pattern: "solid", fgColor: { argb: col.obligatoria ? AZUL : CELESTE } };
      celda.alignment = { vertical: "middle" };
      celda.note = `${col.ayuda}${col.ejemplo ? ` Ej.: ${col.ejemplo}` : ""}`;
    });
    for (const fila of datos[h.nombre] ?? []) ws.addRow(fila);
    const hasta = Math.max(500, ws.rowCount + 200);
    h.columnas.forEach((col, i) => {
      if (!col.lista) return;
      const letra = ws.getColumn(i + 1).letter;
      for (let r = 2; r <= hasta; r++)
        ws.getCell(`${letra}${r}`).dataValidation = {
          type: "list",
          allowBlank: true,
          formulae: [`"${col.lista.join(",")}"`],
          showErrorMessage: true,
          errorTitle: "Valor no válido",
          error: `Usa: ${col.lista.join(", ")}`,
        };
    });
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}
