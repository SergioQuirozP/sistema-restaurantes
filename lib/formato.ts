/** Formatos peruanos: S/ 1,234.50 · 35.2 % · 10 dic 2026, 3:25 p. m. (hora de Lima). */

const soles = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function sol(v: string | number | null | undefined): string {
  if (v === null || v === undefined || v === "") return "—";
  const n = Number(v);
  if (!Number.isFinite(n)) return "—";
  return `${n < 0 ? "−" : ""}S/ ${soles.format(Math.abs(n))}`;
}

export function pct(v: string | number | null | undefined, decimales = 1): string {
  if (v === null || v === undefined || v === "") return "—";
  const n = Number(v);
  if (!Number.isFinite(n)) return "—";
  return `${n.toLocaleString("en-US", { minimumFractionDigits: decimales, maximumFractionDigits: decimales })} %`;
}

/** Porcentaje para pantallas: los valores absurdos (por datos mal cargados) se acotan a ±999 % para no romper el diseño. */
export function pctCorto(v: string | number | null | undefined, decimales = 1): string {
  if (v === null || v === undefined || v === "") return "—";
  const n = Number(v);
  if (!Number.isFinite(n)) return "—";
  if (n > 999) return "más de 999 %";
  if (n < -999) return "menos de −999 %";
  return pct(n, decimales);
}

/** Número sin ceros sobrantes (hasta 3 decimales). Para cantidades con unidad, usa cantidadLegible. */
export function cantidad(v: string | number | null | undefined): string {
  if (v === null || v === undefined || v === "") return "—";
  const n = Number(v);
  return n.toLocaleString("en-US", { maximumFractionDigits: 3 });
}

/*
 * ---------------- Números claros (Correcciones 01, Bloque 4) ----------------
 * Por dentro todo conserva su precisión (6 decimales en costos por unidad de uso).
 * Aquí solo cambia cómo se muestra: en la unidad grande natural y con 2 decimales.
 */

type UnidadUso = "g" | "kg" | "oz" | "ml" | "l" | "und" | string;

/** Cuántas unidades de uso caben en la unidad grande que entiende cualquiera (kg, litro, unidad). */
const A_GRANDE: Record<string, { factor: number; nombre: string }> = {
  g: { factor: 1000, nombre: "kg" },
  kg: { factor: 1, nombre: "kg" },
  oz: { factor: 35.27396195, nombre: "kg" },
  ml: { factor: 1000, nombre: "litro" },
  l: { factor: 1, nombre: "litro" },
  und: { factor: 1, nombre: "unidad" },
};

function dinero(n: number, decimales: number): string {
  const f = new Intl.NumberFormat("en-US", { minimumFractionDigits: decimales, maximumFractionDigits: decimales });
  return `${n < 0 ? "−" : ""}S/ ${f.format(Math.abs(n))}`;
}

/** Valor exacto para el tooltip: hasta 6 decimales, sin ceros de más. Ej.: "S/ 0.007119 por ml". */
export function exacto(v: string | number | null | undefined, unidad?: string): string {
  if (v === null || v === undefined || v === "") return "—";
  const n = Number(v);
  if (!Number.isFinite(n)) return "—";
  const txt = n.toFixed(6).replace(/0+$/, "").replace(/\.$/, "");
  return `S/ ${txt}${unidad ? ` por ${unidad}` : ""}`;
}

/**
 * Costo de un insumo o sub-receta en su unidad grande natural.
 *   0.002797 por g  → "S/ 2.80 por kg"
 *   0.007119 por ml → "S/ 7.12 por litro"
 *   2.2 por und     → "S/ 2.20 por unidad"
 * Si por kg o por litro sale menos de S/ 0.10, muestra hasta 3 decimales.
 */
