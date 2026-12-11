export interface MedioResumen {
  codigo: string;
  nombre: string;
  esperado: string | number;
  ventas: string | number;
  contado: string | number | null;
}
export interface ResumenTurno {
  turno_id: string;
  estado: "abierto" | "cerrado";
  dia_operacion: string;
  abierto_por: string;
  abierto_en: string;
  cerrado_por: string | null;
  cerrado_en: string | null;
  monto_inicial: string | number;
  ingresos: string | number;
  egresos: string | number;
  ventas: string | number;
  pedidos: number;
  anulados: number;
  medios: MedioResumen[];
  movimientos: { tipo: "ingreso" | "egreso"; monto: string | number; motivo: string; por: string; en: string }[];
}
/** Texto del resumen de caja para mandar por WhatsApp o copiar. */
export function textoCierre(d: { local: string; resumen: ResumenTurno; ganancia: number | null; anuladosMonto: number }): string {
  const r = d.resumen;
  const s = (v: string | number | null | undefined) => `S/ ${Number(v ?? 0).toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const dia = new Date(`${r.dia_operacion}T12:00:00`).toLocaleDateString("es-PE", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const cerrado = r.estado === "cerrado";
  const medios = r.medios.filter((m) => Number(m.ventas) > 0 || m.codigo === "efectivo");
  const lineas = [
    `*${cerrado ? "Cierre de caja" : "Resumen de caja (turno abierto)"} · ${d.local}*`,
    `📅 ${dia.charAt(0).toUpperCase()}${dia.slice(1)}`,
    "",
    `💰 Ventas totales: *${s(r.ventas)}* (${r.pedidos} ${r.pedidos === 1 ? "pedido" : "pedidos"})`,
    ...medios.map((m) => `• ${m.nombre}: ${s(m.ventas)}`),
    "",
  ];
  const efectivo = r.medios.find((m) => m.codigo === "efectivo");
  if (cerrado) {
    const difs = r.medios.map((m) => ({ nombre: m.nombre, dif: m.contado == null ? 0 : Math.round((Number(m.contado) - Number(m.esperado)) * 100) / 100 }));
    const total = Math.round(difs.reduce((a, x) => a + x.dif, 0) * 100) / 100;
    lineas.push(`🧮 Diferencia de caja: ${total === 0 ? "cuadra exacto ✅" : total > 0 ? `sobran ${s(total)}` : `faltan ${s(-total)} ⚠️`}`);
    for (const x of difs.filter((x) => x.dif !== 0)) lineas.push(`   ${x.nombre}: ${x.dif > 0 ? "+" : "−"}${s(Math.abs(x.dif))}`);
  } else {
    lineas.push(`🧮 Efectivo que debería haber: ${s(efectivo?.esperado)} (aún sin contar)`);
  }
  if (d.ganancia != null) lineas.push(`📈 Ganancia neta estimada: ${s(d.ganancia)}`);
  lineas.push(`🚫 Anulaciones: ${r.anulados}${r.anulados ? ` (${s(d.anuladosMonto)})` : ""}`);
  return lineas.join("\n");
}