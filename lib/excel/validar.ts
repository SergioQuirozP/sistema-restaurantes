import { CATEGORIAS_GASTO, FORMAS_MESA, TIPOS_PRODUCTO, UNIDADES, normalizar } from "./esquema";
import type { ErrorImportacion, Fila, Libro } from "./leer";

export interface Catalogo {
  insumos: { nombre: string; unidad_uso: string }[];
  subrecetas: { nombre: string; unidad: string }[];
  productos: { nombre: string; tipo: string }[];
  canales: { id: string; nombre: string; codigo: string }[];
  estaciones: { id: string; nombre: string }[];
  unidades: { codigo: string; unidad_base: string; factor_base: string | number }[];
}

export interface InsumoPlan {
  fila: number;
  nombre: string;
  categoria: string;
  unidad_compra: string;
  cantidad_compra: number;
  precio_compra: number;
  precio_incluye_igv: boolean;
  unidad_uso: string;
  factor_conversion: number;
  rendimiento_pct: number;
  proveedor: string | null;
  stock_minimo: number;
  perecible: boolean;
}
export interface ItemPlan {
  fila: number;
  componente: string;
  tipo: "insumo" | "subreceta" | "producto";
  cantidad: number;
  unidad: string;
}
export interface SubrecetaPlan {
  nombre: string;
  rinde: number;
  unidad: string;
  items: ItemPlan[];
}
export interface ProductoPlan {
  fila: number;
  nombre: string;
  categoria: string;
  tipo: string;
  estacion_id: string | null;
  descripcion: string | null;
}
export interface ModificadorPlan {
  nombre: string;
  minimo: number;
  maximo: number;
  opciones: { fila: number; nombre: string; precio_extra: number }[];
  productos: string[];
}
export interface Plan {
  insumos: InsumoPlan[];
  subrecetas: SubrecetaPlan[];
  productos: ProductoPlan[];
  recetas: { producto: string; items: ItemPlan[] }[];
  precios: { fila: number; producto: string; canal_id: string; canal: string; precio: number }[];
  modificadores: ModificadorPlan[];
  mesas: { fila: number; zona: string; numero: string; capacidad: number; forma: string }[];
  gastos: { fila: number; categoria: string; descripcion: string; monto: number }[];
  hojas: string[];
}

const ALIAS_UNIDAD: Record<string, string> = {
  gr: "g", grs: "g", gramo: "g", gramos: "g", kgs: "kg", kilo: "kg", kilos: "kg", kilogramo: "kg", kilogramos: "kg",
  lt: "l", lts: "l", litro: "l", litros: "l", ltr: "l", mls: "ml", mililitro: "ml", mililitros: "ml", cc: "ml",
  u: "und", un: "und", unid: "und", unidad: "und", unidades: "und", uds: "und", ud: "und", onza: "oz", onzas: "oz",
};

/** Convierte "1,250.50", "45,5", "S/ 18.90" o "80 %" en número; null si no se puede. */
export function leerNumero(t: string): number | null {
  let s = (t ?? "").replace(/s\/|%|\s/gi, "");
  if (!s) return null;
  if (s.includes(",") && s.includes(".")) s = s.replace(/,/g, "");
  else if (/^-?\d{1,3}(,\d{3})+$/.test(s)) s = s.replace(/,/g, "");
  else s = s.replace(",", ".");
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  return Number(s);
}

function decimales(n: number) {
  const p = String(n).split(".")[1];
  return p ? p.length : 0;
}

