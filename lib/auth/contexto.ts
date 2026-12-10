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
import { comoSistema, comoUsuario, type Consultor } from "@/lib/db/motor";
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

/** Restaurantes donde el correo del dispositivo es miembro activo. */
export const restaurantesDelDispositivo = cache(async (userId: string) => {
  const motor = await obtenerMotor();
  return comoUsuario(motor, { userId }, (c) =>
    c.q<RestauranteActual & { rol: Rol }>(
      `select r.id, r.nombre, r.ciudad, r.es_ejemplo, ur.rol
         from restaurantes r
         join usuarios_restaurante ur on ur.restaurante_id = r.id and ur.user_id = $1 and ur.activo
        where r.activo
        order by r.nombre`,
      [userId],
    ),
  );
});

export const requerirRestaurante = cache(async () => {
  const disp = await requerirDispositivo();
  const rest = verificar<CookieRest>((await cookies()).get(COOKIE_REST)?.value);
  const lista = await restaurantesDelDispositivo(disp.userId);
  if (!lista.length) redirect("/ingresar?sin=1");
  const elegido = rest ? lista.find((r) => r.id === rest.r) : lista.length === 1 ? lista[0] : undefined;
  if (!elegido) redirect("/restaurantes");
  return { dispositivo: disp, restaurante: elegido as RestauranteActual };
});

export const leerOperador = cache(async (restauranteId: string): Promise<Operador | null> => {
  const op = verificar<CookieOp>((await cookies()).get(COOKIE_OP)?.value);
  if (!op || op.r !== restauranteId) return null;
  const motor = await obtenerMotor();
  const filas = await comoSistema(motor, (c) =>
    c.q<{ id: string; user_id: string; rol: Rol; nombre_visible: string; avatar: string }>(
      `select id, user_id, rol, nombre_visible, avatar from usuarios_restaurante
        where id = $1 and user_id = $2 and restaurante_id = $3 and activo`,
      [op.ur, op.u, restauranteId],
    ),
  );
  const f = filas[0];
  return f ? { urId: f.id, userId: f.user_id, rol: f.rol, nombre: f.nombre_visible, avatar: f.avatar } : null;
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
