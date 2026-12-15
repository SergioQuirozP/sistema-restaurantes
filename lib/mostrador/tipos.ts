/** Tipos compartidos del Mostrador (servidor y cliente). */

export type GrupoCanal = "mostrador" | "mesas" | "delivery";

export const GRUPOS_CANAL: { id: GrupoCanal; texto: string; codigos: string[] }[] = [
  { id: "mostrador", texto: "Mostrador / Para llevar", codigos: ["mostrador", "para_llevar"] },
  { id: "mesas", texto: "Mesas", codigos: ["salon"] },
  { id: "delivery", texto: "Delivery / Apps", codigos: ["delivery_propio", "rappi", "pedidosya"] },
];

export interface CanalPos {
  id: string;
  codigo: string;
  nombre: string;
}
export interface ExtraPos {
  id: string;
  nombre: string;
  precio_extra: number;
}
export interface GrupoExtrasPos {
  id: string;
  nombre: string;
  minimo: number;
  maximo: number;
  extras: ExtraPos[];
}
export interface ProductoPos {
  id: string;
  nombre: string;
  categoria_id: string;
  tipo: string;
  agotado: boolean;
  /** Precio por código de canal (null si no se vende ahí). */
  precios: Record<string, number | null>;
  grupos: GrupoExtrasPos[];
}
export interface CategoriaPos {
  id: string;
  nombre: string;
}
export interface MesaPos {
  id: string;
  numero: string;
  zona: string;
  capacidad: number;
  pedido: { id: string; numero: number; total: number; abierto_en: string; cuenta_pedida: boolean } | null;
}
export interface MedioPos {
  codigo: string;
  nombre: string;
  requiere_codigo: boolean;
  /** Lo que el cliente necesita para pagar. Ej.: "Yape al 987 654 321". */
  datos_cobro: string | null;
}
export interface LineaPedido {
  id: string;
  nombre: string;
  cantidad: number;
  precio_unitario: number;
  subtotal: number;
  modificadores: { nombre: string; precio_extra: number }[];
  nota: string | null;
  estado: "activo" | "anulado";
  enviado: boolean;
  estado_cocina: "pendiente" | "preparacion" | "listo" | null;
}
export interface PedidoAbierto {
  id: string;
  numero: number;
  canal_id: string;
  canal_codigo: string;
  canal: string;
  mesa_id: string | null;
  mesa: string | null;
  total: number;
  creado_en: string;
  creado_por: string;
  para_nombre: string | null;
  cuenta_pedida: boolean;
  lineas: LineaPedido[];
}
export interface DatosPos {
  canales: CanalPos[];
  categorias: CategoriaPos[];
  productos: ProductoPos[];
  mesas: MesaPos[];
  medios: MedioPos[];
  motivos: string[];
  abiertos: Omit<PedidoAbierto, "lineas">[];
  pedido: PedidoAbierto | null;
  cajaAbierta: boolean;
  puedeCobrar: boolean;
  puedeAnularCobrado: boolean;
}

/** Borrador local de una línea antes de guardarla en el pedido. */
export interface LineaBorrador {
  clave: string;
  producto_id: string;
  nombre: string;
  cantidad: number;
  precio_unitario: number;
  modificadores: ExtraPos[];
  nota: string;
}
