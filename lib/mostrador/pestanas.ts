import type { Rol } from "@/lib/auth/permisos";
import { puede } from "@/lib/auth/permisos";
import type { Pestana } from "@/components/pestanas";

/** Pestañas del Mostrador según el rol: cada uno ve solo lo que usa. */
export function pestanasMostrador(rol: Rol): Pestana[] {
  const p: Pestana[] = [];
  if (puede(rol, "tomar_pedidos")) p.push({ id: "pedido", texto: rol === "mozo" ? "Mesas y pedidos" : "Tomar pedido", href: "/mostrador/pedido" });
  if (puede(rol, "cocina")) p.push({ id: "cocina", texto: "Cocina", href: "/mostrador/cocina" });
  if (puede(rol, "caja")) p.push({ id: "caja", texto: "Caja", href: "/mostrador/caja" });
  if (p.length > 0) p.push({ id: "tareas", texto: "Tareas", href: "/mostrador/tareas" });
  return p;
}