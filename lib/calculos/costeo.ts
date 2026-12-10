/**
 * Cálculos de costeo en TypeScript (reglas 6.1 a 6.6 del documento técnico).
 * Repiten EXACTAMENTE las funciones SQL de la migración de carta y costeo,
 * con el mismo redondeo, para mostrar el costo en vivo mientras se edita.
 * La fuente de verdad es SQL; las pruebas comparan ambos resultados.
 */
import Decimal from "decimal.js";

const D = Decimal.clone({ precision: 40, rounding: Decimal.ROUND_HALF_UP });
export type Num = InstanceType<typeof D>;
export const dec = (v: Decimal.Value | null | undefined): Num => new D(v ?? 0);
const r6 = (x: Num) => x.toDecimalPlaces(6, Decimal.ROUND_HALF_UP);
const r2 = (x: Num) => x.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

export interface Unidad {
  codigo: string;
  unidad_base: string;
  factor_base: Decimal.Value;
}

export interface InsumoCalculo {
  id: string;
  unidad_uso: string;
  costo_actual: Decimal.Value;
}

export interface ItemReceta {
  insumo_id: string | null;
  subreceta_id: string | null; // en subreceta_items es subreceta_hija_id
  cantidad: Decimal.Value;
  unidad: string;
}

export interface SubrecetaCalculo {
  id: string;
  rendimiento_cantidad: Decimal.Value;
  rendimiento_unidad: string;
  items: ItemReceta[];
}

export interface ProductoCalculo {
  id: string;
  items: ItemReceta[];
  combo: { producto_id: string; cantidad: Decimal.Value }[];
}

export interface ModificadorCalculo {
  id: string;
  ajuste_insumo_id: string | null;
  ajuste_subreceta_id: string | null;
  ajuste_cantidad: Decimal.Value | null;
  ajuste_unidad: string | null;
}

export interface CargoCalculo {
  id: string;
  insumo_id: string | null;
  cantidad_insumo: Decimal.Value | null;
}

export interface DatosCosteo {
  unidades: Map<string, Unidad>;
  insumos: Map<string, InsumoCalculo>;
  subrecetas: Map<string, SubrecetaCalculo>;
  productos: Map<string, ProductoCalculo>;
  modificadores: Map<string, ModificadorCalculo>;
  cargos: Map<string, CargoCalculo>;
}

/** Regla 6.1: costo por unidad de uso aprovechable. */
export function costoUso(p: {
  precio: Decimal.Value;
  cantidad: Decimal.Value;
  factor: Decimal.Value;
  rendimientoPct: Decimal.Value;
  precioIncluyeIgv: boolean;
  usaCreditoFiscal: boolean;
  igvComprasPct: Decimal.Value;
}): Num {
  const precio = dec(p.precio);
  const neto = p.usaCreditoFiscal && p.precioIncluyeIgv ? precio.div(dec(1).plus(dec(p.igvComprasPct).div(100))) : precio;
  return r6(neto.div(dec(p.cantidad).times(dec(p.factor))).div(dec(p.rendimientoPct).div(100)));
}

export function factorUnidad(unidades: Map<string, Unidad>, desde: string, hacia: string): Num | null {
  const d = unidades.get(desde);
  const h = unidades.get(hacia);
  if (!d || !h || d.unidad_base !== h.unidad_base) return null;
  return dec(d.factor_base).div(dec(h.factor_base));
}

/** Regla 6.2: costo de una unidad (de su unidad de rendimiento) de una sub-receta. */
export function costoSubreceta(datos: DatosCosteo, id: string, nivel = 1): Num | null {
  if (nivel > 3) throw new Error("Las sub-recetas admiten como máximo 3 niveles.");
  const s = datos.subrecetas.get(id);
  if (!s) return null;
  let total = dec(0);
  for (const it of s.items) {
    let f: Num | null;
    let c: Num | null;
    if (it.insumo_id) {
      const ins = datos.insumos.get(it.insumo_id);
      f = ins ? factorUnidad(datos.unidades, it.unidad, ins.unidad_uso) : null;
      c = ins ? dec(ins.costo_actual) : null;
    } else {
      const hija = it.subreceta_id ? datos.subrecetas.get(it.subreceta_id) : undefined;
      f = hija ? factorUnidad(datos.unidades, it.unidad, hija.rendimiento_unidad) : null;
      c = it.subreceta_id ? costoSubreceta(datos, it.subreceta_id, nivel + 1) : null;
    }
    total = total.plus(r6(dec(it.cantidad).times(f ?? 0).times(c ?? 0)));
  }
  return r6(total.div(dec(s.rendimiento_cantidad)));
}

