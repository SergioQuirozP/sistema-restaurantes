/**
 * Convierte una fila de la bitácora en frases que cualquiera entiende.
 * Ej.: "Precio de Hamburguesa clásica en Rappi: S/ 18.90 → S/ 19.90".
 * Función pura: se prueba en tests/unit/bitacora.test.ts.
 */
import { exacto, sol } from "@/lib/formato";

export interface FilaBitacora {
  accion: string;
  tabla: string | null;
  antes: Record<string, unknown> | null;
  despues: Record<string, unknown> | null;
  /** Nombres del plato, sub-receta o insumo al que pertenece la fila (public.contexto_bitacora). */
  contexto?: Record<string, string> | null;
}

export const NOMBRE_TABLA: Record<string, string> = {
  restaurantes: "Datos del local",
  usuarios_restaurante: "Persona",
  tasas_impuesto: "Tasa de impuesto",
  medios_pago: "Medio de pago",
  canales: "Canal",
  estaciones: "Estación",
  zonas: "Zona",
  mesas: "Mesa",
  motivos: "Motivo",
  umbrales: "Umbrales",
  cargos_adicionales: "Cargo adicional",
  insumos: "Insumo",
  proveedores: "Proveedor",
  subrecetas: "Sub-receta",
  subreceta_items: "Ingrediente de sub-receta",
  categorias: "Categoría",
  categorias_carta: "Categoría",
  producto_empaques: "Empaque",
  gastos_fijos: "Gasto fijo",
  tareas: "Tarea de apertura o cierre",
  eventos: "Evento del calendario",
  productos: "Producto",
  producto_items: "Receta",
  producto_precios: "Precio",
  modificadores: "Extra",
  grupos_modificadores: "Grupo de extras",
  combo_items: "Combo",
  combo_componentes: "Componente de combo",
  producto_modificadores: "Extras del producto",
  historial_costos: "Historial de costos",
};

const ETIQUETA_CAMPO: Record<string, string> = {
  nombre: "Nombre",
  nombre_visible: "Nombre",
  texto: "Texto",
  numero: "Número",
  rol: "Rol",
  avatar: "Foto",
  activo: "Activo",
  precio: "Precio",
  precio_defecto: "Precio",
  precio_compra: "Precio de compra",
  costo_unitario: "Costo por unidad",
  rendimiento_pct: "Rendimiento",
  comision_pct: "Comisión",
  comision_fija: "Comisión fija",
  tasa_igv: "IGV",
  tasa_ipm: "IPM",
  tasa_igv_compras: "IGV de compras",
  food_cost_max_pct: "Food cost máximo",
  cocina_alerta_ambar_min: "Alerta ámbar de cocina",
  cocina_alerta_rojo_min: "Alerta roja de cocina",
  dias_sin_rotacion: "Días sin movimiento",
  subida_costo_insumo_pct: "Subida de costo que avisa",
  capacidad: "Personas",
  pos_x: "Posición",
  pos_y: "Posición",
  forma: "Forma",
  zona_id: "Zona",
  vigente_desde: "Rige desde",
  vigente_hasta: "Rige hasta",
  por_confirmar: "Por confirmar",
  entra_a_caja_fisica: "Entra a la caja del local",
  requiere_codigo_operacion: "Pide código de operación",
  regimen_tributario: "Régimen tributario",
  usa_credito_fiscal: "Usa crédito fiscal",
  modos_atencion: "Cómo atiendes",
  modo_por_defecto_caja: "La caja abre en",
  dias_operacion_mes: "Días que abres al mes",
  hora_cierre_dia: "Hora de cierre del día",
  stock_minimo: "Stock mínimo",
  cantidad: "Cantidad",
  unidad: "Unidad",
  agotado: "Agotado",
  ruc: "RUC",
  razon_social: "Razón social",
  ciudad: "Ciudad",
  tipo: "Tipo",
  orden: "Orden",
  editable: "Monto editable",
  ticketera_nombre: "Ticketera",
  ticketera_conexion: "Conexión",
  ticketera_ip: "Dirección IP",
  telefono: "Teléfono",
  contacto: "Contacto",
};

