"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { obtenerMotor } from "@/lib/db/servidor";
import { comoUsuario } from "@/lib/db/motor";
import { verificarCredenciales } from "@/lib/auth/proveedor-auth";
import {
  cerrarOperador,
  cerrarTodo,
  guardarDispositivo,
  guardarOperador,
  guardarRestaurante,
  renovarOperador,
  requerirOperador,
  requerirRestaurante,
  restaurantesDelDispositivo,
  leerDispositivo,
} from "@/lib/auth/contexto";
import { mensajeDeError } from "@/lib/errores";

export interface EstadoIngreso {
  error?: string;
  correo?: string;
}

const esquemaIngreso = z.object({
  correo: z.string().trim().toLowerCase().email("Escribe un correo válido, por ejemplo caja@turestaurante.pe"),
  clave: z.string().min(1, "Escribe tu contraseña"),
});

export async function ingresar(_: EstadoIngreso, form: FormData): Promise<EstadoIngreso> {
  const datos = esquemaIngreso.safeParse({ correo: form.get("correo"), clave: form.get("clave") });
  const correo = String(form.get("correo") ?? "");
  if (!datos.success) return { error: datos.error.issues[0].message, correo };
  const motor = await obtenerMotor();
  const userId = await verificarCredenciales(motor, datos.data.correo, datos.data.clave);
  if (!userId) return { error: "El correo o la contraseña no coinciden. Revisa y vuelve a intentar.", correo };
  const lista = await restaurantesDelDispositivo(userId);
  if (!lista.length) return { error: "Este correo no tiene ningún restaurante activo. Pídele acceso al admin.", correo };
  await guardarDispositivo(userId, datos.data.correo);
  if (lista.length === 1) {
    await guardarRestaurante(lista[0].id);
    redirect("/quien-eres");
  }
  redirect("/restaurantes");
}

export async function elegirRestaurante(restauranteId: string) {
  const disp = await leerDispositivo();
  if (!disp) redirect("/ingresar");
  const lista = await restaurantesDelDispositivo(disp.userId);
  if (!lista.some((r) => r.id === restauranteId)) redirect("/restaurantes");
  await guardarRestaurante(restauranteId);
  await cerrarOperador();
  redirect("/quien-eres");
}

export type ResultadoPin =
  | { ok: true }
  | { ok: false; motivo: "incorrecto" | "bloqueado" | "sin_pin" | "no_encontrado" | "error"; mensaje: string; intentosRestantes?: number; hasta?: string };

export async function entrarConPin(usuarioRestauranteId: string, pin: string): Promise<ResultadoPin> {
  const { dispositivo, restaurante } = await requerirRestaurante();
  const motor = await obtenerMotor();
  try {
    const [fila] = await comoUsuario(motor, { userId: dispositivo.userId, dispositivo: dispositivo.email }, (c) =>
      c.q<{ r: { ok: boolean; motivo?: string; intentos_restantes?: number; bloqueado_hasta?: string; user_id?: string; restaurante_id?: string } }>(
        "select verificar_pin($1, $2) as r",
        [usuarioRestauranteId, pin],
      ),
    );
    const r = fila.r;
    if (r.ok && r.user_id && r.restaurante_id === restaurante.id) {
      await guardarOperador(usuarioRestauranteId, r.user_id, restaurante.id);
      return { ok: true };
    }
    switch (r.motivo) {
      case "bloqueado":
        return { ok: false, motivo: "bloqueado", mensaje: "Por seguridad, este PIN quedó bloqueado 5 minutos.", hasta: r.bloqueado_hasta };
      case "sin_pin":
        return { ok: false, motivo: "sin_pin", mensaje: "Esta persona todavía no tiene PIN. El admin se lo pone en Configuración > Usuarios." };
      case "incorrecto":
        return {
          ok: false,
          motivo: "incorrecto",
          mensaje: r.intentos_restantes === 1 ? "PIN incorrecto. Te queda 1 intento." : `PIN incorrecto. Te quedan ${r.intentos_restantes} intentos.`,
          intentosRestantes: r.intentos_restantes,
        };
      default:
        return { ok: false, motivo: "no_encontrado", mensaje: "No encontramos a esa persona en este restaurante." };
    }
  } catch (e) {
    return { ok: false, motivo: "error", mensaje: mensajeDeError(e) };
  }
}

export async function cambiarDeUsuario() {
  await cerrarOperador();
  redirect("/quien-eres");
}

/** Llamado por el cliente mientras hay actividad: estira la sesión del operador otros 5 minutos. */
export async function mantenerActivo(): Promise<boolean> {
  return renovarOperador();
}

export async function bloquearPorInactividad() {
  await cerrarOperador();
  redirect("/quien-eres?inactivo=1");
}

export async function salirDelDispositivo() {
  await cerrarTodo();
  redirect("/ingresar");
}

export type ResultadoAutorizacion = { ok: true; nombre: string; usuarioRestauranteId: string } | { ok: false; mensaje: string };

/** Autorización del admin en el mismo dispositivo: devuelve quién autorizó. */
export async function autorizarConPinAdmin(pin: string, accion: string): Promise<ResultadoAutorizacion> {
  const ctx = await requerirOperador();
  const motor = await obtenerMotor();
  try {
    const [fila] = await comoUsuario(motor, { userId: ctx.operador.userId, dispositivo: ctx.dispositivo.email }, (c) =>
      c.q<{ r: { ok: boolean; motivo?: string; nombre?: string; usuario_restaurante_id?: string; intentos_restantes?: number } }>(
        "select autorizar_admin($1, $2, $3) as r",
        [ctx.restaurante.id, pin, accion],
      ),
    );
    const r = fila.r;
    if (r.ok && r.nombre && r.usuario_restaurante_id) return { ok: true, nombre: r.nombre, usuarioRestauranteId: r.usuario_restaurante_id };
    if (r.motivo === "bloqueado") return { ok: false, mensaje: "Demasiados intentos. La autorización queda bloqueada 5 minutos." };
    return {
      ok: false,
      mensaje: `Ese PIN no es de un admin de este restaurante.${r.intentos_restantes ? ` Quedan ${r.intentos_restantes} intentos.` : ""}`,
    };
  } catch (e) {
    return { ok: false, mensaje: mensajeDeError(e) };
  }
}
