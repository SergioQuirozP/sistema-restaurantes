"use server";

import crypto from "node:crypto";
import { invalidarDatos } from "@/lib/datos/cache";
import { consultar, requerirOperador } from "@/lib/auth/contexto";
import { obtenerMotor } from "@/lib/db/servidor";
import { buscarUsuarioAuthPorEmail, crearUsuarioAuth } from "@/lib/auth/proveedor-auth";
import { TABLAS, type DefCampo } from "@/lib/config/tablas";
import { CAMPOS_RESTAURANTE, CAMPOS_UMBRALES } from "@/lib/config/campos";
import { fallo, type Resultado } from "@/lib/errores";
import { puede, type Rol } from "@/lib/auth/permisos";

type Valor = string | number | boolean | null | undefined;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

class ErrorCampo extends Error {}

/** Convierte y valida un valor según su definición. Lanza ErrorCampo con un mensaje claro. */
async function convertirCampo(def: DefCampo, crudo: Valor): Promise<unknown> {
  const vacio = crudo === null || crudo === undefined || (typeof crudo === "string" && crudo.trim() === "");
  if (def.tipo === "bool") return crudo === true || crudo === "true" || crudo === "on";
  if (vacio) {
    if (def.requerido) throw new ErrorCampo(`Completa "${def.etiqueta}".`);
    return null;
  }
  const txt = String(crudo).trim();
  switch (def.tipo) {
    case "texto":
      if (txt.length > 200) throw new ErrorCampo(`"${def.etiqueta}" es demasiado largo (máximo 200 letras).`);
      if (def.campo === "ruc" && !/^\d{11}$/.test(txt)) throw new ErrorCampo("El RUC debe tener 11 dígitos.");
      if (def.campo === "telefono" && !/^[0-9 +()-]{6,20}$/.test(txt)) throw new ErrorCampo("Escribe el teléfono solo con números. Ej.: 987 654 321");
      if (def.campo === "ticketera_ip" && !/^\d{1,3}(\.\d{1,3}){3}(:\d{1,5})?$/.test(txt)) throw new ErrorCampo("La IP debe verse así: 192.168.1.50 o 192.168.1.50:9100");
      return txt;
    case "numero":
    case "pct":
    case "dinero":
    case "entero": {
      const n = Number(txt.replace(",", "."));
      if (!Number.isFinite(n)) throw new ErrorCampo(`"${def.etiqueta}" debe ser un número. Ej.: 12.50`);
      if (def.tipo === "entero" && !Number.isInteger(n)) throw new ErrorCampo(`"${def.etiqueta}" debe ser un número entero.`);
      if (def.min !== undefined && n < def.min) throw new ErrorCampo(`"${def.etiqueta}" no puede ser menor que ${def.min}.`);
      if (def.max !== undefined && n > def.max) throw new ErrorCampo(`"${def.etiqueta}" no puede ser mayor que ${def.max}.`);
      return def.tipo === "dinero" ? n.toFixed(2) : String(n);
    }
    case "fecha":
      if (!/^\d{4}-\d{2}-\d{2}$/.test(txt)) throw new ErrorCampo(`"${def.etiqueta}" debe ser una fecha.`);
      return txt;
    case "hora":
      if (!/^\d{2}:\d{2}$/.test(txt)) throw new ErrorCampo(`"${def.etiqueta}" debe ser una hora. Ej.: 04:00`);
      return txt;
    case "opcion":
      if (!def.opciones?.some((o) => o.valor === txt)) throw new ErrorCampo(`Elige una opción válida en "${def.etiqueta}".`);
      return txt;
    case "ref":
      if (!UUID.test(txt)) throw new ErrorCampo(`Elige una opción válida en "${def.etiqueta}".`);
      return txt;
  }
}