const IGNORAR = new Set(["id", "restaurante_id", "es_ejemplo", "user_id", "medio_pago_referencia_id", "insumo_id", "proveedor_id", "categoria_id", "estacion_id", "producto_id", "canal_id", "subreceta_id", "subreceta_hija_id", "grupo_id", "combo_id", "ajuste_insumo_id", "ajuste_subreceta_id", "registrado_por"]);
const DINERO = new Set(["precio", "precio_defecto", "precio_compra", "comision_fija"]);
const PCT = new Set(["comision_pct", "tasa_igv", "tasa_ipm", "tasa_igv_compras", "food_cost_max_pct", "subida_costo_insumo_pct", "rendimiento_pct"]);

function valor(campo: string, v: unknown): string {
  if (v === null || v === undefined || v === "") return "vacío";
  if (typeof v === "boolean") return v ? "sí" : "no";
  if (DINERO.has(campo)) return sol(String(v));
  if (PCT.has(campo)) return `${Number(v).toLocaleString("es-PE", { maximumFractionDigits: 2 })} %`;
  if (campo === "costo_unitario") return exacto(v as string | number);
  if (campo.endsWith("_min")) return `${v} min`;
  if (campo === "hora_cierre_dia") return String(v).slice(0, 5);
  return String(v);
}

export function nombreDe(f: FilaBitacora): string | null {
  const d = { ...(f.antes ?? {}), ...(f.despues ?? {}) };
  for (const k of ["nombre", "nombre_visible", "texto", "producto", "titulo"]) {
    if (typeof d[k] === "string" && d[k]) return d[k] as string;
  }
  if (d.numero) return `Mesa ${d.numero}`;
  return null;
}

/** Frase exacta para filas que cuelgan de otra (ingrediente de una receta, empaque de un plato…). */
function sujetoConContexto(f: FilaBitacora): string | null {
  const c = f.contexto ?? {};
  switch (f.tabla) {
    case "producto_items":
      return c.producto ? `ingrediente "${c.componente ?? "?"}" en la receta de "${c.producto}"` : null;
    case "subreceta_items":
      return c.subreceta ? `ingrediente "${c.componente ?? "?"}" en la sub-receta "${c.subreceta}"` : null;
    case "combo_componentes":
      return c.combo ? `"${c.componente ?? "?"}" dentro del combo "${c.combo}"` : null;
    case "producto_modificadores":
      return c.producto ? `extras "${c.componente ?? "?"}" en "${c.producto}"` : null;
    case "producto_empaques":
      return c.producto ? `empaque "${c.componente ?? "?"}" de "${c.producto}" en ${c.canal ?? "un canal"}` : null;
    case "modificadores": {
      const n = nombreDe(f);
      return n && c.grupo ? `extra "${n}" del grupo "${c.grupo}"` : null;
    }
    case "mesas": {
      const n = nombreDe(f);
      return n && c.zona ? `${n} (${c.zona})` : null;
    }
    case "gastos_fijos": {
      const d = { ...(f.antes ?? {}), ...(f.despues ?? {}) };
      return `gasto fijo "${d.descripcion ?? d.categoria ?? "?"}"`;
    }
    default:
      return null;
  }
}

