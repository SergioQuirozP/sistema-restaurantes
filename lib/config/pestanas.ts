import type { Pestana } from "@/components/pestanas";

export const PESTANAS_CONFIG: Pestana[] = [
  { id: "local", texto: "Local e impuestos", href: "/configuracion" },
  { id: "canales", texto: "Canales y pagos", href: "/configuracion?seccion=canales" },
  { id: "mesas", texto: "Mesas y estaciones", href: "/configuracion?seccion=mesas" },
  { id: "gastos", texto: "Gastos fijos", href: "/configuracion?seccion=gastos" },
  { id: "equipo", texto: "Equipo y PIN", href: "/configuracion?seccion=equipo" },
  { id: "bitacora", texto: "Bitácora", href: "/bitacora" },
];

export const PROPOSITO_CONFIG = {
  proposito: "Aquí ajustas {clave}: impuestos, canales, mesas, gastos y tu equipo. Ej.: si Rappi sube su comisión, la cambias aquí y la carta se recalcula sola.",
  clave: "cómo funciona tu local",
};