export async function guardarRegistro(tabla: string, id: string | null, valores: Record<string, Valor>): Promise<Resultado> {
  const def = TABLAS[tabla];
  if (!def) return { ok: false, error: "Esa tabla no se puede editar desde aquí." };
  if (id && !UUID.test(id)) return { ok: false, error: "Registro no válido." };
  try {
    const columnas: string[] = [];
    const datos: unknown[] = [];
    for (const c of def.campos) {
      if (id && c.soloCrear) continue;
      if (!(c.campo in valores) && c.tipo !== "bool") {
        if (!id && c.requerido) throw new ErrorCampo(`Completa "${c.etiqueta}".`);
        continue;
      }
      columnas.push(c.campo);
      datos.push(await convertirCampo(c, valores[c.campo]));
    }
    await consultar(async (c, ctx) => {
      if (id) {
        const sets = columnas.map((col, i) => `${col} = $${i + 1}`).join(", ");
        const filas = await c.q(`update ${def.tabla} set ${sets} where id = $${columnas.length + 1} and restaurante_id = $${columnas.length + 2} returning id`, [
          ...datos,
          id,
          ctx.restaurante.id,
        ]);
        if (!filas.length) throw Object.assign(new Error("sin permiso"), { code: "42501" });
      } else {
        const cols = ["restaurante_id", ...columnas];
        const marcadores = cols.map((_, i) => `$${i + 1}`).join(", ");
        await c.q(`insert into ${def.tabla} (${cols.join(", ")}) values (${marcadores})`, [ctx.restaurante.id, ...datos]);
      }
    });
    invalidarDatos();
    return { ok: true, mensaje: id ? "Cambios guardados." : `Listo, ${def.singular} agregado.` };
  } catch (e) {
    if (e instanceof ErrorCampo) return { ok: false, error: e.message };
    return fallo(e);
  }
}

export async function cambiarActivo(tabla: string, id: string, activo: boolean): Promise<Resultado> {
  const permitidas = [...Object.keys(TABLAS), "mesas", "usuarios_restaurante"];
  if (!permitidas.includes(tabla) || !UUID.test(id)) return { ok: false, error: "No se puede cambiar." };
  try {
    await consultar(async (c, ctx) => {
      const filas = await c.q(`update ${tabla} set activo = $1 where id = $2 and restaurante_id = $3 returning id`, [activo, id, ctx.restaurante.id]);
      if (!filas.length) throw Object.assign(new Error("sin permiso"), { code: "42501" });
    });
    invalidarDatos();
    return { ok: true, mensaje: activo ? "Reactivado." : "Desactivado. Ya no aparece en las listas, pero su historia se mantiene." };
  } catch (e) {
    return fallo(e);
  }
}

// ---------- Restaurante y umbrales (un solo registro) ----------

export async function guardarRestaurante(valores: Record<string, Valor>): Promise<Resultado> {
  try {
    const cols: string[] = [];
    const datos: unknown[] = [];
    for (const c of CAMPOS_RESTAURANTE) {
      const v = await convertirCampo(c, valores[c.campo]);
      if (c.campo === "ruc" && v !== null && !/^\d{11}$/.test(String(v))) throw new ErrorCampo("El RUC debe tener 11 dígitos.");
      cols.push(c.campo);
      datos.push(v);
    }
    await consultar(async (c, ctx) => {
      const sets = cols.map((col, i) => `${col} = $${i + 1}`).join(", ");
      const filas = await c.q(`update restaurantes set ${sets} where id = $${cols.length + 1} returning id`, [...datos, ctx.restaurante.id]);
      if (!filas.length) throw Object.assign(new Error("sin permiso"), { code: "42501" });
    });
    invalidarDatos();
    return { ok: true, mensaje: "Datos del local guardados." };
  } catch (e) {
    if (e instanceof ErrorCampo) return { ok: false, error: e.message };
    return fallo(e);
  }
}

