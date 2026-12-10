import type { Rol } from "@/lib/auth/permisos";
import { puede, puedeVerCosteo, puedeVerInsumos } from "@/lib/auth/permisos";

export interface ItemNav {
  href: string;
  texto: string;
  icono: "inicio" | "costeo" | "carta" | "insumos" | "subrecetas" | "proveedores" | "importar" | "configuracion" | "bitacora";
}

export function menuPara(rol: Rol): ItemNav[] {
  const m: ItemNav[] = [{ href: "/inicio", texto: "Inicio", icono: "inicio" }];
  if (puedeVerCosteo(rol)) m.push({ href: "/costeo", texto: "Costeo", icono: "costeo" });
  m.push({ href: "/carta", texto: "Carta", icono: "carta" });
  if (puedeVerInsumos(rol)) {
    m.push({ href: "/insumos", texto: "Insumos", icono: "insumos" });
    m.push({ href: "/subrecetas", texto: "Sub-recetas", icono: "subrecetas" });
    m.push({ href: "/proveedores", texto: "Proveedores", icono: "proveedores" });
  }
  if (puede(rol, "cambiar_carta")) m.push({ href: "/importar", texto: "Importar Excel", icono: "importar" });
  if (puede(rol, "configuracion")) {
    m.push({ href: "/configuracion", texto: "Configuración", icono: "configuracion" });
    m.push({ href: "/bitacora", texto: "Bitácora", icono: "bitacora" });
  }
  return m;
}
