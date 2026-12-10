import "server-only";
import type { Consultor } from "@/lib/db/motor";
import { reemplazarItems, type ItemReceta } from "@/lib/carta/items";
import { normalizar } from "./esquema";
import type { Plan } from "./validar";

export interface Resumen {
  creados: number;
  actualizados: number;
  iguales: number;
}
export type ResumenImportacion = Record<string, Resumen>;

type Valor = [unknown, string]; // valor y tipo SQL

const nuevoResumen = (): Resumen => ({ creados: 0, actualizados: 0, iguales: 0 });

/**
 * Crea o actualiza una fila buscando por nombre normalizado. Solo escribe si algo cambió,
 * así reimportar el mismo archivo no ensucia la bitácora.
 */
async function upsert(
  c: Consultor,
  tabla: string,
  rid: string,
  filtro: { sql: string; params: unknown[] },
  cols: Record<string, Valor>,
  r: Resumen,
): Promise<string> {
  const [existente] = await c.q<{ id: string }>(`select id from ${tabla} where restaurante_id = $1 and ${filtro.sql} order by activo desc limit 1`, [rid, ...filtro.params]);
  const nombres = Object.keys(cols);
  const valores = Object.values(cols).map((v) => v[0]);
  if (!existente) {
    const [f] = await c.q<{ id: string }>(
      `insert into ${tabla} (restaurante_id, ${nombres.join(", ")}) values ($1, ${nombres.map((n, i) => `$${i + 2}::${cols[n][1]}`).join(", ")}) returning id`,
      [rid, ...valores],
    );
    r.creados++;
    return f.id;
  }
  const lista = nombres.map((n, i) => `$${i + 2}::${cols[n][1]}`).join(", ");
  const cambio = await c.q(
    `update ${tabla} set (${nombres.join(", ")}, activo) = (${lista}, true)
      where id = $1 and (${nombres.join(", ")}, activo) is distinct from (${lista}, true) returning id`,
    [existente.id, ...valores],
  );
  if (cambio.length) r.actualizados++;
  else r.iguales++;
  return existente.id;
}

const porNombre = (nombre: string) => ({ sql: "nombre_normalizado = normalizar($2)", params: [nombre] });

