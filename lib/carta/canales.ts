import type { FilaReal } from "@/lib/datos/cache";

/** Canal de referencia para la tabla principal: Salón; si el plato no se vende ahí, el primero con precio. */
export function filaBase(filas: FilaReal[]): FilaReal | undefined {
  return (
    filas.find((f) => f.canal_codigo === "salon" && f.precio !== null) ??
    filas.find((f) => f.canal_codigo === "mostrador" && f.precio !== null) ??
    filas.find((f) => f.precio !== null) ??
    filas[0]
  );
}

export interface GrupoCanal {
  clave: string;
  nombre: string;
  canales: FilaReal[];
  fila: FilaReal;
}

/**
 * Junta los canales que dan exactamente lo mismo (mismo precio, empaques y comisión)
 * para no repetirlos. Ej.: "Salón / Mostrador" si cuestan y cobran igual.
 */
export function agruparCanales(filas: FilaReal[]): GrupoCanal[] {
  const grupos = new Map<string, FilaReal[]>();
  for (const f of [...filas].sort((a, b) => a.canal_orden - b.canal_orden)) {
    const clave = [f.precio ?? "sin", f.costo_empaque, f.comision_canal ?? "0", f.comision_medio ?? "0"].join("|");
    grupos.set(clave, [...(grupos.get(clave) ?? []), f]);
  }
  return [...grupos.values()].map((canales) => ({
    clave: canales.map((c) => c.canal_codigo).join("+"),
    nombre: canales.map((c) => c.canal).join(" / "),
    canales,
    fila: canales[0],
  }));
}

/** Peor semáforo entre canales (para el filtro "Solo alertas"). */
export function peorSemaforo(filas: FilaReal[]): FilaReal["semaforo"] {
  if (filas.some((f) => f.semaforo === "rojo")) return "rojo";
  if (filas.some((f) => f.semaforo === "ambar")) return "ambar";
  if (filas.every((f) => f.semaforo === "sin_precio")) return "sin_precio";
  return "verde";
}