export function costoComponente(
  datos: DatosCosteo,
  insumoId: string | null,
  subrecetaId: string | null,
  cantidad: Decimal.Value,
  unidad: string,
): Num {
  let u: string | undefined;
  let c: Num | null = null;
  if (insumoId) {
    const ins = datos.insumos.get(insumoId);
    u = ins?.unidad_uso;
    c = ins ? dec(ins.costo_actual) : null;
  } else if (subrecetaId) {
    u = datos.subrecetas.get(subrecetaId)?.rendimiento_unidad;
    c = costoSubreceta(datos, subrecetaId);
  } else {
    return dec(0);
  }
  const f = u ? factorUnidad(datos.unidades, unidad, u) : null;
  return r6(dec(cantidad).times(f ?? 0).times(c ?? 0));
}

/** Regla 6.3: costo del producto con modificadores elegidos y cargos con insumo. */
export function costoProducto(
  datos: DatosCosteo,
  productoId: string,
  modificadores: string[] = [],
  cargos: string[] = [],
  nivel = 1,
): Num {
  if (nivel > 2) throw new Error("Un combo no puede llevar otro combo.");
  const p = datos.productos.get(productoId);
  let total = dec(0);
  if (p) {
    for (const it of p.items) total = total.plus(costoComponente(datos, it.insumo_id, it.subreceta_id, it.cantidad, it.unidad));
    for (const cc of p.combo) total = total.plus(r6(dec(cc.cantidad).times(costoProducto(datos, cc.producto_id, [], [], nivel + 1))));
  }
  for (const mid of modificadores) {
    const m = datos.modificadores.get(mid);
    if (!m || m.ajuste_cantidad == null || !m.ajuste_unidad) continue;
    total = total.plus(costoComponente(datos, m.ajuste_insumo_id, m.ajuste_subreceta_id, m.ajuste_cantidad, m.ajuste_unidad));
  }
  for (const cid of cargos) {
    const cg = datos.cargos.get(cid);
    if (!cg?.insumo_id || cg.cantidad_insumo == null) continue;
    const ins = datos.insumos.get(cg.insumo_id);
    if (!ins) continue;
    total = total.plus(costoComponente(datos, cg.insumo_id, null, cg.cantidad_insumo, ins.unidad_uso));
  }
  return r6(total);
}

export interface ResultadoCanal {
  precio: Num;
  precioNeto: Num;
  costo: Num;
  comisionCanal: Num;
  comisionMedio: Num;
  margen: Num;
  margenPct: Num | null;
  foodCostPct: Num | null;
  sobreUmbral: boolean;
}

/** Reglas 6.4 a 6.6 para un producto en un canal. */
export function calcularCanal(p: {
  precio: Decimal.Value;
  costo: Decimal.Value;
  tasaTotalPct: Decimal.Value; // IGV + IPM vigentes
  comisionCanalPct: Decimal.Value;
  comisionCanalFija: Decimal.Value;
  comisionMedioPct: Decimal.Value;
  foodCostMaxPct: Decimal.Value;
}): ResultadoCanal {
  const precio = dec(p.precio);
  const costo = dec(p.costo);
  const neto = r6(precio.div(dec(1).plus(dec(p.tasaTotalPct).div(100))));
  const comCanal = r6(precio.times(dec(p.comisionCanalPct)).div(100).plus(dec(p.comisionCanalFija)));
  const comMedio = r6(precio.times(dec(p.comisionMedioPct)).div(100));
  const margenBruto = neto.minus(costo).minus(comCanal).minus(comMedio);
  const margen = r6(margenBruto);
  const margenPct = neto.gt(0) ? r2(margenBruto.div(neto).times(100)) : null;
  const foodCostPct = neto.gt(0) ? r2(costo.div(neto).times(100)) : null;
  const sobreUmbral = foodCostPct ? foodCostPct.gt(dec(p.foodCostMaxPct)) : costo.gt(0);
  return { precio, precioNeto: neto, costo, comisionCanal: comCanal, comisionMedio: comMedio, margen, margenPct, foodCostPct, sobreUmbral };
}

/** Precio neto sin impuestos (regla 6.4). */
export function precioNeto(precio: Decimal.Value, tasaTotalPct: Decimal.Value): Num {
  return r6(dec(precio).div(dec(1).plus(dec(tasaTotalPct).div(100))));
}

/** Desglose de la receta: cuánto pesa cada ingrediente en el costo del producto. */
export function desgloseProducto(
  datos: DatosCosteo,
  productoId: string,
): { insumo_id: string | null; subreceta_id: string | null; producto_id: string | null; costo: Num }[] {
  const p = datos.productos.get(productoId);
  if (!p) return [];
  const filas = p.items.map((it) => ({
    insumo_id: it.insumo_id,
    subreceta_id: it.subreceta_id,
    producto_id: null as string | null,
    costo: costoComponente(datos, it.insumo_id, it.subreceta_id, it.cantidad, it.unidad),
  }));
  for (const cc of p.combo) {
    filas.push({
      insumo_id: null,
      subreceta_id: null,
      producto_id: cc.producto_id,
      costo: r6(dec(cc.cantidad).times(costoProducto(datos, cc.producto_id, [], [], 2))),
    });
  }
  return filas.sort((a, b) => b.costo.comparedTo(a.costo));
}