export function costoPorUnidadGrande(costoPorUso: string | number | null | undefined, unidadUso: UnidadUso): string {
  if (costoPorUso === null || costoPorUso === undefined || costoPorUso === "") return "—";
  const n = Number(costoPorUso);
  if (!Number.isFinite(n)) return "—";
  const g = A_GRANDE[unidadUso] ?? { factor: 1, nombre: unidadUso };
  const grande = n * g.factor;
  const decimales = grande !== 0 && Math.abs(grande) < 0.1 ? 3 : 2;
  return `${dinero(grande, decimales)} por ${g.nombre}`;
}

/** Nombre de la unidad grande natural: g → "kg", ml → "litro", und → "unidad". */
export function unidadGrande(unidadUso: UnidadUso): string {
  return (A_GRANDE[unidadUso] ?? { nombre: unidadUso }).nombre;
}

/** Costo por unidad grande como número (para gráficos): 0.002797 por g → 2.797 por kg. */
export function aUnidadGrande(costoPorUso: string | number, unidadUso: UnidadUso): number {
  return Number(costoPorUso) * (A_GRANDE[unidadUso]?.factor ?? 1);
}

const NUM_LEGIBLE = new Intl.NumberFormat("en-US", { maximumFractionDigits: 3 });

function plural(n: number, uno: string, varios: string) {
  return Math.abs(n) === 1 ? uno : varios;
}

/**
 * Cantidad sin ceros sobrantes y en la unidad más legible.
 *   10000 ml → "10 litros"   2000 g → "2 kg"   0.25 kg → "250 g"   1.5 kg → "1.5 kg"   3 und → "3 unidades"
 */
export function cantidadLegible(v: string | number | null | undefined, unidad: string): string {
  if (v === null || v === undefined || v === "") return "—";
  let n = Number(v);
  if (!Number.isFinite(n)) return "—";
  let u = unidad;
  const abs = Math.abs(n);
  if (u === "g" && abs >= 1000) {
    n /= 1000;
    u = "kg";
  } else if (u === "kg" && abs > 0 && abs < 1) {
    n *= 1000;
    u = "g";
  } else if (u === "ml" && abs >= 1000) {
    n /= 1000;
    u = "l";
  } else if (u === "l" && abs > 0 && abs < 1) {
    n *= 1000;
    u = "ml";
  }
  // Evita colas de coma flotante (0.25 * 1000 = 250.00000000000003).
  n = Math.round(n * 1000) / 1000;
  const txt = NUM_LEGIBLE.format(n);
  switch (u) {
    case "l":
      return `${txt} ${plural(n, "litro", "litros")}`;
    case "und":
      return `${txt} ${plural(n, "unidad", "unidades")}`;
    default:
      return `${txt} ${u}`;
  }
}

/** Línea de receta: lo que usa el plato y lo que cuesta esa cantidad. Ej.: "50 g de crema de ají · S/ 0.51". */
export function lineaReceta(cantidadUsada: string | number, unidad: string, nombre: string, costoLinea: string | number): string {
  return `${cantidadLegible(cantidadUsada, unidad)} de ${nombre} · ${sol(costoLinea)}`;
}

const fechaHora = new Intl.DateTimeFormat("es-PE", {
  timeZone: "America/Lima",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});
const soloFecha = new Intl.DateTimeFormat("es-PE", { timeZone: "America/Lima", day: "numeric", month: "short", year: "numeric" });

export function fechaYHora(v: string | Date | null | undefined): string {
  if (!v) return "—";
  return fechaHora.format(new Date(v));
}

const soloHora = new Intl.DateTimeFormat("es-PE", { timeZone: "America/Lima", hour: "numeric", minute: "2-digit" });

export function hora(v: string | Date | null | undefined): string {
  if (!v) return "—";
  return soloHora.format(new Date(v));
}

export function fecha(v: string | Date | null | undefined): string {
  if (!v) return "—";
  // Fechas "YYYY-MM-DD" se leen como día calendario, sin correrlas por zona horaria.
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v)) {
    const [a, m, d] = v.split("-").map(Number);
    return soloFecha.format(new Date(Date.UTC(a, m - 1, d, 12)));
  }
  return soloFecha.format(new Date(v));
}

export function hoyLima(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima" }).format(new Date());
}