export async function aplicarPlan(c: Consultor, rid: string, plan: Plan): Promise<ResumenImportacion> {
  const res: ResumenImportacion = {};
  const r = (k: string) => (res[k] ??= nuevoResumen());

  // Proveedores (solo se crean si faltan)
  const proveedores = new Map<string, string>();
  for (const p of await c.q<{ id: string; nombre_normalizado: string }>("select id, nombre_normalizado from proveedores where restaurante_id = $1", [rid]))
    proveedores.set(p.nombre_normalizado, p.id);
  for (const i of plan.insumos) {
    if (!i.proveedor || proveedores.has(normalizar(i.proveedor))) continue;
    const [f] = await c.q<{ id: string }>("insert into proveedores (restaurante_id, nombre) values ($1, $2) returning id", [rid, i.proveedor]);
    proveedores.set(normalizar(i.proveedor), f.id);
    r("Proveedores").creados++;
  }

  // Insumos
  const insumos = new Map<string, string>();
  for (const i of plan.insumos) {
    const id = await upsert(
      c,
      "insumos",
      rid,
      porNombre(i.nombre),
      {
        nombre: [i.nombre, "text"],
        categoria: [i.categoria, "text"],
        unidad_compra: [i.unidad_compra, "text"],
        cantidad_compra: [i.cantidad_compra, "numeric"],
        precio_compra: [i.precio_compra, "numeric"],
        precio_incluye_igv: [i.precio_incluye_igv, "boolean"],
        unidad_uso: [i.unidad_uso, "text"],
        factor_conversion: [i.factor_conversion, "numeric"],
        rendimiento_pct: [i.rendimiento_pct, "numeric"],
        proveedor_id: [i.proveedor ? proveedores.get(normalizar(i.proveedor)) : null, "uuid"],
        stock_minimo: [i.stock_minimo, "numeric"],
        perecible: [i.perecible, "boolean"],
      },
      r("Insumos"),
    );
    insumos.set(normalizar(i.nombre), id);
  }
  for (const i of await c.q<{ id: string; nombre_normalizado: string }>("select id, nombre_normalizado from insumos where restaurante_id = $1 and activo", [rid]))
    if (!insumos.has(i.nombre_normalizado)) insumos.set(i.nombre_normalizado, i.id);

  // Sub-recetas: primero cabeceras, luego ingredientes (pueden usarse entre ellas)
  const subrecetas = new Map<string, string>();
  for (const s of await c.q<{ id: string; nombre_normalizado: string }>("select id, nombre_normalizado from subrecetas where restaurante_id = $1 and activo", [rid]))
    subrecetas.set(s.nombre_normalizado, s.id);
  for (const s of plan.subrecetas) {
    const id = await upsert(
      c,
      "subrecetas",
      rid,
      porNombre(s.nombre),
      { nombre: [s.nombre, "text"], rendimiento_cantidad: [s.rinde, "numeric"], rendimiento_unidad: [s.unidad, "text"] },
      r("Sub-recetas"),
    );
    subrecetas.set(normalizar(s.nombre), id);
  }
  const aItems = (items: Plan["subrecetas"][number]["items"]): ItemReceta[] =>
    items
      .filter((it) => it.tipo !== "producto")
      .map((it) => ({
        tipo: it.tipo as "insumo" | "subreceta",
        id: (it.tipo === "insumo" ? insumos : subrecetas).get(normalizar(it.componente))!,
        cantidad: it.cantidad,
        unidad: it.unidad,
      }));
  for (const s of plan.subrecetas) {
    const cambios = await reemplazarItems(c, rid, "subreceta_items", subrecetas.get(normalizar(s.nombre))!, aItems(s.items));
    if (cambios) r("Ingredientes de sub-recetas").actualizados += cambios;
  }

  // Categorías y productos
  const categorias = new Map<string, string>();
  for (const x of await c.q<{ id: string; nombre_normalizado: string }>("select id, nombre_normalizado from categorias_carta where restaurante_id = $1", [rid]))
    categorias.set(x.nombre_normalizado, x.id);
  const productos = new Map<string, string>();
  for (const p of await c.q<{ id: string; nombre_normalizado: string }>("select id, nombre_normalizado from productos where restaurante_id = $1 and activo", [rid]))
    productos.set(p.nombre_normalizado, p.id);
  for (const p of plan.productos) {
    let cid = categorias.get(normalizar(p.categoria));
    if (!cid) {
      const [f] = await c.q<{ id: string }>("insert into categorias_carta (restaurante_id, nombre, orden) values ($1, $2, $3) returning id", [rid, p.categoria, categorias.size + 1]);
      cid = f.id;
      categorias.set(normalizar(p.categoria), cid);
      r("Categorías").creados++;
    }
    const id = await upsert(
      c,
      "productos",
      rid,
      porNombre(p.nombre),
      {
        nombre: [p.nombre, "text"],
        categoria_id: [cid, "uuid"],
        tipo: [p.tipo, "text"],
        estacion_id: [p.estacion_id, "uuid"],
        descripcion: [p.descripcion, "text"],
      },
      r("Productos"),
    );
    productos.set(normalizar(p.nombre), id);
  }

  // Recetas de productos y componentes de combos
  for (const rec of plan.recetas) {
    const pid = productos.get(normalizar(rec.producto))!;
    const cambios = await reemplazarItems(c, rid, "producto_items", pid, aItems(rec.items));
    const combo = rec.items.filter((it) => it.tipo === "producto");
    const actuales = await c.q<{ id: string; producto_id: string; cantidad: string }>("select id, producto_id, cantidad from combo_componentes where combo_id = $1 and activo", [pid]);
    let cc = 0;
    for (const it of combo) {
      const hijo = productos.get(normalizar(it.componente))!;
      const a = actuales.find((x) => x.producto_id === hijo);
      if (!a) {
        await c.q("insert into combo_componentes (restaurante_id, combo_id, producto_id, cantidad) values ($1, $2, $3, $4)", [rid, pid, hijo, it.cantidad]);
        cc++;
      } else if (Number(a.cantidad) !== it.cantidad) {
        await c.q("update combo_componentes set cantidad = $1 where id = $2", [it.cantidad, a.id]);
        cc++;
      }
    }
    for (const a of actuales)
      if (!combo.some((it) => productos.get(normalizar(it.componente)) === a.producto_id)) {
        await c.q("update combo_componentes set activo = false where id = $1", [a.id]);
        cc++;
      }
    if (cambios + cc) r("Recetas").actualizados++;
    else r("Recetas").iguales++;
  }

  // Precios
  for (const p of plan.precios) {
    const pid = productos.get(normalizar(p.producto))!;
    const [antes] = await c.q<{ precio: string | null }>("select precio_vigente($1, $2, (now() at time zone 'America/Lima')::date) as precio", [pid, p.canal_id]);
    if (antes?.precio !== null && antes?.precio !== undefined && Number(antes.precio) === p.precio) {
      r("Precios").iguales++;
      continue;
    }
    await c.q("select cambiar_precio($1, $2, $3)", [pid, p.canal_id, p.precio]);
    if (antes?.precio === null || antes?.precio === undefined) r("Precios").creados++;
    else r("Precios").actualizados++;
  }

  // Modificadores
  for (const g of plan.modificadores) {
    const gid = await upsert(c, "grupos_modificadores", rid, porNombre(g.nombre), { nombre: [g.nombre, "text"], minimo: [g.minimo, "integer"], maximo: [g.maximo, "integer"] }, r("Grupos de extras"));
    for (const o of g.opciones)
      await upsert(
        c,
        "modificadores",
        rid,
        { sql: "grupo_id = $2 and nombre_normalizado = normalizar($3)", params: [gid, o.nombre] },
        { grupo_id: [gid, "uuid"], nombre: [o.nombre, "text"], precio_extra: [o.precio_extra, "numeric"] },
        r("Opciones de extras"),
      );
    for (const p of g.productos) {
      const pid = productos.get(normalizar(p))!;
      const [a] = await c.q<{ id: string; activo: boolean }>("select id, activo from producto_modificadores where producto_id = $1 and grupo_id = $2", [pid, gid]);
      if (!a) await c.q("insert into producto_modificadores (restaurante_id, producto_id, grupo_id) values ($1, $2, $3)", [rid, pid, gid]);
      else if (!a.activo) await c.q("update producto_modificadores set activo = true where id = $1", [a.id]);
    }
  }

  // Zonas y mesas
  const zonas = new Map<string, string>();
  for (const z of await c.q<{ id: string; nombre_normalizado: string }>("select id, nombre_normalizado from zonas where restaurante_id = $1 and activo", [rid]))
    zonas.set(z.nombre_normalizado, z.id);
  let nuevas = 0;
  for (const m of plan.mesas) {
    let zid = zonas.get(normalizar(m.zona));
    if (!zid) {
      const [f] = await c.q<{ id: string }>("insert into zonas (restaurante_id, nombre, orden) values ($1, $2, $3) returning id", [rid, m.zona, zonas.size + 1]);
      zid = f.id;
      zonas.set(normalizar(m.zona), zid);
      r("Zonas").creados++;
    }
    const [a] = await c.q<{ id: string }>("select id from mesas where restaurante_id = $1 and lower(numero) = lower($2) and activo", [rid, m.numero]);
    if (!a) {
      const pos = nuevas++ * 3;
      await c.q("insert into mesas (restaurante_id, zona_id, numero, capacidad, forma, pos_x, pos_y) values ($1, $2, $3, $4, $5, $6, $7)", [
        rid,
        zid,
        m.numero,
        m.capacidad,
        m.forma,
        pos % 18,
        Math.min(39, Math.floor(pos / 18) * 3),
      ]);
      r("Mesas").creados++;
    } else {
      const f = await c.q(
        "update mesas set zona_id = $2, capacidad = $3, forma = $4 where id = $1 and (zona_id, capacidad, forma) is distinct from ($2::uuid, $3::integer, $4::text) returning id",
        [a.id, zid, m.capacidad, m.forma],
      );
      if (f.length) r("Mesas").actualizados++;
      else r("Mesas").iguales++;
    }
  }

  // Gastos fijos (clave: categoría + descripción)
  for (const g of plan.gastos)
    await upsert(
      c,
      "gastos_fijos",
      rid,
      { sql: "categoria = $2 and normalizar(coalesce(descripcion, categoria)) = normalizar($3)", params: [g.categoria, g.descripcion] },
      { categoria: [g.categoria, "text"], descripcion: [g.descripcion, "text"], monto_mensual: [g.monto, "numeric"] },
      r("Gastos fijos"),
    );

  return res;
}
