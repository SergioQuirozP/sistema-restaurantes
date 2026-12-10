import ExcelJS from "exceljs";
import { consultar, requerirOperador } from "@/lib/auth/contexto";
import { puedeVerCosteo } from "@/lib/auth/permisos";
import { crearLibro } from "@/lib/excel/escribir";
import { datosExportacion, filasCosteo } from "@/lib/excel/exportar";

export async function GET() {
  const ctx = await requerirOperador();
  if (!puedeVerCosteo(ctx.operador.rol)) return new Response("No tienes permiso.", { status: 403 });
  const { datos, costeo } = await consultar(async (c, x) => ({
    datos: await datosExportacion(c, x.restaurante.id),
    costeo: await filasCosteo(c, x.restaurante.id),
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
    ws.addRow([f.producto, f.canal, f.precio === null ? null : Number(f.precio), Number(Number(f.costo).toFixed(2)), f.margen === null ? null : Number(f.margen), f.food_cost_pct === null ? null : Number(f.food_cost_pct)]);
  for (const col of [3, 4, 5]) ws.getColumn(col).numFmt = "0.00";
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
