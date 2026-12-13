/**
 * Análisis del negocio: estado de resultados del mes, punto de equilibrio,
 * ventas por día y hora, e ingeniería de menú. Funciones puras (se prueban sin base de datos).
 */

export interface Resultados {
  ventas: number;
  impuestos: number;
  insumos: number;
  empaques: number;
  comisiones: number;
  /** Lo que dejan los platos: ventas sin impuestos, menos insumos, empaques y comisiones. */
  ganancia: number;
  pedidos: number;
  dias_con_venta: number;
}

export interface GastoFijo {
  categoria: string;
  descripcion: string | null;
  monto: number;
}

export interface Estado {
  ventas: number;
  impuestos: number;
  insumos: number;
  empaques: number;
  comisiones: number;
  contribucion: number;
  /** Porción de cada sol cobrado que queda para pagar los gastos fijos (0 a 1). */
  margenContribucion: number | null;
  gastosMes: number;
  /** Gastos fijos que corresponden a los días que van del mes. */
  gastosAlDia: number;
  resultado: number;
  /** Ventas (con impuestos) que hacen falta en el mes para no perder. */
  equilibrioMes: number | null;
  equilibrioDia: number | null;
  ventaPromedioDia: number;
  proyeccionVentas: number;
  proyeccionResultado: number | null;
}

const n = (v: unknown) => (v === null || v === undefined || v === "" ? 0 : Number(v));

export function normalizarResultados(r: Partial<Record<keyof Resultados, unknown>> | null | undefined): Resultados {
  return {
    ventas: n(r?.ventas),
    impuestos: n(r?.impuestos),
    insumos: n(r?.insumos),
    empaques: n(r?.empaques),
    comisiones: n(r?.comisiones),
    ganancia: n(r?.ganancia),
    pedidos: n(r?.pedidos),
    dias_con_venta: n(r?.dias_con_venta),
  };
}

/** Estado de resultados de lo que va del mes (día `dia` de `diasMes`). */
export function estadoResultados(r: Resultados, gastos: GastoFijo[], dia: number, diasMes: number): Estado {
  const gastosMes = gastos.reduce((s, g) => s + n(g.monto), 0);
  const gastosAlDia = (gastosMes * dia) / diasMes;
  const margen = r.ventas > 0 ? r.ganancia / r.ventas : null;
  const equilibrioMes = margen !== null && margen > 0 ? gastosMes / margen : null;
  const ventaPromedioDia = dia > 0 ? r.ventas / dia : 0;
  const proyeccionVentas = ventaPromedioDia * diasMes;
  return {
    ventas: r.ventas,
    impuestos: r.impuestos,
    insumos: r.insumos,
    empaques: r.empaques,
    comisiones: r.comisiones,
    contribucion: r.ganancia,
    margenContribucion: margen,
    gastosMes,
    gastosAlDia,
    resultado: r.ganancia - gastosAlDia,
    equilibrioMes,
    equilibrioDia: equilibrioMes === null ? null : equilibrioMes / diasMes,
    ventaPromedioDia,
    proyeccionVentas,
    proyeccionResultado: margen === null ? null : proyeccionVentas * margen - gastosMes,
  };
}

// ---------------------------------------------------------------------------
// Ventas por día y hora

export interface CeldaCalor {
  dow: number; // 1 = lunes … 7 = domingo
  hora: number;
  ventas: number;
  pedidos: number;
}

export const DIAS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"] as const;

export interface MapaCalor {
  horas: number[];
  filas: { dow: number; dia: string; veces: number; promedioDia: number; celdas: { hora: number; promedio: number; pedidos: number }[] }[];
  max: number;
  mejor: { dia: string; hora: number; promedio: number } | null;
  mejorDia: { dia: string; promedio: number } | null;
  peorDia: { dia: string; promedio: number } | null;
}

