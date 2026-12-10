import "server-only";
import type { Consultor } from "@/lib/db/motor";
import { mensajeDeError } from "@/lib/errores";
import { leerLibro, type ErrorImportacion } from "./leer";
import { validarLibro, type Catalogo, type Plan } from "./validar";
import { aplicarPlan, type ResumenImportacion } from "./aplicar";
import { normalizar } from "./esquema";

export interface FilaVista {
  producto: string;
  costo: number;
  precio_min: number | null;
  precio_max: number | null;
  food_cost_max: number | null;
  sobre_umbral: boolean;
  nuevo: boolean;
}
export type ResultadoImportacion =
  | { ok: false; errores: ErrorImportacion[] }
  | { ok: true; resumen: ResumenImportacion; vista: FilaVista[]; umbral: number; guardado: boolean };

export async function leerCatalogo(c: Consultor, rid: string): Promise<Catalogo> {
  const [insumos, subrecetas, productos, canales, estaciones, unidades] = await Promise.all([
    c.q<{ nombre: string; unidad_uso: string }>("select nombre, unidad_uso from insumos where restaurante_id = $1 and activo", [rid]),
    c.q<{ nombre: string; unidad: string }>("select nombre, rendimiento_unidad as unidad from subrecetas where restaurante_id = $1 and activo", [rid]),
    c.q<{ nombre: string; tipo: string }>("select nombre, tipo from productos where restaurante_id = $1 and activo", [rid]),
    c.q<{ id: string; nombre: string; codigo: string }>("select id, nombre, codigo from canales where restaurante_id = $1 and activo order by orden", [rid]),
    c.q<{ id: string; nombre: string }>("select id, nombre from estaciones where restaurante_id = $1 and activo", [rid]),
    c.q<{ codigo: string; unidad_base: string; factor_base: string }>("select codigo, unidad_base, factor_base::text from unidades"),
  ]);
  return { insumos, subrecetas, productos, canales, estaciones, unidades };
}

class Deshacer extends Error {
  constructor(public resultado: ResultadoImportacion) {
    super("vista previa");
  }
}

/**
 * Lee, valida y aplica el archivo en una sola transacción. Si hay un error o si es solo
 * vista previa, se deshace todo: nunca queda una importación a medias.
 */
export async function procesarArchivo(
  correr: <T>(fn: (c: Consultor, rid: string) => Promise<T>) => Promise<T>,
  archivo: ArrayBuffer,
  guardar: boolean,
): Promise<ResultadoImportacion> {
  const { libro, errores: erroresForma } = await leerLibro(archivo);
  if (erroresForma.length && !Object.keys(libro).length) return { ok: false, errores: erroresForma };
  try {
    return await correr(async (c, rid) => {
      const catalogo = await leerCatalogo(c, rid);
      const { plan, errores } = validarLibro(libro, catalogo);
      const todos = [...erroresForma, ...errores];
      if (todos.length) throw new Deshacer({ ok: false, errores: todos });
      const antes = new Set(catalogo.productos.map((p) => normalizar(p.nombre)));
      const resumen = await aplicarPlan(c, rid, plan);
      const { vista, umbral } = await vistaPrevia(c, rid, plan, antes);
      const resultado: ResultadoImportacion = { ok: true, resumen, vista, umbral, guardado: guardar };
      if (!guardar) throw new Deshacer(resultado);
      return resultado;
    });
  } catch (e) {
    if (e instanceof Deshacer) return e.resultado;
    return { ok: false, errores: [{ hoja: "Archivo", fila: null, mensaje: mensajeDeError(e) }] };
  }
}

async function vistaPrevia(c: Consultor, rid: string, plan: Plan, antes: Set<string>) {
  const tocados = new Set([...plan.productos.map((p) => normalizar(p.nombre)), ...plan.recetas.map((r) => normalizar(r.producto)), ...plan.precios.map((p) => normalizar(p.producto))]);
  const filas = await c.q<{ producto: string; costo: string; precio_min: string | null; precio_max: string | null; fc: string | null; sobre: boolean; umbral: string }>(
    `select producto, max(costo) as costo, min(precio) as precio_min, max(precio) as precio_max, max(food_cost_pct) as fc,
            bool_or(coalesce(sobre_umbral, false)) as sobre, max(food_cost_max_pct) as umbral
       from v_costeo where restaurante_id = $1 group by producto order by producto`,
    [rid],
  );
  const usar = tocados.size ? filas.filter((f) => tocados.has(normalizar(f.producto))) : filas;
  return {
    umbral: Number(filas[0]?.umbral ?? 35),
    vista: usar.map((f) => ({
      producto: f.producto,
      costo: Number(f.costo),
      precio_min: f.precio_min === null ? null : Number(f.precio_min),
      precio_max: f.precio_max === null ? null : Number(f.precio_max),
      food_cost_max: f.fc === null ? null : Number(f.fc),
      sobre_umbral: f.sobre,
      nuevo: !antes.has(normalizar(f.producto)),
    })),
  };
}
