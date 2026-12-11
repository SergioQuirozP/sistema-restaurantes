"use server";

import { invalidarDatos } from "@/lib/datos/cache";
import { consultar } from "@/lib/auth/contexto";
import { fallo, type Resultado } from "@/lib/errores";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
class ErrorDato extends Error {}

function id(v: unknown, que = "dato"): string {
  const t = String(v ?? "");
  if (!UUID.test(t)) throw new ErrorDato(`El ${que} no es válido.`);
  return t;
}
function idOpcional(v: unknown): string | null {
  return v ? id(v) : null;
}
function manejar(e: unknown): { ok: false; error: string } {
  if (e instanceof ErrorDato) return { ok: false, error: e.message };
  return fallo(e);
}
function dinero(v: unknown, etiqueta: string, min = 0): number {
  const n = Number(String(v ?? "").trim().replace(",", "."));
  if (!Number.isFinite(n) || n < min || n > 999999) throw new ErrorDato(`"${etiqueta}" debe ser un monto válido. Ej.: 25.50`);
  return Math.round(n * 100) / 100;
}

export interface LineaBorrador {
  producto_id: string;
  cantidad: number;
  modificadores: string[];
  nota?: string | null;
}
export interface PagoForm {
  medio: string;
  monto: number;
  recibido?: number | null;
  codigo?: string | null;
}

function lineas(items: LineaBorrador[]): LineaBorrador[] {
  if (!Array.isArray(items) || items.length > 80) throw new ErrorDato("El pedido tiene demasiados platos.");
  return items.map((i) => ({
    producto_id: id(i.producto_id, "plato"),
    cantidad: Math.max(1, Math.min(999, Math.trunc(Number(i.cantidad) || 1))),
    modificadores: (i.modificadores ?? []).slice(0, 20).map((m) => id(m, "extra")),
    nota: i.nota ? String(i.nota).trim().slice(0, 120) : null,
  }));
}

/**
 * Guarda lo nuevo del pedido (crea el pedido si hace falta) y, si se pide, lo manda a cocina.
 * Todo va en una sola transacción: o se guarda todo o nada.
 */
export async function guardarPedido(datos: {
  pedidoId?: string | null;
  canalId: string;
  mesaId?: string | null;
  nota?: string | null;
  items: LineaBorrador[];
  enviar: boolean;
}): Promise<Resultado<{ id: string; numero: number }>> {
  try {
    const items = lineas(datos.items);
    const r = await consultar(async (c, ctx) => {
      let pedido = datos.pedidoId ? { id: id(datos.pedidoId, "pedido"), numero: 0 } : null;
      if (!pedido) {
        if (!items.length) throw new ErrorDato("Agrega al menos un plato.");
        const [{ crear_pedido: p }] = await c.q<{ crear_pedido: { id: string; numero: number } }>("select crear_pedido($1, $2, $3, $4)", [
          ctx.restaurante.id,
          id(datos.canalId, "canal"),
          idOpcional(datos.mesaId),
          datos.nota ?? null,
        ]);
        pedido = p;
      }
      for (const i of items) {
        await c.q("select agregar_item($1, $2, $3, $4::uuid[], $5)", [pedido.id, i.producto_id, i.cantidad, i.modificadores, i.nota]);
      }
      if (datos.enviar) await c.q("select enviar_cocina($1)", [pedido.id]);
      const [p] = await c.q<{ id: string; numero: number }>("select id, numero from pedidos where id = $1", [pedido.id]);
      return p;
    });
    invalidarDatos();
    return { ok: true, datos: r, mensaje: datos.enviar ? `Pedido ${r.numero} enviado a cocina.` : `Pedido ${r.numero} guardado.` };
  } catch (e) {
    return manejar(e);
  }
}

/** Guarda lo pendiente y cobra en el mismo paso. Devuelve el vuelto. */
export async function cobrarPedido(datos: {
  pedidoId?: string | null;
  canalId: string;
  mesaId?: string | null;
  items: LineaBorrador[];
  pagos: PagoForm[];
}): Promise<Resultado<{ id: string; numero: number; total: number; vuelto: number }>> {
  try {
    const items = lineas(datos.items);
    if (!Array.isArray(datos.pagos) || !datos.pagos.length || datos.pagos.length > 6) throw new ErrorDato("Indica cómo paga el cliente.");
    const pagos = datos.pagos.map((p) => ({
      medio: String(p.medio ?? "").slice(0, 30),
      monto: dinero(p.monto, "Monto", 0.01),
      recibido: p.recibido == null || String(p.recibido) === "" ? null : dinero(p.recibido, "Recibido"),
      codigo: p.codigo ? String(p.codigo).trim().slice(0, 40) : null,
    }));
    const r = await consultar(async (c, ctx) => {
      let pid = datos.pedidoId ? id(datos.pedidoId, "pedido") : null;
      if (!pid) {
        if (!items.length) throw new ErrorDato("Agrega al menos un plato.");
        const [{ crear_pedido: p }] = await c.q<{ crear_pedido: { id: string } }>("select crear_pedido($1, $2, $3)", [
          ctx.restaurante.id,
          id(datos.canalId, "canal"),
          idOpcional(datos.mesaId),
        ]);
        pid = p.id;
      }
      for (const i of items) {
        await c.q("select agregar_item($1, $2, $3, $4::uuid[], $5)", [pid, i.producto_id, i.cantidad, i.modificadores, i.nota]);
      }
      const [{ cobrar_pedido: res }] = await c.q<{ cobrar_pedido: { numero: number; total: string; vuelto: string } }>("select cobrar_pedido($1, $2::jsonb)", [
        pid,
        JSON.stringify(pagos),
      ]);
      return { id: pid, numero: res.numero, total: Number(res.total), vuelto: Number(res.vuelto) };
    });
    invalidarDatos();
    return { ok: true, datos: r, mensaje: `Pedido ${r.numero} cobrado.` };
  } catch (e) {
    return manejar(e);
  }
}

