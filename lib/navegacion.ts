import type { Rol } from "@/lib/auth/permisos";
import { puede, puedeVerCosteo } from "@/lib/auth/permisos";

export type IconoNav = "inicio" | "mostrador" | "carta" | "despensa" | "calendario" | "configuracion";

export interface ItemNav {
  href: string;
  texto: string;
  icono: IconoNav;
  /** Rutas que también marcan este apartado como activo. */
  prefijos: string[];
}

const INICIO: ItemNav = { href: "/inicio", texto: "Inicio", icono: "inicio", prefijos: ["/inicio"] };
const MOSTRADOR: ItemNav = { href: "/mostrador", texto: "Mostrador", icono: "mostrador", prefijos: ["/mostrador"] };
const CARTA: ItemNav = { href: "/carta", texto: "Carta y Costos", icono: "carta", prefijos: ["/carta", "/costeo", "/importar"] };
const DESPENSA: ItemNav = { href: "/insumos", texto: "Despensa", icono: "despensa", prefijos: ["/insumos", "/subrecetas", "/proveedores", "/despensa"] };
const CALENDARIO: ItemNav = { href: "/calendario", texto: "Calendario", icono: "calendario", prefijos: ["/calendario"] };
const CONFIGURACION: ItemNav = { href: "/configuracion", texto: "Configuración", icono: "configuracion", prefijos: ["/configuracion", "/bitacora"] };

/** ¿Este rol trabaja en el mostrador (pedidos, cocina o caja)? */
export function usaMostrador(rol: Rol): boolean {
  return puede(rol, "tomar_pedidos") || puede(rol, "caja") || puede(rol, "cocina");
}

/**
 * Menú de 6 apartados como máximo. Cada rol ve solo lo que usa:
 * admin todo; soporte sin Mostrador; cajero Mostrador + Carta (solo marcar agotado) + Calendario;
 * cocina Mostrador + Carta; mozo solo Mostrador.
 */
export function menuPara(rol: Rol): ItemNav[] {
  const m: ItemNav[] = [];
  if (puedeVerCosteo(rol)) m.push(INICIO);
  // El enlace va directo a la primera pestaña del rol: así no hay una redirección extra (más rápido).
  if (usaMostrador(rol)) m.push({ ...MOSTRADOR, href: puede(rol, "tomar_pedidos") ? (rol === "mozo" ? "/mostrador/pedido?canal=mesas" : "/mostrador/pedido") : puede(rol, "cocina") ? "/mostrador/cocina" : "/mostrador/caja" });
  if (puedeVerCosteo(rol) || puede(rol, "marcar_agotado")) m.push(CARTA);
  if (puedeVerCosteo(rol)) m.push(DESPENSA);
  if (puedeVerCalendario(rol)) m.push(CALENDARIO);
  if (puede(rol, "configuracion")) m.push(CONFIGURACION);
  return m;
}

/** El calendario (reuniones, compras, proveedores y entregas) lo usan quienes compran o reciben insumos. */
export function puedeVerCalendario(rol: Rol): boolean {
  return rol === "admin" || rol === "soporte" || rol === "cajero";
}

/** Pantalla con la que empieza cada rol. */
export function inicioPara(rol: Rol): string {
  if (puedeVerCosteo(rol)) return "/inicio";
  if (rol === "cocina") return "/mostrador/cocina";
  if (rol === "mozo") return "/mostrador/pedido?canal=mesas";
  if (usaMostrador(rol)) return "/mostrador/pedido";
  return "/carta";
}

export function estaActivo(item: ItemNav, ruta: string): boolean {
  return item.prefijos.some((p) => ruta === p || ruta.startsWith(`${p}/`));
}
