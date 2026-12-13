"use server";

import { invalidarDatos } from "@/lib/datos/cache";
import { consultar } from "@/lib/auth/contexto";
import { fallo, type Resultado } from "@/lib/errores";
import { reemplazarItems } from "@/lib/carta/items";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const UNIDADES = ["g", "kg", "oz", "ml", "l", "und"];

class ErrorDato extends Error {}

function texto(v: unknown, etiqueta: string, max = 120, requerido = true): string | null {
  const t = String(v ?? "").trim();
  if (!t) {
    if (requerido) throw new ErrorDato(`Completa "${etiqueta}".`);
    return null;
  }
  if (t.length > max) throw new ErrorDato(`"${etiqueta}" es demasiado largo (máximo ${max} letras).`);
  return t;
}

function numero(v: unknown, etiqueta: string, o: { min?: number; max?: number; mayorQueCero?: boolean; decimales?: number } = {}): number {
  const t = String(v ?? "").trim().replace(",", ".");
  const n = Number(t);
  if (t === "" || !Number.isFinite(n)) throw new ErrorDato(`"${etiqueta}" debe ser un número. Ej.: 12.50`);
  if (o.mayorQueCero && n <= 0) throw new ErrorDato(`"${etiqueta}" debe ser mayor que cero.`);
  if (o.min !== undefined && n < o.min) throw new ErrorDato(`"${etiqueta}" no puede ser menor que ${o.min}.`);
  if (o.max !== undefined && n > o.max) throw new ErrorDato(`"${etiqueta}" no puede ser mayor que ${o.max}.`);
  if (o.decimales !== undefined && Math.abs(n * 10 ** o.decimales - Math.round(n * 10 ** o.decimales)) > 1e-6)
    throw new ErrorDato(`"${etiqueta}" admite como máximo ${o.decimales} decimales.`);
  return n;
}

function unidad(v: unknown, etiqueta: string) {
  const u = String(v ?? "").trim().toLowerCase();
  if (!UNIDADES.includes(u)) throw new ErrorDato(`La unidad "${u || "vacía"}" en "${etiqueta}" no existe; usa ${UNIDADES.join(", ")}.`);
  return u;
}

function motivoObligatorio(m: unknown) {
  const t = String(m ?? "").trim();
  if (t.length < 3) throw new ErrorDato("Escribe el motivo del cambio. Ej.: \"Subió el precio del pollo\".");
  if (t.length > 200) throw new ErrorDato("El motivo es demasiado largo (máximo 200 letras).");
  return t;
}

function manejar(e: unknown): { ok: false; error: string } {
  if (e instanceof ErrorDato) return { ok: false, error: e.message };
  return fallo(e);
}

function refrescar() {
  invalidarDatos();
}

// ---------------- Insumos ----------------

export interface InsumoForm {
  nombre: string;
  categoria: string;
  unidad_compra: string;
  cantidad_compra: string;
  precio_compra: string;
  precio_incluye_igv: boolean;
  unidad_uso: string;
  factor_conversion: string;
  rendimiento_pct: string;
  stock_minimo: string;
  proveedor_id: string;
  perecible: boolean;
}