export async function guardarUmbrales(valores: Record<string, Valor>): Promise<Resultado> {
  try {
    const cols: string[] = [];
    const datos: unknown[] = [];
    for (const c of CAMPOS_UMBRALES) {
      cols.push(c.campo);
      datos.push(await convertirCampo(c, valores[c.campo]));
    }
    const v = (campo: string) => Number(datos[cols.indexOf(campo)]);
    if (v("cocina_alerta_rojo_min") <= v("cocina_alerta_ambar_min")) throw new ErrorCampo("La alerta roja debe ser después de la ámbar. Ej.: ámbar 15 min, roja 25 min.");
    if (v("margen_neto_ok_pct") < v("margen_neto_min_pct")) throw new ErrorCampo("El margen saludable debe ser igual o mayor que el mínimo. Ej.: mínimo 25 %, saludable 40 %.");
    await consultar(async (c, ctx) => {
      const sets = cols.map((col, i) => `${col} = $${i + 1}`).join(", ");
      const filas = await c.q(`update umbrales set ${sets} where restaurante_id = $${cols.length + 1} returning id`, [...datos, ctx.restaurante.id]);
      if (!filas.length) throw Object.assign(new Error("sin permiso"), { code: "42501" });
    });
    invalidarDatos();
    return { ok: true, mensaje: "Umbrales guardados." };
  } catch (e) {
    if (e instanceof ErrorCampo) return { ok: false, error: e.message };
    return fallo(e);
  }
}

// ---------- Mesas ----------

export async function guardarMesa(
  id: string | null,
  v: { zona_id: string; numero: string; capacidad: number; forma: "cuadrada" | "redonda"; pos_x?: number; pos_y?: number },
): Promise<Resultado<{ id: string }>> {
  try {
    if (!UUID.test(v.zona_id)) throw new ErrorCampo("Elige una zona.");
    const numero = String(v.numero ?? "").trim();
    if (!numero || numero.length > 10) throw new ErrorCampo("Escribe el número o nombre corto de la mesa. Ej.: 7 o T2");
    const cap = Math.round(Number(v.capacidad));
    if (!(cap >= 1 && cap <= 50)) throw new ErrorCampo("La capacidad va de 1 a 50 personas.");
    if (v.forma !== "cuadrada" && v.forma !== "redonda") throw new ErrorCampo("Elige la forma de la mesa.");
    const nuevoId = await consultar(async (c, ctx) => {
      if (id) {
        const f = await c.q<{ id: string }>(
          "update mesas set zona_id = $1, numero = $2, capacidad = $3, forma = $4 where id = $5 and restaurante_id = $6 returning id",
          [v.zona_id, numero, cap, v.forma, id, ctx.restaurante.id],
        );
        if (!f.length) throw Object.assign(new Error("sin permiso"), { code: "42501" });
        return f[0].id;
      }
      const f = await c.q<{ id: string }>(
        "insert into mesas (restaurante_id, zona_id, numero, capacidad, forma, pos_x, pos_y) values ($1, $2, $3, $4, $5, $6, $7) returning id",
        [ctx.restaurante.id, v.zona_id, numero, cap, v.forma, clamp(v.pos_x ?? 0), clamp(v.pos_y ?? 0)],
      );
      return f[0].id;
    });
    invalidarDatos();
    return { ok: true, datos: { id: nuevoId }, mensaje: id ? "Mesa actualizada." : "Mesa agregada." };
  } catch (e) {
    if (e instanceof ErrorCampo) return { ok: false, error: e.message };
    if ((e as { code?: string }).code === "23505") return { ok: false, error: "Ya hay una mesa activa con ese número." };
    return fallo(e);
  }
}

function clamp(n: number) {
  return Math.max(0, Math.min(39, Math.round(Number(n) || 0)));
}

export async function moverMesa(id: string, x: number, y: number): Promise<Resultado> {
  if (!UUID.test(id)) return { ok: false, error: "Mesa no válida." };
  try {
    await consultar(async (c, ctx) => {
      const f = await c.q("update mesas set pos_x = $1, pos_y = $2 where id = $3 and restaurante_id = $4 returning id", [clamp(x), clamp(y), id, ctx.restaurante.id]);
      if (!f.length) throw Object.assign(new Error("sin permiso"), { code: "42501" });
    });
    return { ok: true };
  } catch (e) {
    return fallo(e);
  }
}

// ---------- Usuarios ----------

