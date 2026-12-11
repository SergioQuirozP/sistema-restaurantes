/**
 * Caché de lecturas que casi no cambian (costeo de la carta, unidades).
 * Regla: nunca se ve un dato viejo después de editarlo. Toda acción que escribe llama a
 * invalidarDatos(), que borra esta caché al instante (updateTag) y refresca las pantallas.
 * Además cada entrada vence sola a los 10 minutos y lleva la fecha de Lima en su clave,
 * porque los precios con "rige desde" cambian con el día.
 */
import "server-only";
import { revalidatePath, unstable_cache, updateTag } from "next/cache";
import { obtenerMotor } from "@/lib/db/servidor";
import { comoUsuario } from "@/lib/db/motor";
import { hoyLima } from "@/lib/formato";

export const ETIQUETA_DATOS = "datos-restaurante";

/** Llamar al final de cada acción del servidor que cambia datos. */
export function invalidarDatos() {
  updateTag(ETIQUETA_DATOS);
  revalidatePath("/", "layout");
}

export interface FilaCosteo {
  producto_id: string;
  producto: string;
  categoria_id: string;
  categoria: string;
  tipo: string;
  canal_id: string;
  canal_codigo: string;
  canal: string;
  precio: string | null;
  precio_neto: string | null;
  costo: string;
  comision_canal: string | null;
  comision_medio: string | null;
  margen: string | null;
  margen_pct: string | null;
  food_cost_pct: string | null;
  food_cost_max_pct: string;
  sobre_umbral: boolean;
  es_ejemplo: boolean;
  tasa_total_pct: string;
}

const costeoGuardado = unstable_cache(
  async (userId: string, restauranteId: string, fecha: string) => {
    const motor = await obtenerMotor();
    // costeo() vuelve a comprobar en la base que la persona sea admin o soporte de ese local.
    return comoUsuario(motor, { userId }, (c) => c.q<FilaCosteo>("select * from public.costeo($1, $2::date)", [restauranteId, fecha]));
  },
  ["costeo-v1"],
  { tags: [ETIQUETA_DATOS], revalidate: 600 },
);

/** Costeo de toda la carta (la base hace todos los cálculos). Solo para quien puede ver el costeo. */
export function costeoCarta(userId: string, restauranteId: string) {
  return costeoGuardado(userId, restauranteId, hoyLima());
}

/** Una fila por plato y canal: precio, IGV, receta, empaques, comisión y ganancia real. */
export interface FilaReal {
  producto_id: string;
  producto: string;
  categoria_id: string;
  categoria: string;
  tipo: string;
  agotado: boolean;
  canal_id: string;
  canal_codigo: string;
  canal: string;
  canal_orden: number;
  tasa_total_pct: string;
  precio: string | null;
  precio_neto: string | null;
  impuesto: string | null;
  costo_receta: string;
  costo_empaque: string;
  comision_canal: string | null;
  comision_medio: string | null;
  ganancia: string | null;
  margen_pct: string | null;
  food_cost_pct: string | null;
  food_cost_max_pct: string;
  semaforo: "verde" | "ambar" | "rojo" | "sin_precio";
  es_ejemplo: boolean;
}

const costeoRealGuardado = unstable_cache(
  async (userId: string, restauranteId: string, fecha: string) => {
    const motor = await obtenerMotor();
    // costeo_real() también comprueba en la base que sea admin o soporte.
    return comoUsuario(motor, { userId }, (c) => c.q<FilaReal>("select * from public.costeo_real($1, $2::date)", [restauranteId, fecha]));
  },
  ["costeo-real-v1"],
  { tags: [ETIQUETA_DATOS], revalidate: 600 },
);

export function costeoReal(userId: string, restauranteId: string) {
  return costeoRealGuardado(userId, restauranteId, hoyLima());
}

const hayEjemplosGuardado = unstable_cache(
  async (userId: string, restauranteId: string) => {
    const motor = await obtenerMotor();
    const [r] = await comoUsuario(motor, { userId }, (c) =>
      c.q<{ hay: boolean; simulando: boolean }>(
        "select public.hay_datos_ejemplo($1) as hay, exists (select 1 from public.turnos_caja where restaurante_id = $1 and es_ejemplo) as simulando",
        [restauranteId],
      ),
    );
    return { hay: Boolean(r?.hay), simulando: Boolean(r?.simulando) };
  },
  ["hay-ejemplos-v2"],
  { tags: [ETIQUETA_DATOS], revalidate: 600 },
);

/** ¿Quedan platos, insumos o proveedores de ejemplo? ¿Hay un día simulado? (solo lo ve el admin o el soporte) */
export function hayDatosEjemplo(userId: string, restauranteId: string) {
  return hayEjemplosGuardado(userId, restauranteId);
}