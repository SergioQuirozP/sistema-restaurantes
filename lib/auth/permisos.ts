/**
 * Matriz de permisos (sección 3 del documento técnico), igual a la tabla public.permisos_rol.
 * La interfaz la usa para ocultar lo que un rol no puede hacer. La barrera real es RLS.
 */
export type Rol = "admin" | "cajero" | "mozo" | "cocina" | "soporte";
export type Nivel = "si" | "no" | "con_motivo" | "con_pin_admin" | "parcial";
export type Accion =
  | "ver_panel"
  | "cambiar_carta"
  | "caja"
  | "tomar_pedidos"
  | "cocina"
  | "marcar_agotado"
  | "anular_tras_cocina"
  | "anular_tras_cobro"
  | "descuentos"
  | "compras_mermas"
  | "conteo_inventario"
  | "gastos_fijos"
  | "asistente_ia"
  | "configuracion";

export const ROLES: Rol[] = ["admin", "cajero", "mozo", "cocina", "soporte"];

export const NOMBRE_ROL: Record<Rol, string> = {
  admin: "Admin (dueño)",
  cajero: "Cajero",
  mozo: "Mozo",
  cocina: "Cocina",
  soporte: "Soporte Luvio",
};

type Fila = { descripcion: string } & Record<Rol, Nivel>;

const s = "si" as const;
const n = "no" as const;

export const MATRIZ: Record<Accion, Fila> = {
  ver_panel: { descripcion: "Ver panel del dueño y reportes", admin: s, cajero: n, mozo: n, cocina: n, soporte: s },
  cambiar_carta: { descripcion: "Cambiar precios, carta, recetas", admin: s, cajero: n, mozo: n, cocina: n, soporte: s },
  caja: { descripcion: "Abrir y cerrar caja, cobrar", admin: s, cajero: s, mozo: n, cocina: n, soporte: n },
  tomar_pedidos: { descripcion: "Tomar pedidos, abrir mesas", admin: s, cajero: s, mozo: s, cocina: n, soporte: n },
  cocina: { descripcion: "Ver pantalla de cocina y cambiar estados", admin: s, cajero: n, mozo: n, cocina: s, soporte: n },
  marcar_agotado: { descripcion: "Marcar producto agotado", admin: s, cajero: s, mozo: n, cocina: s, soporte: n },
  anular_tras_cocina: { descripcion: "Anular después de cocina", admin: s, cajero: "con_motivo", mozo: "con_motivo", cocina: n, soporte: n },
  anular_tras_cobro: { descripcion: "Anular después de cobrar", admin: s, cajero: n, mozo: n, cocina: n, soporte: n },
  descuentos: { descripcion: "Descuentos y cortesías", admin: s, cajero: "con_pin_admin", mozo: n, cocina: n, soporte: n },
  compras_mermas: { descripcion: "Registrar compras, mermas, producción", admin: s, cajero: s, mozo: n, cocina: s, soporte: n },
  conteo_inventario: { descripcion: "Conteo de inventario", admin: s, cajero: s, mozo: n, cocina: s, soporte: n },
  gastos_fijos: { descripcion: "Gastos fijos", admin: s, cajero: n, mozo: n, cocina: n, soporte: s },
  asistente_ia: { descripcion: "Asistente IA", admin: s, cajero: "parcial", mozo: n, cocina: "parcial", soporte: s },
  configuracion: { descripcion: "Configuración, usuarios, umbrales", admin: s, cajero: n, mozo: n, cocina: n, soporte: s },
};

export function puede(rol: Rol, accion: Accion): boolean {
  return MATRIZ[accion][rol] !== "no";
}

/** Lectura de insumos, sub-recetas y recetas (RLS: admin, soporte, cajero, cocina). */
export function puedeVerInsumos(rol: Rol): boolean {
  return rol !== "mozo";
}

/** Costeo y márgenes: solo admin y soporte (RLS de public.costeo). */
export function puedeVerCosteo(rol: Rol): boolean {
  return rol === "admin" || rol === "soporte";
}
