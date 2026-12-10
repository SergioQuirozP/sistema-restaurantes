/**
 * Sesión en tres capas, como pide el documento:
 *  1. Dispositivo: correo y contraseña una vez (30 días).
 *  2. Restaurante elegido (si el correo tiene varios).
 *  3. Operador: quién está usando el equipo ahora, con su PIN. Vence a los 5 minutos sin actividad.
 * Todas las consultas del usuario corren como el operador, con RLS.
 */
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { firmar, verificar } from "./firma";
import { obtenerMotor } from "@/lib/db/servidor";
import { comoUsuario, type Consultor } from "@/lib/db/motor";
import type { Rol } from "./permisos";

export const COOKIE_DISP = "sr_disp";
export const COOKIE_REST = "sr_rest";
export const COOKIE_OP = "sr_op";
export const MINUTOS_INACTIVIDAD = 5;
const DIAS_DISPOSITIVO = 30;

interface CookieDisp {
  u: string;
  e: string;
  exp: number;
}
interface CookieRest {
  r: string;
  exp: number;
}
interface CookieOp {
  ur: string;
  u: string;
  r: string;
  exp: number;
}

export interface Operador {
  urId: string;
  userId: string;
  rol: Rol;
  nombre: string;
  avatar: string;
}

export interface RestauranteActual {
  id: string;
  nombre: string;
  ciudad: string | null;
  es_ejemplo: boolean;
}

export interface Contexto {
  dispositivo: { userId: string; email: string };
  restaurante: RestauranteActual;
  operador: Operador;
}

const opcionesCookie = (maxAgeSeg: number) => ({
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: maxAgeSeg,
});

// ---------- Escritura (solo en acciones del servidor) ----------

export async function guardarDispositivo(userId: string, email: string) {
  const exp = Date.now() + DIAS_DISPOSITIVO * 86400_000;
  (await cookies()).set(COOKIE_DISP, firmar({ u: userId, e: email, exp }), opcionesCookie(DIAS_DISPOSITIVO * 86400));
}

export async function guardarRestaurante(restauranteId: string) {
  const exp = Date.now() + DIAS_DISPOSITIVO * 86400_000;
  (await cookies()).set(COOKIE_REST, firmar({ r: restauranteId, exp }), opcionesCookie(DIAS_DISPOSITIVO * 86400));
}

export async function guardarOperador(urId: string, userId: string, restauranteId: string) {
  const exp = Date.now() + MINUTOS_INACTIVIDAD * 60_000;
  (await cookies()).set(COOKIE_OP, firmar({ ur: urId, u: userId, r: restauranteId, exp }), opcionesCookie(MINUTOS_INACTIVIDAD * 60));
}

export async function renovarOperador(): Promise<boolean> {
  const c = await cookies();
  const op = verificar<CookieOp>(c.get(COOKIE_OP)?.value);
  if (!op) return false;
  await guardarOperador(op.ur, op.u, op.r);
  return true;
}

export async function cerrarOperador() {
  (await cookies()).delete(COOKIE_OP);
}

export async function cerrarTodo() {
  const c = await cookies();
  c.delete(COOKIE_OP);
  c.delete(COOKIE_REST);
  c.delete(COOKIE_DISP);
}

// ---------- Lectura ----------

export const leerDispositivo = cache(async () => {
  const d = verificar<CookieDisp>((await cookies()).get(COOKIE_DISP)?.value);
  return d ? { userId: d.u, email: d.e } : null;
});

export async function requerirDispositivo() {
  const d = await leerDispositivo();
  if (!d) redirect("/ingresar");
  return d;
}

interface FilaSesion extends RestauranteActual {
  rol: Rol;
  op_id: string | null;
  op_user: string | null;
  op_rol: Rol | null;
  op_nombre: string | null;
  op_avatar: string | null;
}

/**
 * Una sola ida y vuelta a la base por página: los restaurantes donde el correo del dispositivo
 * es miembro activo y, si hay cookie de operador, sus datos (verificados contra la base).
 * La membresía se filtra explícitamente por user_id, igual que haría la política RLS.
 */
const leerSesion = cache(async (userId: string, op: CookieOp | null): Promise<FilaSesion[]> => {
  const motor = await obtenerMotor();
  return motor.consulta<FilaSesion>(
    `select r.id, r.nombre, r.ciudad, r.es_ejemplo, ur.rol,
            o.id as op_id, o.user_id as op_user, o.rol as op_rol, o.nombre_visible as op_nombre, o.avatar as op_avatar
       from restaurantes r
       join usuarios_restaurante ur on ur.restaurante_id = r.id and ur.user_id = $1 and ur.activo
       left join usuarios_restaurante o on o.restaurante_id = r.id and o.id = $2::uuid and o.user_id = $3::uuid and o.activo
      where r.activo
      order by r.nombre`,
    [userId, op?.ur ?? null, op?.u ?? null],
  );
});

const cookieOperador = cache(async () => verificar<CookieOp>((await cookies()).get(COOKIE_OP)?.value));

/** Restaurantes donde el correo del dispositivo es miembro activo. */
export const restaurantesDelDispositivo = cache(async (userId: string): Promise<(RestauranteActual & { rol: Rol })[]> => {
  const filas = await leerSesion(userId, await cookieOperador());
  return filas.map((f) => ({ id: f.id, nombre: f.nombre, ciudad: f.ciudad, es_ejemplo: f.es_ejemplo, rol: f.rol }));
});

const elegirRestaurante = cache(async () => {
  const disp = await requerirDispositivo();
  const rest = verificar<CookieRest>((await cookies()).get(COOKIE_REST)?.value);
  const filas = await leerSesion(disp.userId, await cookieOperador());
  if (!filas.length) redirect("/ingresar?sin=1");
  const elegido = rest ? filas.find((r) => r.id === rest.r) : filas.length === 1 ? filas[0] : undefined;
  if (!elegido) redirect("/restaurantes");
  return { disp, fila: elegido };
});

export const requerirRestaurante = cache(async () => {
  const { disp, fila } = await elegirRestaurante();
  const restaurante: RestauranteActual = { id: fila.id, nombre: fila.nombre, ciudad: fila.ciudad, es_ejemplo: fila.es_ejemplo };
  return { dispositivo: disp, restaurante };
});

export const leerOperador = cache(async (restauranteId: string): Promise<Operador | null> => {
  const op = await cookieOperador();
  if (!op || op.r !== restauranteId) return null;
  const { fila } = await elegirRestaurante();
  if (fila.id !== restauranteId || !fila.op_id || !fila.op_user || !fila.op_rol) return null;
  return { urId: fila.op_id, userId: fila.op_user, rol: fila.op_rol, nombre: fila.op_nombre ?? "", avatar: fila.op_avatar ?? "" };
});

export const requerirOperador = cache(async (): Promise<Contexto> => {
  const { dispositivo, restaurante } = await requerirRestaurante();
  const operador = await leerOperador(restaurante.id);
  if (!operador) redirect("/quien-eres");
  return { dispositivo, restaurante, operador };
});

/** Corre consultas como el operador actual (rol authenticated + RLS). */
export async function consultar<T>(
  fn: (c: Consultor, ctx: Contexto) => Promise<T>,
  opciones: { motivo?: string | null; origenCosto?: "manual" | "importacion" | "compra" } = {},
): Promise<T> {
  const ctx = await requerirOperador();
  const motor = await obtenerMotor();
  return comoUsuario(
    motor,
    { userId: ctx.operador.userId, motivo: opciones.motivo, dispositivo: ctx.dispositivo.email, origenCosto: opciones.origenCosto },
    (c) => fn(c, ctx),
  );
}
