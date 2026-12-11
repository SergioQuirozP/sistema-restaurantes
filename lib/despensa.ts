import type { Pestana } from "@/components/pestanas";

export const PESTANAS_DESPENSA: Pestana[] = [
  { id: "insumos", texto: "Insumos", href: "/insumos" },
  { id: "subrecetas", texto: "Sub-recetas", href: "/subrecetas" },
  { id: "proveedores", texto: "Proveedores", href: "/proveedores" },
];

export const PROPOSITO_DESPENSA = {
  proposito: "Aquí está {clave}: insumos, preparaciones base y proveedores. Ej.: si sube el pollo, lo cambias aquí y la carta se recalcula sola.",
  clave: "todo lo que compras y preparas",
};

export interface AlertaSubida {
  insumo_id: string;
  insumo: string;
  unidad: string;
  antes: string;
  ahora: string;
  subida_pct: string;
  fecha: string;
  platos: { producto_id: string; producto: string; rojo: boolean }[];
}