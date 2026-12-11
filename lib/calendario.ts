/** Tipos y fechas del calendario. Las fechas viajan como texto en hora de Lima ("2026-12-10", "09:30"). */

export type TipoEvento = "reunion" | "compra" | "proveedor" | "envio" | "otro";

export interface Evento {
  id: string;
  titulo: string;
  tipo: TipoEvento;
  /** Día en Lima: "YYYY-MM-DD". */
  fecha: string;
  /** Hora de inicio en Lima: "HH:MM" (vacía si es todo el día). */
  hora: string;
  /** Hora de fin en Lima: "HH:MM" o vacía. */
  hora_fin: string;
  todo_el_dia: boolean;
  proveedor_id: string | null;
  proveedor: string | null;
  lugar: string | null;
  notas: string | null;
  es_ejemplo: boolean;
}

export interface EventoForm {
  id?: string | null;
  titulo: string;
  tipo: TipoEvento;
  fecha: string;
  hora: string;
  hora_fin: string;
  todo_el_dia: boolean;
  proveedor_id: string | null;
  lugar: string;
  notas: string;
}

export const TIPOS: { id: TipoEvento; texto: string; corto: string }[] = [
  { id: "reunion", texto: "Reunión", corto: "Reuniones" },
  { id: "compra", texto: "Compra", corto: "Compras" },
  { id: "proveedor", texto: "Junta con proveedor", corto: "Proveedores" },
  { id: "envio", texto: "Entrega de insumos", corto: "Entregas" },
  { id: "otro", texto: "Otro", corto: "Otros" },
];

export const NOMBRE_TIPO = Object.fromEntries(TIPOS.map((t) => [t.id, t.texto])) as Record<TipoEvento, string>;

export const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
export const DIAS_CORTOS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
export const DIAS_LARGOS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];

const RE_FECHA = /^\d{4}-\d{2}-\d{2}$/;

/** Fecha en UTC a partir de "YYYY-MM-DD" (sin husos horarios de por medio). */
export function aFecha(s: string): Date {
  const [a, m, d] = s.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d));
}
export function aTexto(f: Date): string {
  return f.toISOString().slice(0, 10);
}
export function sumarDias(s: string, n: number): string {
  const f = aFecha(s);
  f.setUTCDate(f.getUTCDate() + n);
  return aTexto(f);
}
/** 0 = lunes … 6 = domingo. */
export function diaSemana(s: string): number {
  return (aFecha(s).getUTCDay() + 6) % 7;
}
export function lunesDe(s: string): string {
  return sumarDias(s, -diaSemana(s));
}
export function primeroDelMes(s: string): string {
  return s.slice(0, 8) + "01";
}
export function sumarMeses(s: string, n: number): string {
  const f = aFecha(primeroDelMes(s));
  f.setUTCMonth(f.getUTCMonth() + n);
  return aTexto(f);
}
export function esFecha(s: unknown): s is string {
  return typeof s === "string" && RE_FECHA.test(s) && !Number.isNaN(aFecha(s).getTime()) && aTexto(aFecha(s)) === s;
}

/** Hoy en Lima. */
export function hoyLima(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
/** Minutos desde la medianoche en Lima (para la línea de "ahora"). */
export function minutosAhoraLima(): number {
  const p = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Lima", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date());
  const [h, m] = p.split(":").map(Number);
  return (h % 24) * 60 + m;
}

/** Rango que muestra cada vista: el mes completo en semanas de lunes a domingo, o una semana. */
export function rangoVista(vista: "mes" | "semana", fecha: string): { desde: string; hasta: string } {
  if (vista === "semana") {
    const desde = lunesDe(fecha);
    return { desde, hasta: sumarDias(desde, 6) };
  }
  const desde = lunesDe(primeroDelMes(fecha));
  const ultimo = sumarDias(sumarMeses(fecha, 1), -1);
  return { desde, hasta: sumarDias(lunesDe(ultimo), 6) };
}

export function horaLegible(h: string): string {
  if (!h) return "";
  const [hh, mm] = h.split(":").map(Number);
  const sufijo = hh < 12 ? "a. m." : "p. m.";
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return mm ? `${h12}:${String(mm).padStart(2, "0")} ${sufijo}` : `${h12} ${sufijo}`;
}

export function minutos(h: string): number {
  const [hh, mm] = h.split(":").map(Number);
  return hh * 60 + mm;
}
