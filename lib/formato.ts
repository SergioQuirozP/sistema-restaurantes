/** Formatos peruanos: S/ 1,234.50 · 35.2 % · 10 dic 2026, 3:25 p. m. (hora de Lima). */

const soles = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function sol(v: string | number | null | undefined): string {
  if (v === null || v === undefined || v === "") return "—";
  const n = Number(v);
  if (!Number.isFinite(n)) return "—";
  return `${n < 0 ? "−" : ""}S/ ${soles.format(Math.abs(n))}`;
}

/** Costos unitarios muy chicos (S/ 0.001875 por gramo): hasta 6 decimales, sin ceros de más. */
export function solUnitario(v: string | number | null | undefined): string {
  if (v === null || v === undefined || v === "") return "—";
  const n = Number(v);
  if (!Number.isFinite(n)) return "—";
  if (Math.abs(n) >= 0.1) return sol(n);
  if (n > 0 && n < 0.000001) return "menos de S/ 0.000001";
  const txt = n.toFixed(6).replace(/0+$/, "").replace(/\.$/, "");
  return `S/ ${txt}`;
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

export function cantidad(v: string | number | null | undefined): string {
  if (v === null || v === undefined || v === "") return "—";
  const n = Number(v);
  return n.toLocaleString("en-US", { maximumFractionDigits: 3 });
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