export async function guardarInsumo(id: string | null, v: InsumoForm, motivo?: string): Promise<Resultado<{ id: string }>> {
  try {
    if (id && !UUID.test(id)) throw new ErrorDato("Insumo no válido.");
    const datos = {
      nombre: texto(v.nombre, "Nombre"),
      categoria: texto(v.categoria, "Categoría", 60),
      unidad_compra: unidad(v.unidad_compra, "Unidad de compra"),
      cantidad_compra: numero(v.cantidad_compra, "Cantidad que compras", { mayorQueCero: true, max: 999999, decimales: 3 }),
      precio_compra: numero(v.precio_compra, "Precio de compra", { min: 0, max: 9999999, decimales: 2 }),
      precio_incluye_igv: !!v.precio_incluye_igv,
      unidad_uso: unidad(v.unidad_uso, "Unidad de uso"),
      factor_conversion: numero(v.factor_conversion, "Equivalencia", { mayorQueCero: true, max: 99999999 }),
      rendimiento_pct: numero(v.rendimiento_pct, "Rendimiento", { mayorQueCero: true, max: 100, decimales: 2 }),
      stock_minimo: numero(v.stock_minimo || "0", "Stock mínimo", { min: 0, max: 999999, decimales: 3 }),
      proveedor_id: v.proveedor_id && UUID.test(v.proveedor_id) ? v.proveedor_id : null,
      perecible: !!v.perecible,
    };
    const m = id ? motivoObligatorio(motivo) : (motivo?.trim() || "Insumo nuevo");
    const nuevo = await consultar(
      async (c, ctx) => {
        const cols = Object.keys(datos);
        const vals = Object.values(datos);
        if (id) {
          const f = await c.q<{ id: string }>(
            `update insumos set ${cols.map((k, i) => `${k} = $${i + 1}`).join(", ")} where id = $${cols.length + 1} and restaurante_id = $${cols.length + 2} returning id`,
            [...vals, id, ctx.restaurante.id],
          );
          if (!f.length) throw Object.assign(new Error("sin permiso"), { code: "42501" });
          return id;
        }
        const f = await c.q<{ id: string }>(
          `insert into insumos (restaurante_id, ${cols.join(", ")}) values ($1, ${cols.map((_, i) => `$${i + 2}`).join(", ")}) returning id`,
          [ctx.restaurante.id, ...vals],
        );
        return f[0].id;
      },
      { motivo: m },
    );
    refrescar();
    return { ok: true, datos: { id: nuevo }, mensaje: id ? "Insumo actualizado. Los costos de las recetas ya se recalcularon." : "Insumo agregado." };
  } catch (e) {
    return manejar(e);
  }
}

export async function cambiarActivoCarta(tabla: "insumos" | "subrecetas" | "productos" | "proveedores" | "categorias_carta", id: string, activo: boolean): Promise<Resultado> {
  if (!["insumos", "subrecetas", "productos", "proveedores", "categorias_carta"].includes(tabla) || !UUID.test(id)) return { ok: false, error: "No se puede cambiar." };
  try {
    await consultar(
      async (c, ctx) => {
        const f = await c.q(`update ${tabla} set activo = $1 where id = $2 and restaurante_id = $3 returning id`, [activo, id, ctx.restaurante.id]);
        if (!f.length) throw Object.assign(new Error("sin permiso"), { code: "42501" });
      },
      { motivo: activo ? "Reactivado" : "Desactivado" },
    );
    refrescar();
    return { ok: true, mensaje: activo ? "Reactivado." : "Desactivado. Ya no aparece en las listas, pero su historia se mantiene." };
  } catch (e) {
    return manejar(e);
  }
}

// ---------------- Recetas (sub-recetas y productos) ----------------

export interface ItemForm {
  tipo: "insumo" | "subreceta";
  id: string;
  cantidad: string;
  unidad: string;
}

function validarItems(items: ItemForm[]) {
  if (!Array.isArray(items) || items.length > 80) throw new ErrorDato("La receta tiene demasiados ingredientes (máximo 80).");
  return items.map((it, i) => {
    if (!UUID.test(it.id)) throw new ErrorDato(`Elige el ingrediente de la fila ${i + 1}.`);
    if (it.tipo !== "insumo" && it.tipo !== "subreceta") throw new ErrorDato(`Ingrediente no válido en la fila ${i + 1}.`);
    return { tipo: it.tipo, id: it.id, cantidad: numero(it.cantidad, `Cantidad de la fila ${i + 1}`, { mayorQueCero: true, max: 999999, decimales: 3 }), unidad: unidad(it.unidad, `fila ${i + 1}`) };
  });
}