/** Cuántas veces cae cada día de la semana (1..7) entre dos fechas AAAA-MM-DD, ambas incluidas. */
export function vecesPorDia(desde: string, hasta: string): number[] {
  const veces = [0, 0, 0, 0, 0, 0, 0, 0];
  const d = new Date(`${desde}T12:00:00Z`);
  const fin = new Date(`${hasta}T12:00:00Z`);
  while (d <= fin) {
    veces[((d.getUTCDay() + 6) % 7) + 1] += 1;
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return veces;
}

/** Promedio de ventas por día de la semana y hora (cada celda: ventas de esa hora en un día típico). */
export function mapaCalor(celdas: CeldaCalor[], desde: string, hasta: string): MapaCalor {
  const veces = vecesPorDia(desde, hasta);
  const conVenta = celdas.filter((c) => n(c.ventas) > 0);
  if (!conVenta.length) return { horas: [], filas: [], max: 0, mejor: null, mejorDia: null, peorDia: null };
  const hMin = Math.min(...conVenta.map((c) => c.hora));
  const hMax = Math.max(...conVenta.map((c) => c.hora));
  const horas = Array.from({ length: hMax - hMin + 1 }, (_, i) => hMin + i);
  const mapa = new Map(conVenta.map((c) => [`${c.dow}-${c.hora}`, c]));
  let max = 0;
  let mejor: MapaCalor["mejor"] = null;
  const filas = DIAS.map((dia, i) => {
    const dow = i + 1;
    const v = Math.max(1, veces[dow]);
    const fila = horas.map((hora) => {
      const c = mapa.get(`${dow}-${hora}`);
      const promedio = c ? n(c.ventas) / v : 0;
      if (promedio > max) max = promedio;
      if (!mejor || promedio > mejor.promedio) mejor = { dia, hora, promedio };
      return { hora, promedio, pedidos: c ? n(c.pedidos) : 0 };
    });
    return { dow, dia, veces: veces[dow], promedioDia: fila.reduce((s, c) => s + c.promedio, 0), celdas: fila };
  });
  const conDatos = filas.filter((f) => f.veces > 0 && f.promedioDia > 0);
  const orden = [...conDatos].sort((a, b) => b.promedioDia - a.promedioDia);
  return {
    horas,
    filas,
    max,
    mejor,
    mejorDia: orden[0] ? { dia: orden[0].dia, promedio: orden[0].promedioDia } : null,
    peorDia: orden.length > 1 ? { dia: orden[orden.length - 1].dia, promedio: orden[orden.length - 1].promedioDia } : null,
  };
}

/** "8 p. m." */
export function textoHora(h: number): string {
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12} ${h < 12 ? "a. m." : "p. m."}`;
}

// ---------------------------------------------------------------------------
// Ingeniería de menú (método de Kasavana y Smith)

export type GrupoCarta = "estrella" | "caballito" | "joya" | "revisar";

export interface PlatoVendido {
  producto_id: string;
  nombre: string;
  categoria: string;
  cantidad: number;
  ingresos: number;
  ganancia: number;
}

export interface PlatoClasificado extends PlatoVendido {
  /** Ganancia real por plato vendido (si no se vendió, la de la carta). */
  porUnidad: number;
  grupo: GrupoCarta;
  sinVentas: boolean;
}

export interface Clasificacion {
  platos: PlatoClasificado[];
  /** Un plato es popular si vende al menos esto en el periodo (70 % de lo que tocaría a cada plato). */
  umbralPopularidad: number;
  /** Un plato deja mucho si su ganancia por plato es al menos el promedio de lo vendido. */
  margenPromedio: number;
  totalVendidos: number;
}

export const GRUPOS: Record<GrupoCarta, { titulo: string; resumen: string; accion: string }> = {
  estrella: { titulo: "Estrellas", resumen: "Se venden mucho y dejan mucho.", accion: "Cuídalos: misma receta, buen lugar en la carta y que nunca se agoten." },
  caballito: { titulo: "Caballitos de batalla", resumen: "Se venden mucho pero dejan poco.", accion: "Sube un poco el precio o baja el costo de la receta o el empaque." },
  joya: { titulo: "Joyas escondidas", resumen: "Dejan mucho pero se venden poco.", accion: "Recomiéndalos, ponlos primero en la carta o en un combo." },
  revisar: { titulo: "Para revisar", resumen: "Se venden poco y dejan poco.", accion: "Cámbiales la receta o el precio, o sácalos de la carta." },
};

export function clasificarCarta(platos: PlatoVendido[], gananciaCarta: Map<string, number | null> = new Map()): Clasificacion {
  const lista = platos.map((p) => ({ ...p, cantidad: n(p.cantidad), ingresos: n(p.ingresos), ganancia: n(p.ganancia) }));
  const totalVendidos = lista.reduce((s, p) => s + p.cantidad, 0);
  const totalGanancia = lista.reduce((s, p) => s + p.ganancia, 0);
  const umbralPopularidad = lista.length ? (totalVendidos / lista.length) * 0.7 : 0;
  const margenPromedio = totalVendidos > 0 ? totalGanancia / totalVendidos : 0;
  const clasificados = lista.map((p): PlatoClasificado => {
    const sinVentas = p.cantidad === 0;
    const porUnidad = sinVentas ? n(gananciaCarta.get(p.producto_id)) : p.ganancia / p.cantidad;
    const popular = !sinVentas && p.cantidad >= umbralPopularidad;
    const alto = porUnidad >= margenPromedio && porUnidad > 0;
    const grupo: GrupoCarta = popular && alto ? "estrella" : popular ? "caballito" : alto ? "joya" : "revisar";
    return { ...p, porUnidad, grupo, sinVentas };
  });
  return { platos: clasificados, umbralPopularidad, margenPromedio, totalVendidos };
}