const AVATAR = /^clay-(0[1-9]|1[0-2])$/;
const ROLES_VALIDOS: Rol[] = ["admin", "cajero", "mozo", "cocina", "soporte"];

export async function crearPersona(v: {
  nombre: string;
  rol: Rol;
  avatar: string;
  pin: string;
  correo?: string;
  clave?: string;
  sinCorreo?: boolean;
}): Promise<Resultado> {
  const { operador } = await requerirOperador();
  if (!puede(operador.rol, "configuracion")) return { ok: false, error: "Solo el admin o soporte de Luvio pueden agregar personas." };
  const nombre = String(v.nombre ?? "").trim();
  if (nombre.length < 2 || nombre.length > 60) return { ok: false, error: "Escribe el nombre como lo verán todos. Ej.: Ana Sandoval" };
  if (!ROLES_VALIDOS.includes(v.rol)) return { ok: false, error: "Elige un rol." };
  if (!AVATAR.test(v.avatar)) return { ok: false, error: "Elige una foto." };
  if (!/^\d{4}$/.test(v.pin ?? "")) return { ok: false, error: "El PIN debe tener exactamente 4 dígitos." };
  let correo = String(v.correo ?? "").trim().toLowerCase();
  let clave = String(v.clave ?? "");
  if (v.sinCorreo) {
    correo = `persona-${crypto.randomUUID().slice(0, 8)}@sin-correo.local`;
    clave = crypto.randomBytes(18).toString("base64url");
  } else {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) return { ok: false, error: "Escribe un correo válido o marca que no tiene correo." };
  }
  try {
    const motor = await obtenerMotor();
    let userId = await buscarUsuarioAuthPorEmail(motor, correo);
    if (!userId) {
      if (clave.length < 8) return { ok: false, error: "La contraseña debe tener al menos 8 caracteres." };
      userId = await crearUsuarioAuth(motor, correo, clave);
    }
    await consultar(async (c, ctx) => {
      const [ur] = await c.q<{ id: string }>(
        "insert into usuarios_restaurante (user_id, restaurante_id, rol, nombre_visible, avatar) values ($1, $2, $3, $4, $5) returning id",
        [userId, ctx.restaurante.id, v.rol, nombre, v.avatar],
      );
      await c.q("select establecer_pin($1, $2)", [ur.id, v.pin]);
    });
    invalidarDatos();
    return { ok: true, mensaje: `${nombre} ya puede entrar con su PIN.` };
  } catch (e) {
    if ((e as { code?: string }).code === "23505") return { ok: false, error: "Esa persona ya está en este restaurante." };
    return fallo(e);
  }
}

export async function editarPersona(id: string, v: { nombre: string; rol: Rol; avatar: string }): Promise<Resultado> {
  if (!UUID.test(id)) return { ok: false, error: "Persona no válida." };
  const nombre = String(v.nombre ?? "").trim();
  if (nombre.length < 2 || nombre.length > 60) return { ok: false, error: "Escribe el nombre como lo verán todos." };
  if (!ROLES_VALIDOS.includes(v.rol) || !AVATAR.test(v.avatar)) return { ok: false, error: "Revisa el rol y la foto." };
  try {
    await consultar(async (c, ctx) => {
      const f = await c.q("update usuarios_restaurante set nombre_visible = $1, rol = $2, avatar = $3 where id = $4 and restaurante_id = $5 returning id", [
        nombre,
        v.rol,
        v.avatar,
        id,
        ctx.restaurante.id,
      ]);
      if (!f.length) throw Object.assign(new Error("sin permiso"), { code: "42501" });
    });
    invalidarDatos();
    return { ok: true, mensaje: "Cambios guardados." };
  } catch (e) {
    return fallo(e);
  }
}

export async function cambiarPin(id: string, pin: string): Promise<Resultado> {
  if (!UUID.test(id)) return { ok: false, error: "Persona no válida." };
  try {
    await consultar((c) => c.q("select establecer_pin($1, $2)", [id, pin]));
    return { ok: true, mensaje: "PIN actualizado. También se quitó cualquier bloqueo." };
  } catch (e) {
    return fallo(e);
  }
}
