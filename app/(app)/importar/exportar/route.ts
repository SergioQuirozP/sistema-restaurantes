import ExcelJS from "exceljs";
import { consultar, requerirOperador } from "@/lib/auth/contexto";
import { puedeVerCosteo } from "@/lib/auth/permisos";
import { crearLibro } from "@/lib/excel/escribir";
import { datosExportacion, filasCosteo, filasInsumosClaros } from "@/lib/excel/exportar";
import { cantidadLegible, costoPorUnidadGrande, sol } from "@/lib/formato";

export async function GET() {
  const ctx = await requerirOperador();
  if (!puedeVerCosteo(ctx.operador.rol)) return new Response("No tienes permiso.", { status: 403 });
  const { datos, costeo, insumos } = await consultar(async (c, x) => ({
    datos: await datosExportacion(c, x.restaurante.id),
    costeo: await filasCosteo(c, x.restaurante.id),
    insumos: await filasInsumosClaros(c, x.restaurante.id),
  }));
  const base = await crearLibro(datos, `Carta y costeo de ${ctx.restaurante.nombre}`);

  // Hoja de costeo al final, solo de lectura: la importación la ignora.
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(base as unknown as ArrayBuffer);
  const ws = wb.addWorksheet("Costeo (solo lectura)", { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = [
    { header: "Producto", width: 30 },
    { header: "Canal", width: 16 },
    { header: "Precio (S/)", width: 12 },
    { header: "Costo (S/)", width: 12 },
    { header: "Ganas (S/)", width: 12 },
    { header: "Food cost %", width: 12 },
  ];
  ws.getRow(1).font = { bold: true };
  for (const f of costeo)
    ws.addRow([f.producto, f.canal, f.precio === null ? null : Number(f.precio), Number(f.costo), f.margen === null ? null : Number(f.margen), f.food_cost_pct === null ? null : Number(f.food_cost_pct)]);
  // Mismas reglas que en pantalla: soles con 2 decimales y porcentaje con 1. El valor guardado conserva su precisión.
  for (const col of [3, 4, 5]) ws.getColumn(col).numFmt = "#,##0.00";
  ws.getColumn(6).numFmt = "0.0";

  // Costo de cada insumo en su unidad natural, con el mismo texto que en pantalla (lib/formato).
  const wi = wb.addWorksheet("Insumos en claro (solo lectura)", { views: [{ state: "frozen", ySplit: 1 }] });
  wi.columns = [
    { header: "Insumo", width: 30 },
    { header: "Categoría", width: 16 },
    { header: "Lo compras a", width: 30 },
    { header: "Te cuesta (ya limpio)", width: 24 },
  ];
  wi.getRow(1).font = { bold: true };
  for (const i of insumos) wi.addRow([i.nombre, i.categoria, `${sol(i.precio_compra)} por ${cantidadLegible(i.cantidad_compra, i.unidad_compra)}`, costoPorUnidadGrande(i.costo_actual, i.unidad_uso)]);
  const salida = Buffer.from(await wb.xlsx.writeBuffer());
  const fecha = new Date().toLocaleDateString("en-CA", { timeZone: "America/Lima" });
  return new Response(new Uint8Array(salida), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="carta-y-costeo-${fecha}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