export interface SubrecetaForm {
  nombre: string;
  rendimiento_cantidad: string;
  rendimiento_unidad: string;
  items: ItemForm[];
}

export async function guardarSubreceta(id: string | null, v: SubrecetaForm, motivo?: string): Promise<Resultado<{ id: string }>> {
  try {
    if (id && !UUID.test(id)) throw new ErrorDato("Sub-receta no válida.");
    const nombre = texto(v.nombre, "Nombre");
    const rc = numero(v.rendimiento_cantidad, "Rinde", { mayorQueCero: true, max: 999999, decimales: 3 });
    const ru = unidad(v.rendimiento_unidad, "Unidad que rinde");
    const items = validarItems(v.items);
    if (items.length === 0) throw new ErrorDato("Agrega al menos un ingrediente.");
    if (id && items.some((i) => i.tipo === "subreceta" && i.id === id)) throw new ErrorDato(`"${nombre}" no puede contenerse a sí misma.`);
    const m = id ? motivoObligatorio(motivo) : (motivo?.trim() || "Sub-receta nueva");
    const nuevo = await consultar(
      async (c, ctx) => {
        let sid = id;
        if (sid) {
          const f = await c.q("update subrecetas set nombre = $1, rendimiento_cantidad = $2, rendimiento_unidad = $3 where id = $4 and restaurante_id = $5 returning id", [
            nombre,
            rc,
            ru,
            sid,
            ctx.restaurante.id,
          ]);
          if (!f.length) throw Object.assign(new Error("sin permiso"), { code: "42501" });
        } else {
          const f = await c.q<{ id: string }>("insert into subrecetas (restaurante_id, nombre, rendimiento_cantidad, rendimiento_unidad) values ($1, $2, $3, $4) returning id", [
            ctx.restaurante.id,
            nombre,
            rc,
            ru,
          ]);
          sid = f[0].id;
        }
        await reemplazarItems(c, ctx.restaurante.id, "subreceta_items", sid!, items);
        return sid!;
      },
      { motivo: m },
    );
    refrescar();
    return { ok: true, datos: { id: nuevo }, mensaje: id ? "Sub-receta guardada. Los platos que la usan ya tienen su costo nuevo." : "Sub-receta creada." };
  } catch (e) {
    return manejar(e);
  }
}

export interface ProductoForm {
  nombre: string;
  categoria_id: string;
  tipo: "plato" | "bebida" | "combo" | "menu";
  descripcion: string;
  items: ItemForm[];
  combo: { producto_id: string; cantidad: string }[];
  grupos: string[];
}