/** Título corto y lista de cambios legibles. */
export function describir(f: FilaBitacora): { titulo: string; cambios: string[] } {
  const que = f.tabla ? (NOMBRE_TABLA[f.tabla] ?? f.tabla) : "";
  const exacto = sujetoConContexto(f);
  const nombre = exacto ?? nombreDe(f);
  const sujeto = exacto ?? (nombre ? (que && !nombre.startsWith(que) ? `${que.toLowerCase()} "${nombre}"` : nombre) : (que || "registro").toLowerCase());
  const a = f.antes ?? {};
  const d = f.despues ?? {};

  switch (f.accion) {
    case "cambio_precio":
      return {
        titulo: `Precio de ${d.producto} en ${d.canal}: ${sol(String(a.precio))} → ${sol(String(d.precio))}`,
        cambios: d.vigente_desde ? [`Rige desde ${d.vigente_desde}`] : [],
      };
    case "crear_precio":
      return { titulo: `Precio de ${d.producto} en ${d.canal}: ${sol(String(d.precio))}`, cambios: [] };
    case "autorizacion_admin":
      return { titulo: `${d.autorizado_por} autorizó con su PIN: ${d.accion}`, cambios: [] };
    case "autorizacion_rechazada":
      return { titulo: `PIN de admin incorrecto al pedir autorización: ${d.accion}`, cambios: [] };
    case "cambiar_pin":
      return { titulo: `Se cambió el PIN de ${d.nombre_visible}`, cambios: [] };
    case "borrar_ejemplos":
      return { titulo: `Se borraron los datos de ejemplo: ${d.platos ?? 0} platos y ${d.insumos ?? 0} insumos`, cambios: [] };
    case "registrar_compra":
      return {
        titulo: `Compra de ${d.insumo}: ${d.cantidad} ${d.unidad} por ${sol(String(d.precio))} a ${d.proveedor}${d.con_factura ? " (con factura)" : " (sin factura)"}`,
        cambios: d.costo_antes !== d.costo_despues ? ["El costo del insumo cambió con esta compra"] : [],
      };
    case "revisar_tarea":
      return {
        titulo: d.aprobada ? `Aprobó la tarea "${d.tarea}" hecha por ${d.hecho_por}` : `Mandó a rehacer la tarea "${d.tarea}" hecha por ${d.hecho_por}`,
        cambios: d.nota ? [`Nota: ${d.nota}`] : [],
      };
    case "pagar_compra":
      return { titulo: `Pagó a ${d.proveedor} ${sol(String(d.monto))} por la compra de ${d.insumo}`, cambios: [] };
    case "simular_dia":
      return { titulo: `Se simuló un día en operación: ${d.pedidos ?? 0} ventas y ${d.mesas ?? 0} mesas ocupadas (datos de ejemplo)`, cambios: [] };
    case "pin_bloqueado":
      return { titulo: `PIN de ${d.nombre_visible} bloqueado 5 minutos por 5 intentos fallidos`, cambios: [] };
    case "crear":
      return { titulo: `Se creó ${sujeto}`, cambios: [] };
    case "desactivar":
      return { titulo: `Se desactivó ${sujeto}`, cambios: [] };
    case "reactivar":
      return { titulo: `Se reactivó ${sujeto}`, cambios: [] };
    case "editar": {
      const cambios: string[] = [];
      const vistos = new Set<string>();
      for (const k of Object.keys(d)) {
        if (IGNORAR.has(k) || vistos.has(k)) continue;
        if (JSON.stringify(a[k]) === JSON.stringify(d[k])) continue;
        if (k === "pos_x" || k === "pos_y") {
          if (vistos.has("pos")) continue;
          vistos.add("pos");
          cambios.push("Se movió en el plano");
          continue;
        }
        vistos.add(k);
        const et = ETIQUETA_CAMPO[k] ?? k.replaceAll("_", " ");
        cambios.push(`${et}: ${valor(k, a[k])} → ${valor(k, d[k])}`);
      }
      if (cambios.length === 1 && !cambios[0].startsWith("Se movió")) {
        return { titulo: `${exacto ? exacto.charAt(0).toUpperCase() + exacto.slice(1) : (nombre ?? que)}: ${cambios[0].replace(/^([^:]+): /, (m, et) => `${et.toLowerCase()} `)}`, cambios: [] };
      }
      return { titulo: `Se editó ${sujeto}`, cambios };
    }
    default:
      return { titulo: `${f.accion.replaceAll("_", " ")}${nombre ? ` · ${nombre}` : ""}`, cambios: [] };
  }
}