export async function cambiarCantidad(itemId: string, cantidad: number): Promise<Resultado> {
  try {
    await consultar((c) => c.q("select cambiar_cantidad_item($1, $2)", [id(itemId, "plato"), Math.trunc(Number(cantidad))]));
    invalidarDatos();
    return { ok: true };
  } catch (e) {
    return manejar(e);
  }
}

export async function anularItem(itemId: string, motivo: string, pin?: string): Promise<Resultado> {
  try {
    await consultar((c) => c.q("select anular_item($1, $2, $3)", [id(itemId, "plato"), String(motivo ?? "").slice(0, 200), pin || null]));
    invalidarDatos();
    return { ok: true, mensaje: "Plato anulado. Quedó en la bitácora con su motivo." };
  } catch (e) {
    return manejar(e);
  }
}

export async function anularPedido(pedidoId: string, motivo: string, pin?: string): Promise<Resultado> {
  try {
    await consultar((c) => c.q("select anular_pedido($1, $2, $3)", [id(pedidoId, "pedido"), String(motivo ?? "").slice(0, 200), pin || null]));
    invalidarDatos();
    return { ok: true, mensaje: "Pedido anulado. Quedó en la bitácora con su motivo." };
  } catch (e) {
    return manejar(e);
  }
}

export async function cambiarEstadoComanda(comandaId: string, estado: "pendiente" | "preparacion" | "listo"): Promise<Resultado> {
  try {
    if (!["pendiente", "preparacion", "listo"].includes(estado)) throw new ErrorDato("Estado no válido.");
    await consultar((c) => c.q("select cambiar_estado_comanda($1, $2)", [id(comandaId, "comanda"), estado]));
    return { ok: true };
  } catch (e) {
    return manejar(e);
  }
}

export async function abrirCaja(monto: string): Promise<Resultado> {
  try {
    const m = dinero(monto, "Monto inicial");
    await consultar((c, ctx) => c.q("select abrir_turno($1, $2)", [ctx.restaurante.id, m]));
    invalidarDatos();
    return { ok: true, mensaje: "Caja abierta. Ya puedes cobrar." };
  } catch (e) {
    return manejar(e);
  }
}

export async function moverCaja(tipo: "ingreso" | "egreso", monto: string, motivo: string): Promise<Resultado> {
  try {
    if (tipo !== "ingreso" && tipo !== "egreso") throw new ErrorDato("Elige si entra o sale dinero.");
    const m = dinero(monto, "Monto", 0.01);
    await consultar((c, ctx) => c.q("select movimiento_caja($1, $2, $3, $4)", [ctx.restaurante.id, tipo, m, String(motivo ?? "").slice(0, 200)]));
    invalidarDatos();
    return { ok: true, mensaje: tipo === "ingreso" ? "Ingreso registrado." : "Salida registrada." };
  } catch (e) {
    return manejar(e);
  }
}

export async function cerrarCaja(contado: Record<string, string>, notas: string): Promise<Resultado<{ turno: string }>> {
  try {
    const limpio: Record<string, number> = {};
    for (const [k, v] of Object.entries(contado ?? {})) {
      if (!/^[a-z_]{2,30}$/.test(k)) continue;
      if (String(v ?? "").trim() === "") continue;
      limpio[k] = dinero(v, `Contado en ${k}`);
    }
    const turno = await consultar(async (c, ctx) => {
      const [{ cerrar_turno: r }] = await c.q<{ cerrar_turno: { turno_id: string } }>("select cerrar_turno($1, $2::jsonb, $3)", [
        ctx.restaurante.id,
        JSON.stringify(limpio),
        String(notas ?? "").slice(0, 300),
      ]);
      return r.turno_id;
    });
    invalidarDatos();
    return { ok: true, datos: { turno }, mensaje: "Caja cerrada." };
  } catch (e) {
    return manejar(e);
  }
}