export async function guardarProducto(id: string | null, v: ProductoForm, motivo?: string): Promise<Resultado<{ id: string }>> {
  try {
    if (id && !UUID.test(id)) throw new ErrorDato("Producto no válido.");
    const nombre = texto(v.nombre, "Nombre");
    if (!UUID.test(v.categoria_id)) throw new ErrorDato("Elige una categoría.");
    if (!["plato", "bebida", "combo", "menu"].includes(v.tipo)) throw new ErrorDato("Elige el tipo de producto.");
    const descripcion = texto(v.descripcion, "Descripción", 300, false);
    const items = validarItems(v.items ?? []);
    const combo = (v.combo ?? []).map((cc, i) => {
      if (!UUID.test(cc.producto_id)) throw new ErrorDato(`Elige el producto ${i + 1} del combo.`);
      if (cc.producto_id === id) throw new ErrorDato("Un combo no puede incluirse a sí mismo.");
      return { producto_id: cc.producto_id, cantidad: numero(cc.cantidad, `Cantidad del producto ${i + 1} del combo`, { mayorQueCero: true, max: 99, decimales: 3 }) };
    });
    if (v.tipo !== "combo" && combo.length) throw new ErrorDato("Solo los productos de tipo combo llevan otros productos.");
    const grupos = (v.grupos ?? []).filter((g) => UUID.test(g));
    const m = id ? motivoObligatorio(motivo) : (motivo?.trim() || "Producto nuevo");
    const nuevo = await consultar(
      async (c, ctx) => {
        let pid = id;
        if (pid) {
          const f = await c.q("update productos set nombre = $1, categoria_id = $2, tipo = $3, descripcion = $4 where id = $5 and restaurante_id = $6 returning id", [
            nombre,
            v.categoria_id,
            v.tipo,
            descripcion,
            pid,
            ctx.restaurante.id,
          ]);
          if (!f.length) throw Object.assign(new Error("sin permiso"), { code: "42501" });
        } else {
          const f = await c.q<{ id: string }>("insert into productos (restaurante_id, nombre, categoria_id, tipo, descripcion) values ($1, $2, $3, $4, $5) returning id", [
            ctx.restaurante.id,
            nombre,
            v.categoria_id,
            v.tipo,
            descripcion,
          ]);
          pid = f[0].id;
        }
        await reemplazarItems(c, ctx.restaurante.id, "producto_items", pid!, items);

        const actualesCombo = await c.q<{ id: string; producto_id: string; cantidad: string }>("select id, producto_id, cantidad from combo_componentes where combo_id = $1 and activo", [pid]);
        for (const cc of combo) {
          const a = actualesCombo.find((x) => x.producto_id === cc.producto_id);
          if (a) {
            if (Number(a.cantidad) !== cc.cantidad) await c.q("update combo_componentes set cantidad = $1 where id = $2", [cc.cantidad, a.id]);
          } else {
            await c.q("insert into combo_componentes (restaurante_id, combo_id, producto_id, cantidad) values ($1, $2, $3, $4)", [ctx.restaurante.id, pid, cc.producto_id, cc.cantidad]);
          }
        }
        for (const a of actualesCombo) if (!combo.some((cc) => cc.producto_id === a.producto_id)) await c.q("update combo_componentes set activo = false where id = $1", [a.id]);

        const actualesGrupos = await c.q<{ id: string; grupo_id: string; activo: boolean }>("select id, grupo_id, activo from producto_modificadores where producto_id = $1", [pid]);
        for (const g of grupos) {
          const a = actualesGrupos.find((x) => x.grupo_id === g);
          if (!a) await c.q("insert into producto_modificadores (restaurante_id, producto_id, grupo_id) values ($1, $2, $3)", [ctx.restaurante.id, pid, g]);
          else if (!a.activo) await c.q("update producto_modificadores set activo = true where id = $1", [a.id]);
        }
        for (const a of actualesGrupos) if (a.activo && !grupos.includes(a.grupo_id)) await c.q("update producto_modificadores set activo = false where id = $1", [a.id]);
        return pid!;
      },
      { motivo: m },
    );
    refrescar();
    return { ok: true, datos: { id: nuevo }, mensaje: id ? "Producto guardado. El costeo ya está al día." : "Producto creado. Ahora ponle sus precios." };
  } catch (e) {
    return manejar(e);
  }
}

export async function guardarPrecios(productoId: string, precios: { canal_id: string; precio: string }[], motivo: string): Promise<Resultado> {
  try {
    if (!UUID.test(productoId)) throw new ErrorDato("Producto no válido.");
    const m = motivoObligatorio(motivo);
    const lista = precios
      .filter((p) => String(p.precio ?? "").trim() !== "")
      .map((p) => {
        if (!UUID.test(p.canal_id)) throw new ErrorDato("Canal no válido.");
        return { canal_id: p.canal_id, precio: numero(p.precio, "Precio", { min: 0, max: 99999.99, decimales: 2 }) };
      });
    let cambios = 0;
    await consultar(
      async (c) => {
        for (const p of lista) {
          const [antes] = await c.q<{ precio: string | null }>("select precio_vigente($1, $2, (now() at time zone 'America/Lima')::date) as precio", [productoId, p.canal_id]);
          if (antes?.precio !== null && Number(antes?.precio) === p.precio) continue;
          await c.q("select cambiar_precio($1, $2, $3)", [productoId, p.canal_id, p.precio]);
          cambios++;
        }
      },
      { motivo: m },
    );
    refrescar();
    return { ok: true, mensaje: cambios === 0 ? "No había precios distintos que guardar." : `${cambios} ${cambios === 1 ? "precio actualizado" : "precios actualizados"}. Quedó en la bitácora.` };
  } catch (e) {
    return manejar(e);
  }
}