export function validarLibro(libro: Libro, cat: Catalogo): { plan: Plan; errores: ErrorImportacion[] } {
  const errores: ErrorImportacion[] = [];
  const err = (hoja: string, fila: number, mensaje: string) => errores.push({ hoja, fila, mensaje });
  const unidadBase = new Map(cat.unidades.map((u) => [u.codigo, u.unidad_base]));

  // --- ayudantes de campo ---
  const req = (hoja: string, f: Fila, clave: string, titulo: string): string | null => {
    const t = f.v[clave]?.trim() ?? "";
    if (!t) {
      err(hoja, f.fila, `falta "${titulo}".`);
      return null;
    }
    return t;
  };
  const largo = (hoja: string, f: Fila, t: string | null, titulo: string, max: number) => {
    if (t && t.length > max) {
      err(hoja, f.fila, `"${titulo}" es demasiado largo (máximo ${max} letras).`);
      return null;
    }
    return t;
  };
  const num = (hoja: string, f: Fila, clave: string, titulo: string, o: { def?: number; min?: number; max?: number; mayorQueCero?: boolean; dec?: number }): number | null => {
    const t = f.v[clave]?.trim() ?? "";
    if (!t) {
      if (o.def !== undefined) return o.def;
      err(hoja, f.fila, `falta "${titulo}".`);
      return null;
    }
    const n = leerNumero(t);
    if (n === null) {
      err(hoja, f.fila, `"${titulo}" debe ser un número; dice "${t}".`);
      return null;
    }
    if (o.mayorQueCero && n <= 0) return err(hoja, f.fila, `"${titulo}" debe ser mayor que cero.`), null;
    if (o.min !== undefined && n < o.min) return err(hoja, f.fila, `"${titulo}" no puede ser menor que ${o.min}.`), null;
    if (o.max !== undefined && n > o.max) return err(hoja, f.fila, `"${titulo}" no puede ser mayor que ${o.max.toLocaleString("en-US")}.`), null;
    if (o.dec !== undefined && decimales(n) > o.dec) return err(hoja, f.fila, `"${titulo}" admite como máximo ${o.dec} decimales; dice ${t}.`), null;
    return n;
  };
  const uni = (hoja: string, f: Fila, clave: string, def?: string): string | null => {
    const crudo = (f.v[clave] ?? "").trim();
    if (!crudo) {
      if (def) return def;
      err(hoja, f.fila, `falta la unidad.`);
      return null;
    }
    const t = crudo.toLowerCase().replace(/\.$/, "");
    if ((UNIDADES as readonly string[]).includes(t)) return t;
    const sug = ALIAS_UNIDAD[normalizar(t)];
    err(hoja, f.fila, sug ? `la unidad '${crudo}' no existe; usa ${sug}` : `la unidad '${crudo}' no existe; usa ${UNIDADES.join(", ")}`);
    return null;
  };
  const siNo = (hoja: string, f: Fila, clave: string, titulo: string, def: boolean): boolean => {
    const t = normalizar(f.v[clave] ?? "");
    if (!t) return def;
    if (["si", "s", "x", "true", "1", "yes"].includes(t)) return true;
    if (["no", "n", "false", "0"].includes(t)) return false;
    err(hoja, f.fila, `"${titulo}" debe decir Sí o No; dice "${f.v[clave]}".`);
    return def;
  };
  const enLista = (hoja: string, f: Fila, clave: string, titulo: string, lista: string[], def?: string): string | null => {
    const t = normalizar(f.v[clave] ?? "");
    if (!t && def) return def;
    const m = lista.find((x) => normalizar(x) === t);
    if (!m) {
      err(hoja, f.fila, `"${titulo}" debe ser ${lista.join(", ")}; dice "${f.v[clave] ?? ""}".`);
      return null;
    }
    return m;
  };

  const plan: Plan = { insumos: [], subrecetas: [], productos: [], recetas: [], precios: [], modificadores: [], mesas: [], gastos: [], hojas: Object.keys(libro) };

  // --- Insumos ---
  const H_INS = "Insumos";
  const vistosIns = new Map<string, number>();
  for (const f of libro[H_INS] ?? []) {
    const nombre = largo(H_INS, f, req(H_INS, f, "nombre", "Nombre"), "Nombre", 120);
    const categoria = largo(H_INS, f, req(H_INS, f, "categoria", "Categoría"), "Categoría", 60);
    const uc = uni(H_INS, f, "unidad_compra");
    const uu = uni(H_INS, f, "unidad_uso");
    const cantidad = num(H_INS, f, "cantidad_compra", "Cantidad que compras", { mayorQueCero: true, max: 999999, dec: 3 });
    const precio = num(H_INS, f, "precio_compra", "Precio de compra", { min: 0, max: 9999999, dec: 2 });
    const rend = num(H_INS, f, "rendimiento_pct", "Rendimiento %", { def: 100, mayorQueCero: true, max: 100, dec: 2 });
    const stock = num(H_INS, f, "stock_minimo", "Stock mínimo", { def: 0, min: 0, max: 999999, dec: 3 });
    const proveedor = largo(H_INS, f, f.v.proveedor?.trim() || null, "Proveedor", 120);
    let factor: number | null = null;
    if (uc && uu) {
      const bc = unidadBase.get(uc);
      const bu = unidadBase.get(uu);
      if (bc === bu) {
        const fc = Number(cat.unidades.find((u) => u.codigo === uc)!.factor_base);
        const fu = Number(cat.unidades.find((u) => u.codigo === uu)!.factor_base);
        factor = fc / fu;
        const dado = f.v.factor_conversion?.trim() ? leerNumero(f.v.factor_conversion) : null;
        if (dado !== null && Math.abs(dado - factor) > 1e-9) err(H_INS, f.fila, `la equivalencia de ${uc} a ${uu} es ${factor}; dice ${f.v.factor_conversion}. Déjala vacía y se calcula sola.`);
      } else {
        factor = num(H_INS, f, "factor_conversion", `Equivalencia (cuántos ${uu} trae 1 ${uc})`, { mayorQueCero: true, max: 99999999 });
      }
    }
    if (nombre) {
      const k = normalizar(nombre);
      if (vistosIns.has(k)) err(H_INS, f.fila, `"${nombre}" ya está en la fila ${vistosIns.get(k)}. Deja una sola fila por insumo.`);
      vistosIns.set(k, f.fila);
    }
    if (nombre && categoria && uc && uu && cantidad !== null && precio !== null && rend !== null && stock !== null && factor !== null)
      plan.insumos.push({
        fila: f.fila,
        nombre,
        categoria,
        unidad_compra: uc,
        cantidad_compra: cantidad,
        precio_compra: precio,
        precio_incluye_igv: siNo(H_INS, f, "precio_incluye_igv", "Precio incluye IGV", true),
        unidad_uso: uu,
        factor_conversion: factor,
        rendimiento_pct: rend,
        proveedor,
        stock_minimo: stock,
        perecible: siNo(H_INS, f, "perecible", "Perecible", false),
      });
  }

  // Catálogo combinado (archivo + lo que ya existe)
  const insumoUnidad = new Map<string, string>();
  for (const i of cat.insumos) insumoUnidad.set(normalizar(i.nombre), i.unidad_uso);
  for (const i of plan.insumos) insumoUnidad.set(normalizar(i.nombre), i.unidad_uso);
  const subUnidad = new Map<string, string>();
  for (const s of cat.subrecetas) subUnidad.set(normalizar(s.nombre), s.unidad);
  const prodTipo = new Map<string, string>();
  for (const p of cat.productos) prodTipo.set(normalizar(p.nombre), p.tipo);

  // --- Sub-recetas (primero cabeceras, para poder referirse entre ellas) ---
  const H_SUB = "Subrecetas";
  const subs = new Map<string, SubrecetaPlan & { fila: number }>();
  for (const f of libro[H_SUB] ?? []) {
    const nombre = largo(H_SUB, f, req(H_SUB, f, "subreceta", "Sub-receta"), "Sub-receta", 120);
    if (!nombre) continue;
    const k = normalizar(nombre);
    let s = subs.get(k);
    if (!s) {
      s = { nombre, rinde: 0, unidad: "", items: [], fila: f.fila };
      subs.set(k, s);
    }
    if (f.v.rinde?.trim()) {
      const r = num(H_SUB, f, "rinde", "Rinde", { mayorQueCero: true, max: 999999, dec: 3 });
      if (r !== null) s.rinde = r;
    }
    if (f.v.unidad_rinde?.trim()) {
      const u = uni(H_SUB, f, "unidad_rinde");
      if (u) s.unidad = u;
    }
  }
  for (const [k, s] of subs) {
    if (!s.rinde) err(H_SUB, s.fila, `a "${s.nombre}" le falta "Rinde" (cuánto sale en total).`);
    if (!s.unidad) err(H_SUB, s.fila, `a "${s.nombre}" le falta "Unidad que rinde".`);
    if (s.unidad) subUnidad.set(k, s.unidad);
  }

  const resolver = (hoja: string, f: Fila, nombre: string, permiteProducto: boolean): { tipo: ItemPlan["tipo"]; unidad: string } | null => {
    const k = normalizar(nombre);
    const ins = insumoUnidad.get(k);
    const sub = subUnidad.get(k);
    if (ins && sub) {
      err(hoja, f.fila, `"${nombre}" existe como insumo y como sub-receta. Cambia el nombre de uno de los dos.`);
      return null;
    }
    if (ins) return { tipo: "insumo", unidad: ins };
    if (sub) return { tipo: "subreceta", unidad: sub };
    if (permiteProducto && prodTipo.has(k)) return { tipo: "producto", unidad: "und" };
    err(hoja, f.fila, `"${nombre}" no existe como insumo${permiteProducto ? ", sub-receta ni producto" : " ni sub-receta"}. Revisa que esté escrito igual que en la hoja Insumos.`);
    return null;
  };
  const item = (hoja: string, f: Fila, permiteProducto: boolean): ItemPlan | null => {
    const comp = req(hoja, f, "componente", "Ingrediente");
    const cantidad = num(hoja, f, "cantidad", "Cantidad", { mayorQueCero: true, max: 999999, dec: 3 });
    const unidad = uni(hoja, f, "unidad");
    if (!comp) return null;
    const r = resolver(hoja, f, comp, permiteProducto);
    if (!r || cantidad === null || !unidad) return null;
    if (unidadBase.get(unidad) !== unidadBase.get(r.unidad)) {
      err(hoja, f.fila, `"${comp}" se usa en ${r.unidad}; la unidad '${unidad}' no se puede convertir a ${r.unidad}.`);
      return null;
    }
    return { fila: f.fila, componente: comp, tipo: r.tipo, cantidad, unidad };
  };

  for (const f of libro[H_SUB] ?? []) {
    const nombre = f.v.subreceta?.trim();
    if (!nombre) continue;
    const s = subs.get(normalizar(nombre));
    if (!s) continue;
    const it = item(H_SUB, f, false);
    if (!it) continue;
    if (normalizar(it.componente) === normalizar(nombre)) {
      err(H_SUB, f.fila, `"${nombre}" no puede llevarse a sí misma.`);
      continue;
    }
    s.items.push(it);
  }
  for (const s of subs.values()) if (s.rinde && s.unidad) plan.subrecetas.push({ nombre: s.nombre, rinde: s.rinde, unidad: s.unidad, items: s.items });

  // --- Productos ---
  const H_PRO = "Productos";
  const vistosPro = new Map<string, number>();
  for (const f of libro[H_PRO] ?? []) {
    const nombre = largo(H_PRO, f, req(H_PRO, f, "nombre", "Nombre"), "Nombre", 120);
    const categoria = largo(H_PRO, f, req(H_PRO, f, "categoria", "Categoría"), "Categoría", 60);
    const tipo = enLista(H_PRO, f, "tipo", "Tipo", TIPOS_PRODUCTO);
    let estacion_id: string | null = null;
    const est = f.v.estacion?.trim();
    if (est) {
      const e = cat.estaciones.find((x) => normalizar(x.nombre) === normalizar(est));
      if (!e) err(H_PRO, f.fila, `la estación "${est}" no existe; usa ${cat.estaciones.map((x) => x.nombre).join(", ") || "una de Configuración > Cocina"}.`);
      else estacion_id = e.id;
    }
    const descripcion = largo(H_PRO, f, f.v.descripcion?.trim() || null, "Descripción", 300);
    if (nombre) {
      const k = normalizar(nombre);
      if (vistosPro.has(k)) err(H_PRO, f.fila, `"${nombre}" ya está en la fila ${vistosPro.get(k)}. Deja una sola fila por producto.`);
      vistosPro.set(k, f.fila);
      if (tipo) prodTipo.set(k, tipo);
    }
    if (nombre && categoria && tipo && (!est || estacion_id)) plan.productos.push({ fila: f.fila, nombre, categoria, tipo, estacion_id, descripcion });
  }

  // --- Recetas ---
  const H_REC = "Recetas";
  const recetas = new Map<string, { producto: string; items: ItemPlan[] }>();
  for (const f of libro[H_REC] ?? []) {
    const producto = req(H_REC, f, "producto", "Producto");
    if (!producto) {
      item(H_REC, f, true);
      continue;
    }
    const k = normalizar(producto);
    const tipo = prodTipo.get(k);
    if (!tipo) {
      err(H_REC, f.fila, `el producto "${producto}" no existe. Agrégalo en la hoja Productos.`);
      continue;
    }
    const it = item(H_REC, f, true);
    if (!it) continue;
    if (it.tipo === "producto") {
      if (tipo !== "combo") {
        err(H_REC, f.fila, `"${producto}" no es combo; solo los combos llevan otros productos como "${it.componente}".`);
        continue;
      }
      if (prodTipo.get(normalizar(it.componente)) === "combo") {
        err(H_REC, f.fila, `un combo no puede llevar otro combo ("${it.componente}").`);
        continue;
      }
      if (normalizar(it.componente) === k) {
        err(H_REC, f.fila, `"${producto}" no puede llevarse a sí mismo.`);
        continue;
      }
    }
    const r = recetas.get(k) ?? { producto, items: [] };
    r.items.push(it);
    recetas.set(k, r);
  }
  plan.recetas = [...recetas.values()];

  // --- Precios ---
  const H_PRE = "Precios por canal";
  const vistosPre = new Map<string, number>();
  for (const f of libro[H_PRE] ?? []) {
    const producto = req(H_PRE, f, "producto", "Producto");
    const canalTxt = req(H_PRE, f, "canal", "Canal");
    const precio = num(H_PRE, f, "precio", "Precio", { min: 0, max: 99999.99, dec: 2 });
    if (producto && !prodTipo.has(normalizar(producto))) err(H_PRE, f.fila, `el producto "${producto}" no existe. Agrégalo en la hoja Productos.`);
    let canal: Catalogo["canales"][number] | undefined;
    if (canalTxt) {
      const kc = normalizar(canalTxt).replace(/_/g, " ");
      canal = cat.canales.find((c) => normalizar(c.nombre) === kc || normalizar(c.codigo).replace(/_/g, " ") === kc);
      if (!canal) err(H_PRE, f.fila, `el canal "${canalTxt}" no existe; usa ${cat.canales.map((c) => c.nombre).join(", ")}.`);
    }
    if (producto && canal) {
      const k = `${normalizar(producto)}|${canal.id}`;
      if (vistosPre.has(k)) err(H_PRE, f.fila, `el precio de "${producto}" en ${canal.nombre} ya está en la fila ${vistosPre.get(k)}.`);
      vistosPre.set(k, f.fila);
    }
    if (producto && canal && precio !== null && prodTipo.has(normalizar(producto))) plan.precios.push({ fila: f.fila, producto, canal_id: canal.id, canal: canal.nombre, precio });
  }

  // --- Modificadores ---
  const H_MOD = "Modificadores";
  const grupos = new Map<string, ModificadorPlan & { fila: number }>();
  for (const f of libro[H_MOD] ?? []) {
    const g = largo(H_MOD, f, req(H_MOD, f, "grupo", "Grupo"), "Grupo", 60);
    const op = largo(H_MOD, f, req(H_MOD, f, "opcion", "Opción"), "Opción", 60);
    const extra = num(H_MOD, f, "precio_extra", "Precio extra", { def: 0, min: 0, max: 9999.99, dec: 2 });
    if (!g) continue;
    const k = normalizar(g);
    let gr = grupos.get(k);
    if (!gr) {
      gr = { nombre: g, minimo: 0, maximo: 1, opciones: [], productos: [], fila: f.fila };
      grupos.set(k, gr);
    }
    if (f.v.minimo?.trim()) {
      const n = num(H_MOD, f, "minimo", "Mínimo", { min: 0, max: 20, dec: 0 });
      if (n !== null) gr.minimo = n;
    }
    if (f.v.maximo?.trim()) {
      const n = num(H_MOD, f, "maximo", "Máximo", { min: 1, max: 20, dec: 0 });
      if (n !== null) gr.maximo = n;
    }
    for (const p of (f.v.productos ?? "").split(/[;\n]/).map((x) => x.trim()).filter(Boolean)) {
      if (!prodTipo.has(normalizar(p))) err(H_MOD, f.fila, `el producto "${p}" no existe. Sepáralos con punto y coma (;).`);
      else if (!gr.productos.some((x) => normalizar(x) === normalizar(p))) gr.productos.push(p);
    }
    if (op && extra !== null) {
      if (gr.opciones.some((o) => normalizar(o.nombre) === normalizar(op))) err(H_MOD, f.fila, `la opción "${op}" ya está en el grupo "${g}".`);
      else gr.opciones.push({ fila: f.fila, nombre: op, precio_extra: extra });
    }
  }
  for (const g of grupos.values()) {
    if (g.maximo < g.minimo) err(H_MOD, g.fila, `en "${g.nombre}" el máximo (${g.maximo}) es menor que el mínimo (${g.minimo}).`);
    else plan.modificadores.push({ nombre: g.nombre, minimo: g.minimo, maximo: g.maximo, opciones: g.opciones, productos: g.productos });
  }

  // --- Mesas ---
  const H_MES = "Mesas";
  const vistasMesa = new Map<string, number>();
  for (const f of libro[H_MES] ?? []) {
    const zona = largo(H_MES, f, req(H_MES, f, "zona", "Zona"), "Zona", 60);
    const numero = largo(H_MES, f, req(H_MES, f, "mesa", "Mesa"), "Mesa", 10);
    const cap = num(H_MES, f, "personas", "Personas", { def: 4, min: 1, max: 50, dec: 0 });
    const forma = enLista(H_MES, f, "forma", "Forma", FORMAS_MESA, "cuadrada");
    if (numero) {
      const k = numero.toLowerCase();
      if (vistasMesa.has(k)) err(H_MES, f.fila, `la mesa ${numero} ya está en la fila ${vistasMesa.get(k)}.`);
      vistasMesa.set(k, f.fila);
    }
    if (zona && numero && cap !== null && forma) plan.mesas.push({ fila: f.fila, zona, numero, capacidad: cap, forma });
  }

  // --- Gastos fijos ---
  const H_GAS = "Gastos fijos";
  for (const f of libro[H_GAS] ?? []) {
    const categoria = enLista(H_GAS, f, "categoria", "Categoría", CATEGORIAS_GASTO);
    const descripcion = largo(H_GAS, f, req(H_GAS, f, "descripcion", "Descripción"), "Descripción", 120);
    const monto = num(H_GAS, f, "monto", "Monto mensual", { min: 0, max: 9999999, dec: 2 });
    if (categoria && descripcion && monto !== null) plan.gastos.push({ fila: f.fila, categoria, descripcion, monto });
  }

  errores.sort((a, b) => (a.hoja === b.hoja ? (a.fila ?? 0) - (b.fila ?? 0) : 0));
  return { plan, errores };
}

export function textoError(e: ErrorImportacion): string {
  return e.fila ? `Hoja ${e.hoja}, fila ${e.fila}: ${e.mensaje}` : `${e.hoja}: ${e.mensaje}`;
}