export async function guardarCategoria(id: string | null, nombre: string, orden: string): Promise<Resultado> {
  try {
    const n = texto(nombre, "Nombre de la categoría", 60);
    const o = numero(orden || "0", "Orden", { min: 0, max: 999 });
    await consultar(async (c, ctx) => {
      if (id) {
        if (!UUID.test(id)) throw new ErrorDato("Categoría no válida.");
        const f = await c.q("update categorias_carta set nombre = $1, orden = $2 where id = $3 and restaurante_id = $4 returning id", [n, o, id, ctx.restaurante.id]);
        if (!f.length) throw Object.assign(new Error("sin permiso"), { code: "42501" });
      } else {
        await c.q("insert into categorias_carta (restaurante_id, nombre, orden) values ($1, $2, $3)", [ctx.restaurante.id, n, o]);
      }
    });
    refrescar();
    return { ok: true, mensaje: id ? "Categoría guardada." : "Categoría creada." };
  } catch (e) {
    return manejar(e);
  }
}

export async function cambiarAgotado(productoId: string, agotado: boolean): Promise<Resultado> {
  try {
    if (!UUID.test(productoId)) throw new ErrorDato("Producto no válido.");
    await consultar((c) => c.q("select marcar_agotado($1, $2)", [productoId, agotado]));
    refrescar();
    return { ok: true, mensaje: agotado ? "Marcado como agotado." : "Disponible otra vez." };
  } catch (e) {
    return manejar(e);
  }
}

// ---------------- Datos de ejemplo ----------------

/** Borra la carta, la despensa y los gastos de ejemplo de este local (no toca personas, canales ni bitácora). */
export async function borrarDatosEjemplo(): Promise<Resultado> {
  try {
    const [r] = await consultar(async (c, ctx) => {
      await c.q("select borrar_eventos_ejemplo($1)", [ctx.restaurante.id]);
      await c.q("select borrar_simulacion($1)", [ctx.restaurante.id]);
      return c.q<{ res: { platos: number; insumos: number } }>("select borrar_datos_ejemplo($1) as res", [ctx.restaurante.id]);
    });
    refrescar();
    return { ok: true, mensaje: `Listo: se borraron ${r.res.platos} platos y ${r.res.insumos} insumos de ejemplo.` };
  } catch (e) {
    return manejar(e);
  }
}
// ---------------- Empaques por canal ----------------

/**
 * Deja exactamente estos empaques para el plato en cada canal indicado.
 * Solo cambia lo que cambió (así la bitácora muestra lo justo).
 */
export async function guardarEmpaques(productoId: string, canalIds: string[], items: { insumo_id: string; cantidad: string }[]): Promise<Resultado> {
  try {
    if (!UUID.test(productoId)) throw new ErrorDato("Plato no válido.");
    if (!canalIds.length || canalIds.some((c) => !UUID.test(c))) throw new ErrorDato("Canal no válido.");
    const lista = new Map<string, number>();
    for (const it of items) {
      if (!UUID.test(it.insumo_id)) throw new ErrorDato("Elige un empaque de la lista.");
      if (lista.has(it.insumo_id)) throw new ErrorDato("Ese empaque ya está en la lista; cambia su cantidad.");
      lista.set(it.insumo_id, numero(it.cantidad, "Cantidad", { mayorQueCero: true, max: 1000, decimales: 3 }));
    }
    await consultar(async (c, x) => {
      for (const canal of canalIds) {
        const actuales = await c.q<{ id: string; insumo_id: string; cantidad: string }>(
          "select id, insumo_id, cantidad from producto_empaques where producto_id = $1 and canal_id = $2 and activo",
          [productoId, canal],
        );
        for (const a of actuales) {
          const nueva = lista.get(a.insumo_id);
          if (nueva === undefined) await c.q("update producto_empaques set activo = false where id = $1", [a.id]);
          else if (Number(a.cantidad) !== nueva) await c.q("update producto_empaques set cantidad = $2 where id = $1", [a.id, nueva]);
        }
        for (const [insumo, cantidad] of lista) {
          if (actuales.some((a) => a.insumo_id === insumo)) continue;
          await c.q("insert into producto_empaques (restaurante_id, producto_id, canal_id, insumo_id, cantidad) values ($1, $2, $3, $4, $5)", [
            x.restaurante.id,
            productoId,
            canal,
            insumo,
            cantidad,
          ]);
        }
      }
    });
    refrescar();
    return { ok: true, mensaje: "Empaques guardados. El costo del plato en ese canal ya se actualizó." };
  } catch (e) {
    return manejar(e);
  }
}
// ---------------- Compras ----------------

export interface ResultadoCompra {
  insumo: string;
  stock: number;
  unidad_uso: string;
  costo_antes: number;
  costo_despues: number;
  subio: boolean;
  bajo: boolean;
  platos: string[];
}

/** Registra una compra: suma al stock y, si el precio cambió, actualiza el costo del insumo. */
export async function registrarCompra(datos: {
  insumoId: string;
  proveedorId: string | null;
  cantidad: string;
  precio: string;
  conFactura: boolean;
  pagaEl?: string | null;
}): Promise<Resultado<ResultadoCompra>> {
  try {
    if (!UUID.test(String(datos.insumoId ?? ""))) throw new ErrorDato("Elige el insumo que compraste.");
    if (datos.proveedorId && !UUID.test(String(datos.proveedorId))) throw new ErrorDato("Ese proveedor no es válido.");
    const cantidad = numero(datos.cantidad, "Cantidad comprada", { mayorQueCero: true, max: 999999, decimales: 3 });
    const precio = numero(datos.precio, "Precio pagado", { mayorQueCero: true, max: 9999999, decimales: 2 });
    const pagaEl = datos.pagaEl ? String(datos.pagaEl) : null;
    if (pagaEl && !/^\d{4}-\d{2}-\d{2}$/.test(pagaEl)) throw new ErrorDato("La fecha de pago no es válida.");
    const [r] = await consultar((c, ctx) =>
      c.q<{ res: { insumo: string; stock: string; unidad_uso: string; costo_antes: string; costo_despues: string; subio: boolean; bajo: boolean; platos: string[] } }>(
        "select registrar_compra($1, $2, $3, $4, $5, $6, $7::date) as res",
        [ctx.restaurante.id, datos.insumoId, datos.proveedorId || null, cantidad, precio, Boolean(datos.conFactura), pagaEl],
      ),
    );
    refrescar();
    const x = r.res;
    return {
      ok: true,
      datos: { ...x, stock: Number(x.stock), costo_antes: Number(x.costo_antes), costo_despues: Number(x.costo_despues), platos: x.platos ?? [] },
      mensaje: `Compra registrada: ${x.insumo}.`,
    };
  } catch (e) {
    return manejar(e);
  }
}

/** Marca como pagada una compra al crédito (y quita su recordatorio del calendario). */
export async function marcarCompraPagada(compraId: string): Promise<Resultado> {
  try {
    if (!UUID.test(String(compraId ?? ""))) throw new ErrorDato("Esa compra no es válida.");
    await consultar((c, ctx) => c.q("select marcar_compra_pagada($1, $2)", [ctx.restaurante.id, compraId]));
    refrescar();
    return { ok: true, mensaje: "Pago registrado." };
  } catch (e) {
    return manejar(e);
  }
}